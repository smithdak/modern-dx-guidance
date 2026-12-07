# Composable & Enterprise Headless Commerce

Headless commerce separates high-velocity storefront discovery (PDPs, PLPs, search, editorial landing pages) from transactional state (carts, promotions, tax, inventory allocation, payment capture, and ERP order fulfillment). When engineering teams cut corners by trusting client-supplied prices, calling PSPs without PCI SAQ-A isolation, or processing order webhooks without idempotency keys, businesses suffer oversold inventory, duplicate charges, and compliance audit failures. This discipline sets the engineering baseline across enterprise commerce stacks.

## When to Use

- Architecting the transactional boundary between a headless storefront (Next.js, React Router, AEM EDS) and a commerce engine.
- Selecting and implementing platform patterns across `shopify-hydrogen-storefront-functions` (via `npx -y modern-dx-guidance@latest retrieve "shopify-hydrogen-storefront-functions"`), `commercetools-composable-checkout` (via `npx -y modern-dx-guidance@latest retrieve "commercetools-composable-checkout"`), `adobe-commerce-dropins-mesh` (via `npx -y modern-dx-guidance@latest retrieve "adobe-commerce-dropins-mesh"`), or `ordercloud-configured-commerce` (via `npx -y modern-dx-guidance@latest retrieve "ordercloud-configured-commerce"`).
- Designing idempotent cart-to-order state transitions, BFF session minting, and asynchronous ERP/OMS webhook consumers.
- Scoping PCI DSS 4.0 compliance boundaries for custom or embedded checkouts.

## Recommended Architecture & Implementation

### 1. Server-Authoritative Cart & Idempotent Order Orchestration

Never compute authoritative totals, taxes, or promotional discounts exclusively in browser JavaScript. Every cart mutation passes through a BFF or server action using optimistic concurrency (`version` / cart revision) and an idempotency key (`Idempotency-Key` / `cartId:checkoutAttempt`) so double-clicks or network retries cannot double-charge or fork orders.

```typescript
// src/commerce/cart-orchestrator.ts
export interface CartLineInput {
  sku: string;
  quantity: number;
}

export interface AuthoritativeCart {
  id: string;
  version: number;
  currency: string;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  lines: Array<{ lineId: string; sku: string; quantity: number; unitPriceCents: number }>;
}

export interface CommerceEnginePort {
  getCart(cartId: string): Promise<AuthoritativeCart>;
  addLine(cartId: string, expectedVersion: number, line: CartLineInput): Promise<AuthoritativeCart>;
}

export async function addCartLineWithRetry(
  port: CommerceEnginePort,
  cartId: string,
  line: CartLineInput,
  maxRetries = 2
): Promise<AuthoritativeCart> {
  if (!Number.isInteger(line.quantity) || line.quantity <= 0 || line.quantity > 999) {
    throw new Error(`Invalid cart quantity: ${line.quantity}`);
  }

  let attempt = 0;
  while (true) {
    const current = await port.getCart(cartId);
    try {
      return await port.addLine(cartId, current.version, line);
    } catch (error) {
      const isVersionConflict =
        error instanceof Error && /409|ConcurrentModification|VersionMismatch/i.test(error.message);
      if (!isVersionConflict || attempt >= maxRetries) {
        throw error;
      }
      attempt += 1;
    }
  }
}
```

### 2. PCI Scope Isolation & Payment Boundary

Keep raw Primary Account Numbers (PAN) and CVV values completely out of your storefront DOM, BFF servers, logs, and analytics pipelines. Delegate card entry to hosted payment iframes, tokenized PSP elements, or platform-hosted sessions (Shopify Checkout, commercetools Checkout SDK, Stripe Elements, Adyen Drop-in) to preserve PCI DSS 4.0 SAQ-A eligibility.

### 3. Asynchronous Order Fulfillment & Analytics Deduplication

Process post-purchase ERP syncs, inventory reservations, and server-side purchase telemetry (`transaction_id` = canonical `orderNumber` / `orderId`) from verified commerce webhooks pushed into a durable queue—never relying on browser `thank-you` page redirects alone. Pair order webhooks with `ga4-datalayer-measurement-protocol` (via `npx -y modern-dx-guidance@latest retrieve "ga4-datalayer-measurement-protocol"`) for deduplicated server-side conversion tracking and `crm-integrations` (via `npx -y modern-dx-guidance@latest retrieve "crm-integrations"`) for durable outbox delivery.

## Anti-Patterns & Deprecated Approaches

- **Trusting client-submitted prices, discounts, or tax amounts in checkout requests:** Totals must always be recalculated and verified server-side by the commerce engine, ERP integration event, or Shopify Function before payment authorization.
- **Caching cart, customer pricing, or checkout routes at the CDN edge:** Authenticated or cart-bearing endpoints must return `Cache-Control: private, no-store` to prevent cross-customer data exposure.
- **Synchronous ERP/WMS order creation inside the browser checkout return URL:** Browser tabs close before redirects complete; always trigger ERP order export from a durable, HMAC-verified `order.created` webhook.
- **Firing purchase analytics solely from client-side thank-you pages without `transaction_id` deduplication:** Ad blockers and page refreshes distort revenue; send server-side confirmation keyed by `transaction_id` + `event_id` (see `analytics` (via `npx -y modern-dx-guidance@latest retrieve "analytics"`)).

## Enterprise & Multi-Team Delivery Considerations

- **Catalog & Price Caching Tiers:** Separate fast-changing inventory/customer-contract price lookups (short TTL or BFF circuit breaker per `composable-architecture-boundaries` (via `npx -y modern-dx-guidance@latest retrieve "composable-architecture-boundaries"`)) from long-lived catalog descriptions and media cached via surrogate tags.
- **B2B vs B2C Data Partitioning:** Enforce buyer-organization, price-list, and approval-workflow checks in the BFF using server-verified session claims—never by trusting client-supplied `companyId` or `priceListId` query parameters.
- **Structured Data & Merchant Feeds:** Keep server-rendered `Product`/`Offer` JSON-LD (`structured-data-json-ld` (via `npx -y modern-dx-guidance@latest retrieve "structured-data-json-ld"`)) and Google Merchant API v1 feeds (`first-party-attribution-google-merchant-api` (via `npx -y modern-dx-guidance@latest retrieve "first-party-attribution-google-merchant-api"`)) synchronized with authoritative commerce pricing and availability.
- **Observability Without PII:** Emit metrics for `cart.add_to_cart.latency_ms`, `checkout.session.errors`, and `webhook.order_created.lag_ms` without logging addresses, emails, or payment tokens.

## Verification Checklist

- [ ] Every cart mutation uses optimistic version concurrency or server-managed cart locks and validates quantity/SKU server-side.
- [ ] Zero raw cardholder data (PAN/CVV) touches storefront React state, BFF memory, or telemetry payloads.
- [ ] All cart, session, and checkout API responses emit `Cache-Control: private, no-store`.
- [ ] Order fulfillment and server-side purchase telemetry run from HMAC-verified, idempotent webhook consumers keyed by `orderId`.
- [ ] Browser refresh on the order confirmation page does not duplicate orders, ERP exports, or GA4 `purchase` events.
