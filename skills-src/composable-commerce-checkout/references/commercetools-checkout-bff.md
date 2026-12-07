# commercetools Composable Commerce & Checkout SDK

commercetools separates catalog/cart state (Composable Commerce Platform API) from PCI-compliant payment & checkout UI (`@commercetools/checkout-browser-sdk`) orchestrated via a **Backend-for-Frontend (BFF) Session API** token.

## 1. BFF Session Creation (`manage_sessions:{projectKey}`)

Never expose `manage_sessions:{projectKey}` or `manage_orders:{projectKey}` OAuth client credentials to the browser. Your BFF creates a short-lived Checkout Session tied to the authenticated/anonymous `cartId` and returns only the `sessionId` to the browser:

```ts
// server/checkout-session.ts
export async function createCheckoutSession(params: {
  authToken: string;
  projectKey: string;
  region: string; // e.g. "us-central1.gcp" | "europe-west1.gcp"
  cartId: string;
  applicationKey: string;
}) {
  const url = `https://session.${params.region}.commercetools.com/${params.projectKey}/sessions`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.authToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      cart: {
        cartRef: { id: params.cartId },
      },
      metadata: {
        applicationKey: params.applicationKey,
      },
    }),
    signal: AbortSignal.timeout(4000),
  });

  if (!res.ok) {
    throw new Error(`commercetools Session API failed: ${res.status}`);
  }
  return (await res.json()) as { id: string };
}
```

## 2. `@commercetools/checkout-browser-sdk` (`Complete` vs `Payment Only`)

- **Complete Checkout**: Renders full address, shipping method, and payment flows inside the hosted Checkout iframe (`checkoutFlow` / `paymentFlow` depending on storefront design).
- **Payment Only**: Storefront manages address/shipping on the commercetools Cart via BFF, then passes `sessionId` to `paymentFlow` with an `onSubmit` validation hook before payment capture.

```ts
// client/mount-checkout.ts
import { paymentFlow } from "@commercetools/checkout-browser-sdk";

export function mountPaymentOnly(sessionId: string, projectKey: string) {
  paymentFlow({
    projectKey,
    region: "us", // browser SDK expects "eu" | "us" | "au"
    sessionId,
    onInfo: (message) => {
      if (message.code === "checkout_completed") {
        // Navigate to server-verified order confirmation route
      }
    },
    onError: (err) => {
      console.error("Checkout SDK error", err.code);
    },
  });
}
```

## 3. API Extensions & Subscriptions

- Use synchronous **API Extensions** sparingly (strict `< 2000ms` total budget, reserve for real-time tax or custom cart validation).
- Use asynchronous **Subscriptions** (AWS SQS / GCP Pub/Sub / Azure Service Bus) for ERP fulfillment, warehouse sync, and CRM order events so third-party latency never blocks `addLineItem` or `createOrderFromCart`.

## Anti-Patterns to Avoid

- **Do NOT issue `manage_orders` or `manage_sessions` OAuth tokens to the browser**.
- **Do NOT chain multiple slow synchronous HTTP API Extensions** on every cart update; offload non-blocking side effects to Subscriptions.

## Verification Checklist

- [ ] BFF acquires OAuth token with least-privilege `manage_sessions:{projectKey}` scope and keeps client secret server-only.
- [ ] Cart version conflicts (`ConcurrentModification` 409) are retried cleanly by fetching latest cart `version`.
- [ ] Order fulfillment/ERP notifications consume asynchronous commercetools Subscriptions with idempotency keys.
