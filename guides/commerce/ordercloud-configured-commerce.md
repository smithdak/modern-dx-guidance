---
name: ordercloud-configured-commerce
description: Architect B2B and marketplace commerce on Sitecore OrderCloud using ordercloud-javascript-sdk and Integration Events, or Optimizely Configured Commerce Spire.
category: commerce
guide-type: platform
platforms:
  - sitecore-ordercloud
  - optimizely-configured-commerce
  - nextjs
standards:
  - hmac-sha256
  - oauth2
  - b2b-commerce
previewFeature: false
last-verified: "2026-12"
---

# Sitecore OrderCloud & Optimizely Configured Commerce

Complex B2B, distributor, and multi-vendor marketplace engagements require specialized capabilities—organization hierarchies, buyer approval rules, contract price schedules, and ERP-driven freight/tax calculation—that consumer D2C carts lack. In the Sitecore and Optimizely ecosystems, these workloads are served by **Sitecore OrderCloud** (`ordercloud-javascript-sdk` + Integration Events middleware) and **Optimizely Configured Commerce** (Spire React/TypeScript storefront + REST API v2 extensions).

## When to Use

- Implementing headless B2B/B2X or marketplace storefronts on **Sitecore OrderCloud** (`api.ordercloud.io/v1`).
- Securing OrderCloud **Integration Events** (`OrderCalculate`, `OrderSubmit`, `OpenIDConnect`) via `X-OC-Hash` HMAC-SHA256 verification.
- Building or extending **Optimizely Configured Commerce** storefronts using the modern **Spire** widget architecture and **REST API v2** (`/api/v2/`).
- Isolating B2B customer-specific pricing, credit limits, and ERP order submission behind authenticated BFF/middleware boundaries.

## Recommended Architecture & Implementation

### 1. Sitecore OrderCloud: `ordercloud-javascript-sdk` & Middleware Integration Events

Configure `ordercloud-javascript-sdk` per request/context (avoiding shared mutable global token state across concurrent SSR requests for different buyers). Use `OrderCloud` Integration Events (`OrderCalculate`, `OrderCheckout` / `OrderSubmit`) in a dedicated Node.js/TypeScript middleware service, always verifying the raw request body against `X-OC-Hash` using your Webhook Hash Key before computing tax, shipping rates, or ERP credit holds.

```typescript
// src/ordercloud/client.ts
import { Configuration, Auth, Tokens } from "ordercloud-javascript-sdk";

Configuration.Set({
  baseApiUrl: process.env.ORDERCLOUD_API_URL || "https://api.ordercloud.io",
  timeoutInMilliseconds: 10_000,
});

export async function authenticateSellerMiddleware(): Promise<string> {
  const response = await Auth.ClientCredentials(
    process.env.ORDERCLOUD_MIDDLEWARE_CLIENT_SECRET!,
    process.env.ORDERCLOUD_MIDDLEWARE_CLIENT_ID!,
    ["OrderAdmin", "ProductReader", "BuyerReader", "OverrideUnitPrice"]
  );
  return response.access_token;
}

export function setScopedBuyerToken(buyerAccessToken: string): void {
  // Prefer passing accessToken explicitly per SDK call in multi-user SSR: e.g., Me.Get({ accessToken })
  Tokens.SetAccessToken(buyerAccessToken);
}
```

```typescript
// src/app/api/ordercloud/integration-events/order-calculate/route.ts
import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

function verifyOrderCloudHash(rawBody: string, headerHash: string | null, hashKey: string): boolean {
  if (!headerHash) return false;
  const computed = createHmac("sha256", hashKey).update(rawBody, "utf8").digest("base64");
  const a = Buffer.from(headerHash, "utf8");
  const b = Buffer.from(computed, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const ocHash = request.headers.get("x-oc-hash");
  const hashKey = process.env.ORDERCLOUD_WEBHOOK_HASH_KEY;

  if (!hashKey || !verifyOrderCloudHash(rawBody, ocHash, hashKey)) {
    return NextResponse.json({ error: "Invalid X-OC-Hash signature" }, { status: 401 });
  }

  const payload = JSON.parse(rawBody) as {
    OrderWorksheet: {
      Order: { ID: string; Subtotal: number };
      LineItems: Array<{ ID: string; ProductID: string; Quantity: number }>;
    };
  };

  // Compute authoritative tax/shipping override from ERP/tax engine
  const calculatedTax = Number((payload.OrderWorksheet.Order.Subtotal * 0.0825).toFixed(2));

  return NextResponse.json({
    TaxTotal: calculatedTax,
    HttpStatusCode: 200,
    UnhandledErrorBody: null,
  });
}
```

