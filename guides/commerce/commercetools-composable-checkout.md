---
name: commercetools-composable-checkout
description: Implement commercetools Composable Commerce with @commercetools/platform-sdk, BFF Checkout Sessions, @commercetools/checkout-browser-sdk, and Extensions.
category: commerce
guide-type: platform
platforms:
  - commercetools
  - nextjs
  - nodejs
standards:
  - pci-dss-4-0
  - oauth2-client-credentials
  - bff-pattern
previewFeature: false
last-verified: "2026-12"
---

# commercetools Composable Commerce & Checkout SDK

commercetools provides MACH-native headless commerce APIs alongside a managed Checkout layer (**commercetools Checkout**) that abstracts PSP integrations, 3DS, and PCI compliance. Enterprise builds combine **`@commercetools/platform-sdk`** in a server-side BFF for catalog, cart, and order orchestration with **`@commercetools/checkout-browser-sdk`** on the frontend—backed by server-minted Checkout Sessions (`manage_sessions:{projectKey}`), synchronous **API Extensions**, and asynchronous **Subscriptions**.

## When to Use

- Building a headless storefront on commercetools Composable Commerce using `@commercetools/platform-sdk` and `@commercetools/ts-client`.
- Choosing between **Complete Checkout (`checkoutFlow`)** and **Payment Only (`paymentFlow`)** in `@commercetools/checkout-browser-sdk`.
- Minting short-lived Checkout Sessions in a BFF so API credentials and `manage_sessions` scopes never touch browser JavaScript.
- Enforcing synchronous pre-checkout stock/fraud checks (`onSubmit` hook + API Extensions) and asynchronous ERP order publishing (Subscriptions).

## Recommended Architecture & Implementation

### 1. BFF Platform Client (`@commercetools/platform-sdk`) & Session Minting

Initialize a server-side `ApiRoot` with `@commercetools/ts-client` (`ClientBuilder`) and `@commercetools/platform-sdk` (`createApiBuilderFromCtpClient`). Keep client credentials (`manage_orders`, `manage_my_orders`, `manage_sessions:{projectKey}`) strictly on the BFF. Verify cart readiness on the server before calling the regional Session API (`https://session.{region}.commercetools.com/{projectKey}/sessions`).

```typescript
// src/bff/commercetools/checkout-session.ts
import { ClientBuilder } from "@commercetools/ts-client";
import { createApiBuilderFromCtpClient } from "@commercetools/platform-sdk";

const projectKey = process.env.CTP_PROJECT_KEY!;
const region = process.env.CTP_REGION!; // e.g. "us-central1.gcp" or "europe-west1.gcp"

const ctpClient = new ClientBuilder()
  .withProjectKey(projectKey)
  .withClientCredentialsFlow({
    host: `https://auth.${region}.commercetools.com`,
    projectKey,
    credentials: {
      clientId: process.env.CTP_CLIENT_ID!,
      clientSecret: process.env.CTP_CLIENT_SECRET!,
    },
    scopes: [`manage_orders:${projectKey}`, `manage_sessions:${projectKey}`],
  })
  .withHttpMiddleware({ host: `https://api.${region}.commercetools.com` })
  .build();

export const apiRoot = createApiBuilderFromCtpClient(ctpClient).withProjectKey({ projectKey });

export async function createCheckoutSessionForCart(cartId: string, applicationKey: string): Promise<string> {
  // 1. Validate cart exists and has line items via Platform SDK
  const { body: cart } = await apiRoot.carts().withId({ ID: cartId }).get().execute();
  if (!cart.lineItems.length) {
    throw new Error("Cannot create checkout session for an empty cart");
  }

  // 2. Obtain scoped OAuth token for Sessions API (manage_sessions:{projectKey})
  const authRes = await fetch(`https://auth.${region}.commercetools.com/oauth/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${process.env.CTP_CLIENT_ID}:${process.env.CTP_CLIENT_SECRET}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      scope: `manage_sessions:${projectKey}`,
    }),
  });
  if (!authRes.ok) throw new Error(`commercetools auth failed: ${authRes.status}`);
  const { access_token } = (await authRes.json()) as { access_token: string };

  // 3. Mint Checkout Session (never expose access_token to browser)
  const sessionRes = await fetch(`https://session.${region}.commercetools.com/${projectKey}/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      cart: { cartRef: { id: cart.id } },
      metadata: { applicationKey },
    }),
  });
  if (!sessionRes.ok) throw new Error(`Checkout session creation failed: ${sessionRes.status}`);
  const session = (await sessionRes.json()) as { id: string };
  return session.id;
}
```

### 2. Frontend SDK: Complete (`checkoutFlow`) vs. Payment Only (`paymentFlow`)

Use `checkoutFlow` when commercetools Checkout owns addresses, shipping methods, and payment UI; use `paymentFlow` when your bespoke storefront manages shipping/billing capture (already persisted on the commercetools Cart) and delegates only PSP payment execution. Use the `onSubmit` hook for final pre-PSP stock or business-rule verification before funds are captured.

```typescript
// src/components/checkout/CommercetoolsPaymentMount.tsx
"use client";

