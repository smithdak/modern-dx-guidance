# Analytics, sGTM & CDP Identity

## 1. GA4 Typed `dataLayer` & Measurement Protocol v2

Always clear the previous `ecommerce` object (`dataLayer.push({ ecommerce: null })`) before pushing GA4 ecommerce events (`view_item`, `add_to_cart`, `begin_checkout`, `purchase`), and share a deterministic `transaction_id` / `event_id` with **GA4 Measurement Protocol v2** (`https://www.google-analytics.com/mp/collect`) for server-side purchase confirmation:

```ts
// Server-side GA4 Measurement Protocol v2 dispatch (consent-gated)
export async function sendGa4Purchase(params: {
  measurementId: string;
  apiSecret: string;
  clientId: string;
  sessionId: string;
  transactionId: string;
  currency: string;
  value: number;
  analyticsConsentGranted: boolean;
}) {
  if (!params.analyticsConsentGranted) return;

  const url = `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(params.measurementId)}&api_secret=${encodeURIComponent(params.apiSecret)}`;
  await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: params.clientId,
      events: [
        {
          name: "purchase",
          params: {
            transaction_id: params.transactionId,
            session_id: params.sessionId,
            currency: params.currency,
            value: params.value,
          },
        },
      ],
    }),
    signal: AbortSignal.timeout(3000),
  });
}
```

## 2. Server-Side GTM (sGTM), RudderStack, Snowplow & OpenTelemetry

- **sGTM**: Host the server container on a first-party subdomain (`https://metrics.<brand>.com`), validate incoming GA4 Client requests, apply **Transformations** to drop raw PII (emails, phone numbers, full street addresses) before dispatching downstream tags, and preserve `gcs`/`gcd` consent signals.
- **sGTM IP governance (Jan 11, 2027)**: sGTM shifts to per-tag IP processing where Google Ads, DV360, SA360, and CM360 tags receive full visitor IPs by default—configure a Custom Variable Template calling `require('getAnonymizedIpAddress')()` paired with an `Augment event` Transformation overwriting `ip_override` scoped to Google advertising tags, and mask `X-Forwarded-For` at the edge proxy on `Sec-GPC: 1` or denied consent.
- **RudderStack & Snowplow**: Enforce schema contracts via RudderStack Tracking Plans or Snowplow `@snowplow/browser-tracker` self-describing Iglu JSON schemas (`iglu:com.example/checkout_step/jsonschema/1-0-0`), correlating frontend actions to backend spans with W3C `traceparent` headers.

## 3. CDPs & Identity Resolution

- **Segment**: Use `@segment/analytics-next` (Analytics.js 2.0) with Protocols Tracking Plans, Unify/Profiles API, or Segment Edge SDK behind a first-party proxy (`/seg/assets`) rather than legacy unproxied `SNIPPET_VERSION="4.x"` v1 snippets.
- **Sitecore CDP**: Use `@sitecore-cloudsdk/core` + `@sitecore-cloudsdk/events` on SitecoreAI projects (and `@sitecore/engage` only on non-SitecoreAI stacks), keeping identity merge rules strictly deterministic (verified `email` / `customerId`, never mutable display names).
- **Adobe Experience Platform (AEP)**: Use `@adobe/alloy` (`alloy.js`) targeting Adobe Experience Edge (`adobedc.net`) with Datastreams, XDM schemas, `identityMap`, and `idMigrationEnabled: true` during ECID transitions—replacing deprecated `AppMeasurement.js`, `at.js`, and `VisitorAPI.js`.
- **Optimizely Data Platform (ODP)**: Route server/client events to the regional ODP endpoint (`api.us1.odp.optimizely.com`, `api.eu1.odp.optimizely.com`, or `api.au1.odp.optimizely.com`) and call `@optimizely/optimizely-sdk` v6 `sendOdpEvent(action, type?, identifiers?, data?)` (where `identifiers` is `Map<string, string>` and `data` is `Map<string, unknown>`, e.g. `optimizelyClient.sendOdpEvent("purchase", "ecommerce", new Map([["email", email]]), new Map<string, unknown>([["order_id", orderId]]))`) for Real-Time Audiences stitching.

## Anti-Patterns & Deprecated Approaches

- **Do NOT use Universal Analytics (`UA-XXXX-Y` / `analytics.js`)**—fully decommissioned; use GA4 (`G-XXXX`).
- **Do NOT use legacy Adobe `AppMeasurement.js`, `at.js`, or `Visitor.getInstance()`**; migrate to `@adobe/alloy`.
- **Do NOT use standalone `@sitecore/engage` on SitecoreAI Content SDK apps**; use `@sitecore-cloudsdk/*`.

## Verification Checklist

- [ ] `transaction_id` / `event_id` matches between client `dataLayer` and server-side Measurement Protocol v2 / sGTM.
- [ ] sGTM runs on a first-party subdomain and redacts PII fields via Server Container Transformations.
- [ ] CDP identity merges only on verified deterministic identifiers (`email` / `customerId`) after authentication or explicit form submission.