### 2. Optimizely Configured Commerce: Spire Storefront & REST API v2

For Optimizely Configured Commerce, build custom UI widgets inside a Spire blueprint (`src/FrontEnd/modules/blueprints/<client-blueprint>/`) using Redux/handlers backed by the **REST API v2** (`/api/v2/`). Extend server behavior through versioned `.NET` pipeline/handler extensions (`IntegrationPipeline` / `HandlerChain`) and Wis/Integration jobs rather than patching legacy Classic MVC Razor themes.

```typescript
// src/FrontEnd/modules/blueprints/acme-b2b/src/Services/ErpQuoteService.ts
export interface ContractQuoteSummary {
  quoteNumber: string;
  expirationDateIso: string;
  contractTotal: number;
}

export async function fetchContractQuoteV2(quoteId: string): Promise<ContractQuoteSummary> {
  const response = await fetch(`/api/v2/rfq/quotes/${encodeURIComponent(quoteId)}?expand=quoteLineCollection`, {
    method: "GET",
    headers: { Accept: "application/json" },
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(`Configured Commerce REST v2 quote lookup failed (${response.status})`);
  }

  const quote = (await response.json()) as {
    quoteNumber: string;
    expirationDate: string;
    orderSubTotal: number;
  };

  return {
    quoteNumber: quote.quoteNumber,
    expirationDateIso: quote.expirationDate,
    contractTotal: quote.orderSubTotal,
  };
}
```

Pair B2B storefronts with {{ GUIDE_REF('sitecore-xm-cloud-content-sdk') }} or {{ GUIDE_REF('optimizely-cms-saas-graph') }} for editorial content and {{ GUIDE_REF('composable-architecture-boundaries') }} for ERP pricing circuit breakers.

## Anti-Patterns & Deprecated Approaches

- **Sharing global `Tokens.SetAccessToken()` across concurrent Node.js SSR requests:** Mutating a module-level token singleton in multi-user SSR causes cross-buyer session leaks! Always pass `{ accessToken }` per request in OrderCloud SDK calls or isolate per-request instances.
- **Accepting OrderCloud Integration Events or Webhooks without verifying `X-OC-Hash`:** Unverified `/ordercalculate` or `/ordersubmit` endpoints allow external attackers to spoof tax/shipping overrides or forge order completion.
- **Customizing Optimizely Configured Commerce via legacy Classic MVC `.cshtml` themes or REST API v1:** New Configured Commerce engagements must target **Spire** blueprints and **REST API v2** (`/api/v2/`).
- **Allowing buyers to self-assign OrderCloud Seller/Admin roles or pass arbitrary `UnitPrice` overrides from the browser:** Price overrides (`OverrideUnitPrice`) belong exclusively to authenticated Seller middleware and Integration Events.

## Enterprise & Multi-Team Delivery Considerations

- **B2B Approval Workflows & Security Profiles:** Enforce OrderCloud Security Profiles (`BuyerUser` vs `BuyerAdmin` / `OrderApprover`) and Configured Commerce Customer/ShipTo assignment rules server-side on every cart and quote mutation.
- **Integration Event Latency Budgets:** OrderCloud Integration Events run synchronously during checkout (`Calculate` / `Submit`); keep tax/shipping lookups under 1,500ms with cached rate tables and deterministic error payloads (`Succeeded: false` with clear validation messages).
- **Multi-Warehouse & Contract Pricing Caching:** Never cache buyer-specific contract prices or inventory allocations in shared public CDN layers; mark `/api/v2/products/...` personalized pricing calls `Cache-Control: private, no-store`.
- **Order Submission Replay Safety:** Store processed `Order.ID` idempotency records in middleware before transmitting orders to SAP/NetSuite/Dynamics ERP.

## Verification Checklist

- [ ] Multi-user SSR routes pass per-request `accessToken` explicitly (never relying on shared global `Tokens` singletons across requests).
- [ ] All OrderCloud Integration Event and Webhook handlers verify `X-OC-Hash` using `crypto.timingSafeEqual` over the raw body.
- [ ] Optimizely Configured Commerce customizations live inside a client Spire blueprint consuming `/api/v2/` endpoints rather than Classic themes or `/api/v1/`.
- [ ] Price overrides, credit checks, and freight calculations run exclusively in server middleware/Integration Events—never trusted from client payloads.
- [ ] Buyer-specific catalog pricing and quote responses set `Cache-Control: private, no-store`.