import { useEffect, useRef } from "react";
import { paymentFlow } from "@commercetools/checkout-browser-sdk";

export function CommercetoolsPaymentMount({
  sessionId,
  projectKey,
  region,
  locale,
  onOrderComplete,
}: {
  sessionId: string;
  projectKey: string;
  region: "eu" | "us" | "au";
  locale: string;
  onOrderComplete: (orderId: string) => void;
}) {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    paymentFlow({
      projectKey,
      region,
      sessionId,
      locale,
      onSubmit: async () => {
        const res = await fetch("/api/checkout/validate-stock", { method: "POST" });
        if (!res.ok) {
          return {
            status: "error",
            message: "Inventory changed while checking out. Please review your cart.",
          };
        }
        return { status: "success" };
      },
      onInfo: (message) => {
        if (message.code === "checkout_completed" && message.payload?.order?.id) {
          onOrderComplete(String(message.payload.order.id));
        }
      },
    });
  }, [sessionId, projectKey, region, locale, onOrderComplete]);

  return <div id="ctc-payment-container" />;
}
```

### 3. API Extensions vs. Subscriptions Boundary

- **API Extensions (Synchronous, `<= 2s` hard timeout):** Reserve strictly for synchronous cart/order validation or external tax/price calculation that *must* block an invalid mutation. Always run lightweight serverless endpoints with warm concurrency.
- **Subscriptions (Asynchronous, EventBridge / PubSub / Azure Service Bus):** Use for `OrderCreated`, `OrderStateChanged`, and `PaymentTransactionStateChanged` downstream ERP sync, CRM updates, and {{ GUIDE_REF('ga4-datalayer-measurement-protocol') }} purchase confirmation.

## Anti-Patterns & Deprecated Approaches

- **Using legacy `@commercetools/sdk-client` / `@commercetools/api-request-builder` v1 packages:** Use `@commercetools/ts-client` + `@commercetools/platform-sdk`.
- **Creating Checkout Sessions from browser JavaScript or exposing `manage_sessions:{projectKey}` in `NEXT_PUBLIC_*`:** Session minting must happen strictly in your server BFF after authenticating the buyer's cart ownership.
- **Calling `paymentFlow` before shipping/billing addresses and shipping method are set on the Cart:** Unlike `checkoutFlow`, `paymentFlow` requires a fully hydrated Cart ready for payment authorization.
- **Running slow ERP calls or email/CRM dispatches inside synchronous API Extensions:** commercetools enforces strict ~2-second extension timeouts; offload post-order side effects to Subscriptions.

## Enterprise & Multi-Team Delivery Considerations

- **Least-Privilege API Clients:** Split BFF API clients by capability—`storefront-read` (`view_published_products`), `cart-bff` (`manage_my_orders` / `manage_orders`), and `checkout-session-minter` (`manage_sessions`).
- **Cart Version Conflict Handling:** Use the retry pattern in {{ GUIDE_REF('commerce') }} (`version` mismatch `409 Conflict`) when concurrent mini-cart updates or promotions modify the Cart.
- **Multi-Store & Channel Partitioning:** Scope carts, stores (`inStoreKey`), and product-selection projections per tenant using {{ GUIDE_REF('multi-brand-multi-locale-governance') }}.
- **Extension Circuit Breakers:** Enforce aggressive internal timeouts (`<= 1200ms`) inside API Extensions so downstream tax/stock blips return deterministic fallback/error responses before commercetools aborts the request.

## Verification Checklist

- [ ] `@commercetools/platform-sdk` and `@commercetools/ts-client` run exclusively in server/BFF modules with zero credentials leaked to client bundles.
- [ ] BFF `/api/checkout/session` validates cart ownership and line-item presence before calling the Sessions API (`manage_sessions:{projectKey}`).
- [ ] `paymentFlow` carts always contain validated shipping address, billing address, and shipping method before SDK initialization.
- [ ] `onSubmit` validation hook handles stock failure gracefully without leaving orphaned PSP authorizations.
- [ ] ERP order export and purchase telemetry consume asynchronous commercetools Subscriptions idempotently rather than synchronous API Extensions.
