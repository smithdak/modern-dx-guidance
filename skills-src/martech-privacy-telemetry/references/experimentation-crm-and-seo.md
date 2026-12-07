# Edge Experimentation, CRM Webhooks & Technical SEO

## 1. Zero-Flicker Experimentation & Feature Flagging

Never inject synchronous render-blocking anti-flicker scripts (`async-hide` / `opacity: 0` timeouts) that destroy LCP. Bucket users in **Edge Middleware** or SSR before cache resolution using cookies/headers:

- **Vercel Flags SDK (`flags`)**: Declare typed flags with `flag()`, `dedupe`, and `precompute` (`@flags-sdk/optimizely`, `@flags-sdk/launchdarkly`, etc.) so static/ISR routes stay cacheable per variant combination.
- **Optimizely Feature Experimentation (v6+)**: Sync the datafile via webhook/CDN cache, evaluate flags with `.decide(key)` (never deprecated `activate()`/`isFeatureEnabled()`), track conversions with `.track()`, and enforce Local Holdouts to prevent SRM (Sample Ratio Mismatch).
- **Sitecore Personalize**: Author Decision Models, Decision Tables, and Programmables; invoke interactive/triggered experiences server-side via `@sitecore-cloudsdk/personalize`.
- **LaunchDarkly**: Use `@launchdarkly/node-server-sdk` with edge store adapters (Redis/Edge Config) and structured multi-kind evaluation contexts (`user`, `tenant`, `device`).

## 2. Marketing Automation & CRM Engineering Integrations

- **Webhook Verification & Durable Queues**: Verify incoming signatures over raw request bytes (`X-HubSpot-Signature-v3` with timestamp skew check `<= 5 minutes`), enqueue CRM mutations into a durable outbox with deterministic idempotency keys, honor `Retry-After` headers + exponential backoff, and allowlist only non-sensitive PII fields.
- **HubSpot**: Use CRM v3 / date-versioned APIs (`platformVersion: "2026.03"`+ Projects Private Apps or Service Keys), Forms Definition (`/marketing/v3/forms/`) and Forms Submissions v3 (`api.hsforms.com/submissions/v3/integration/submit/:portalId/:formGuid`)—never legacy `hapikey=` query parameters or `/contacts/v1/`.
- **Marketo Engage**: Cache OAuth tokens server-side and enforce a client-side concurrency semaphore (`<= 10` concurrent requests) plus sliding-window rate limiter (`<= 100` requests per `20s`) around `/rest/v1/leads.json` and `/rest/v1/leads/submitForm.json`.
- **Salesforce Marketing Cloud (SFMC)**: Authenticate via OAuth2 `/v2/token`, dispatch transactional emails and Journey Builder API Events via REST, and batch Data Extension upserts via `/hub/v1/dataevents/key:{key}/rowset`, reserving SOAP only for legacy metadata objects unsupported in REST.

## 3. Technical SEO, Structured Data & Google Merchant API v1

- **Schema.org JSON-LD**: Server-render validated JSON-LD (`Product`, `Offer`, `MerchantReturnPolicy`, `OfferShippingDetails`, `AggregateRating`, `BreadcrumbList`, `Organization`, `Article`, `FAQPage`) with strict escaping against `</script>` injection.
- **Sitemaps, Robots & `hreflang`**: Shard dynamic XML sitemaps at `<= 50,000` URLs per file with CMS/commerce webhook `lastmod`, block faceted filter query parameters in edge `robots.txt`, and emit bidirectional `hreflang` (`x-default` + BCP-47 regionals) paired with self-referencing canonicals.
- **First-Party Attribution & Google Merchant API v1**: Capture UTMs and click IDs (`gclid`, `gbraid`, `wbraid`, `fbclid`, `ttclid`) into `HttpOnly`, consent-gated first-party cookies on the server. Stream catalog updates to **Google Merchant API v1** (`https://merchantapi.googleapis.com/products/v1/accounts/{account}/productInputs` after one-time `developerRegistration:registerGcp` GCP project binding)—never the deprecated Content API for Shopping (`content.googleapis.com/content/v2.1`).

## Verification Checklist

- [ ] Zero render-blocking anti-flicker CSS snippets; variants resolve at edge/SSR before paint.
- [ ] HubSpot webhooks validate `X-HubSpot-Signature-v3` + timestamp; zero `hapikey=` query strings or `/contacts/v1/` calls.
- [ ] Marketo client enforces max 10 concurrent calls and `100 req / 20s` throttling.
- [ ] Product feed pipelines target `merchantapi.googleapis.com` (`ProductInput` + `registerGcp`), not `shoppingcontent`.
