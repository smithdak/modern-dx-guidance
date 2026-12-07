# Adobe Commerce Drop-ins, OrderCloud & Configured Commerce

## 1. Adobe Commerce (Storefront Drop-ins, API Mesh & App Builder)

For modern Adobe Commerce storefronts, adopt **Storefront Drop-ins** (`@dropins/*`, e.g., `@dropins/storefront-cart`, `@dropins/storefront-checkout`, `@dropins/storefront-pdp`) layered on **Edge Delivery Services**, unified via **Adobe API Mesh** and extended out-of-process with **Adobe Developer App Builder** microservices.

- **API Mesh**: Federates Commerce GraphQL, Catalog Service, Live Search, and external ERP/CMS GraphQL/REST sources behind a single edge endpoint with response caching.
- **App Builder**: Runs custom pricing, ERP inventory checks, and order webhooks as serverless I/O Runtime actions triggered by Adobe I/O Events—keeping the core Commerce monolith upgrade-safe.
- **Avoid**: Legacy **Luma** theme customizations, heavy in-process PHP observer/plugin overrides for external integrations, and **PWA Studio** (superseded by EDS + Drop-ins).

## 2. Sitecore OrderCloud

Use `ordercloud-javascript-sdk` with explicit **Buyer**, **Seller**, and **Supplier** role separation:

- **Browser**: Authenticate only with Buyer client IDs (`OrderReader`, `Shopper`) via anonymous/registered token exchange.
- **Middleware / Integration Events**: Implement OrderCloud **OrderCalculate**, **OrderCheckout**, and **OpenIDConnect** Integration Events in a serverless API verified via `X-oc-hash` (HMAC-SHA256 using your Integration Event Hash Key)!

```ts
import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyOrderCloudHash(rawBody: string, headerHash: string, hashKey: string): boolean {
  const expected = createHmac("sha256", hashKey).update(rawBody).digest("base64");
  const a = Buffer.from(headerHash, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
```

## 3. Optimizely Configured Commerce (Spire & REST API v2)

- Build custom storefront widgets in the React-based **Spire CMS** blueprint rather than legacy Classic/AngularJS themes.
- Extend commerce workflows through **REST API v2** (`/api/v2/*` with OData `$expand`/`$select` projections) and server-side Extension Pipelines (`Handler` overrides) rather than embedding heavy business logic in client components.

## Verification Checklist

- [ ] Adobe Commerce integrations use API Mesh + App Builder out-of-process rather than Luma/PWA Studio or blocking PHP observers.
- [ ] OrderCloud Integration Event endpoints verify `X-oc-hash` with `timingSafeEqual` over the raw body before trusting tax/shipping/order calculations.
- [ ] Optimizely Configured Commerce widgets target Spire CMS and project only required fields via REST API v2.
