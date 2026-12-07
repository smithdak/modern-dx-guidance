<p align="center">
  <img src="assets/logo.svg" alt="Modern DX Guidance logo" width="112" />
</p>

<h1 align="center">Modern DX Guidance</h1>

<p align="center">
  Offline engineering guidance, deterministic legacy checks, and AI coding-agent skills for <strong>modern digital experience and agentic engineering</strong>—covering composable DXP, commerce, privacy-first Martech, and frontier agentic delivery, bundled with Google's <a href="https://github.com/GoogleChrome/modern-web-guidance"><code>modern-web-guidance</code></a>.
  <br />
  <sub>Built for delivering modern digital and agentic experiences across small-to-large multi-team client engagements.</sub>
</p>

<p align="center">
  <code>Node.js &gt;= 22</code> &middot;
  <code>Zero Runtime Dependencies</code> &middot;
  <code>56 DX + 214 Web Guides</code> &middot;
  <code>6 Skill Packs</code> &middot;
  <code>10 Agent Ecosystems</code> &middot;
  <code>Apache-2.0 &amp; CC-BY-4.0</code>
</p>

<p align="center">
  <a href="#quickstart">Quickstart</a> &middot;
  <a href="#why">Why</a> &middot;
  <a href="#whats-included">What's Included</a> &middot;
  <a href="#how-it-works">How It Works</a> &middot;
  <a href="#legacy-pattern-scanner">Legacy Scanner (33 Rules)</a> &middot;
  <a href="#stack-detector-doctor">Doctor</a> &middot;
  <a href="#reproducible-eval-suite--docs-explorer">Evals &amp; Explorer</a> &middot;
  <a href="#available-skill-packs">Skill Packs</a> &middot;
  <a href="#project-configuration-mdgrc">Configuration</a> &middot;
  <a href="#development--contributing">Contributing</a>
</p>

---

## Quickstart

```sh
npx -y modern-dx-guidance@latest install
```

Installs both **`modern-dx-guidance`** (modern digital experience, commerce, Martech, and multi-team agentic delivery) and vendored **`modern-web-guidance`** (modern HTML, CSS, browser APIs, accessibility, CWV) into `.agents/skills/` with zero external runtime dependencies (requires **Node.js 22 or later**). Pass `--dx-only` to install only DX skills, or see [Alternative Installation Methods](#alternative-installation-methods).

### Try it without installing

```sh
# Search the offline corpus for relevant guides (returns up to 10 JSON matches)
npx -y modern-dx-guidance@latest search "sitecore xm cloud content sdk"

# Retrieve a full guide by ID
npx -y modern-dx-guidance@latest retrieve "google-consent-mode-v2"

# Detect workspace stack, recommend a delivery profile, and list priority guides
npx -y modern-dx-guidance@latest doctor .

# Scan a codebase for deprecated DXP, commerce, or Martech patterns (SARIF / Markdown / JSON / text)
npx -y modern-dx-guidance@latest legacy-scan . --format markdown
```

<details>
<summary><strong>Running from a local clone, Windows (<code>npx.cmd</code>), <code>pnpx</code>, or offline</strong></summary>

- **Local clone / air-gapped environments**: Run either self-contained bundle directly with Node.js `>= 22` (or from `.agents/skills/` after installing):
  ```sh
  node skills/modern-dx-guidance/modern-dx.mjs search "commercetools checkout"
  node skills/modern-dx-guidance/modern-dx.mjs legacy-scan ./src --json
  node skills/modern-web-guidance/modern-web.mjs search "dialog modal"
  ```
- **Windows PowerShell / cmd**: Use `npx.cmd -y modern-dx-guidance@latest ...` if `npx` shim resolution fails.
- **pnpm workspaces**: Use `pnpx modern-dx-guidance@latest ...`.
- **Cached offline npm**: Use `npx --offline modern-dx-guidance ...`.

</details>

> [!IMPORTANT]
> **Featured Playbook & Readiness Studio: 2027 GA4 → Google Ads & sGTM IP Changes**
>
> Building on **June 15, 2026** (Google Signals uncoupling from Ads data sharing) and **August 3, 2026** (IAB TCF v2.2 **Feature 3** registration), two hard architectural deadlines take effect with **no global GA4 or sGTM Admin UI opt-out toggle**:
> - **Jan 11, 2027**: sGTM shifts to per-tag IP processing—Google Ads, DV360, SA360, and CM360 (Floodlight) server tags receive full visitor IPs by default unless redacted via `getAnonymizedIpAddress()` + `Augment event` `ip_override` Transformations or edge masking.
> - **Feb 1, 2027**: GA4 web tags (`gtag.js`/GTM) and the Firebase SDK automatically send encrypted IP addresses for EEA/UK/CH traffic to linked Google Ads accounts, governed solely by Consent Mode v2 (`ad_storage`, `ad_user_data`, `ad_personalization`), IAB TCF v2.2 Feature 3, or unlinking.
>
> Read the full engineering playbook in [`google-analytics-ads-ip-consent-governance`](guides/privacy/google-analytics-ads-ip-consent-governance.md), run the interactive **IP Readiness Studio** in the [Docs Explorer](docs/index.html), or verify your codebase offline with `npx -y modern-dx-guidance@latest doctor .` and `npx -y modern-dx-guidance@latest legacy-scan . --format markdown`.

## Why

Coding agents frequently default to legacy digital experience and Martech patterns because model training data is saturated with older integrations—generating `@sitecore-jss/*` and Experience Editor chromes on greenfield XM Cloud builds, deprecated Shopify `checkoutCreate` mutations, Adobe `AppMeasurement.js` / `at.js`, sunsetted Universal Analytics `UA-*` snippets, Consent Mode v1, HubSpot `hapikey` query auth, or render-blocking anti-flicker scripts.

**Modern DX Guidance** puts verified, current engineering patterns directly into your agent's context window:

- **Current Official SDKs & Standards**: Steers agents toward verified modern APIs (`@sitecore-content-sdk/nextjs`, Shopify Cart API & Functions, commercetools Checkout SDK, `@adobe/alloy`, Consent Mode v2, Google Merchant API v1) instead of deprecated patterns.
- **Small-to-Large Multi-Team Delivery Guardrails**: Encodes production digital experience and agentic engineering practices—BFF secret isolation, secure preview & on-demand revalidation, zero-flicker edge experimentation, consent-first dispatch, and HMAC-verified idempotent webhooks.
- **Offline & Zero-Dependency**: Runs locally in milliseconds using built-in Node.js modules with no API keys, external databases, or third-party runtime dependencies.

> [!NOTE]
> **Strict Engineering Scope Boundary**: Modern DX Guidance covers engineering-facing deliverables across DXP, commerce, analytics/sGTM, CDPs, experimentation/feature flags, consent/privacy compliance, CRM/webhook pipelines, and technical SEO/merchant feeds. Non-coding Marketing Operations (paid media buying, campaign calendars, email copywriting/newsletter creative workflows, and social media scheduling) are intentionally out of scope. See [`non-coding-marops-boundary`](guides/agency-delivery/non-coding-marops-boundary.md).

## What's Included

**56 authoritative DX guides across 11 domains** plus a vendored copy of Google's **`modern-web-guidance`** (**214 modern web platform guides**) for one cohesive, air-gapped install—built to be token-efficient, action-oriented, and aligned with current official documentation.

<table width="100%" style="border-collapse: collapse; border: none;">
  <tr style="border: none;">
    <td width="33%" valign="top" style="border: none; padding: 6px;">
      <h4>🧭 Agency Pre-Sales (4)</h4>
      <p style="font-size: 0.9em; line-height: 1.4;">Opportunity qualification, RFP compliance matrices, technical discovery &amp; <code>legacy-scan</code> audits, WBS/SOW estimation, and ARB gates.</p>
    </td>
    <td width="33%" valign="top" style="border: none; padding: 6px;">
      <h4>🏛️ Agency Delivery (9)</h4>
      <p style="font-size: 0.9em; line-height: 1.4;">Multi-team governance, composable boundaries, delivery operations, MCP/agentic tool boundaries, agent evals, QA/release &amp; cutover, and managed services.</p>
    </td>
    <td width="33%" valign="top" style="border: none; padding: 6px;">
      <h4>⚙️ Agency Practice (4)</h4>
      <p style="font-size: 0.9em; line-height: 1.4;">Staffing &amp; utilization planning, reusable accelerators, background vs. foreground IP licensing, knowledge management, and partner co-sell.</p>
    </td>
  </tr>
  <tr style="border: none;">
    <td width="33%" valign="top" style="border: none; padding: 6px;">
      <h4>🧩 Composable DXP (6)</h4>
      <p style="font-size: 0.9em; line-height: 1.4;">Headless DXP architecture, preview &amp; on-demand revalidation, Sitecore XM Cloud Content SDK, Optimizely CMS SaaS/Graph, Contentful, Sanity, and AEM EDS.</p>
    </td>
    <td width="33%" valign="top" style="border: none; padding: 6px;">
      <h4>🛒 Composable Commerce (5)</h4>
      <p style="font-size: 0.9em; line-height: 1.4;">Cart &amp; checkout state machines, Shopify Hydrogen &amp; Functions, commercetools Checkout SDK, Adobe Commerce Drop-ins/Mesh, OrderCloud &amp; Configured Commerce.</p>
    </td>
    <td width="33%" valign="top" style="border: none; padding: 6px;">
      <h4>📊 Analytics &amp; sGTM (4)</h4>
      <p style="font-size: 0.9em; line-height: 1.4;">Typed event schemas, GA4 Data Layer &amp; Measurement Protocol v2, server-side Google Tag Manager, RudderStack, Snowplow Iglu, and OpenTelemetry correlation.</p>
    </td>
  </tr>
  <tr style="border: none;">
    <td width="33%" valign="top" style="border: none; padding: 6px;">
      <h4>🪪 CDP &amp; Identity (5)</h4>
      <p style="font-size: 0.9em; line-height: 1.4;">Identity resolution, Segment Protocols/Unify/Edge, Sitecore Cloud SDK/CDP, Adobe AEP <code>alloy.js</code> &amp; XDM, and Optimizely Data Platform (ODP).</p>
    </td>
    <td width="33%" valign="top" style="border: none; padding: 6px;">
      <h4>🧪 Personalization &amp; Flags (5)</h4>
      <p style="font-size: 0.9em; line-height: 1.4;">Zero-flicker edge experimentation, Vercel Flags SDK, Optimizely Feature Experimentation v6+, Sitecore Personalize, and LaunchDarkly.</p>
    </td>
    <td width="33%" valign="top" style="border: none; padding: 6px;">
      <h4>🔒 Privacy &amp; Consent (5)</h4>
      <p style="font-size: 0.9em; line-height: 1.4;">Default-deny gating, Google Consent Mode v2, GA4/Ads &amp; sGTM 2027 IP governance, OneTrust/Cookiebot/Usercentrics CMPs, IAB TCF v2.2 &amp; GPP, and <code>Sec-GPC</code>/CCPA/GDPR enforcement.</p>
    </td>
  </tr>
  <tr style="border: none;">
    <td width="33%" valign="top" style="border: none; padding: 6px;">
      <h4>🔌 CRM &amp; Webhooks (4)</h4>
      <p style="font-size: 0.9em; line-height: 1.4;">HMAC verification, transactional outbox &amp; idempotency, HubSpot v3/date-versioned APIs &amp; Forms, Marketo Engage REST, and SFMC APIs.</p>
    </td>
    <td width="33%" valign="top" style="border: none; padding: 6px;">
      <h4>🔍 Technical SEO &amp; Feeds (5)</h4>
      <p style="font-size: 0.9em; line-height: 1.4;">Crawl budget &amp; SSR metadata, Schema.org JSON-LD, sharded sitemaps, edge <code>robots.txt</code>, <code>llms.txt</code> agentic discovery, <code>hreflang</code>, and Google Merchant API v1.</p>
    </td>
    <td width="33%" valign="top" style="border: none; padding: 6px;"></td>
  </tr>
</table>

_Explore an example guide:_ [GA4 → Ads & sGTM 2027 IP Consent Governance (Featured)](guides/privacy/google-analytics-ads-ip-consent-governance.md) · [Sitecore XM Cloud Content SDK](guides/dxp/sitecore-xm-cloud-content-sdk.md) · [Google Consent Mode v2](guides/privacy/google-consent-mode-v2.md) · [commercetools Composable Checkout](guides/commerce/commercetools-composable-checkout.md)

<details>
<summary><strong>Browse all 56 guides across 11 categories</strong></summary>

### `agency-presales` (4)
- **[agency-presales](guides/agency-presales/agency-presales.md)** — Agency Pre-Sales, Discovery & Solution Architecture
- **[rfp-response-and-technical-proposals](guides/agency-presales/rfp-response-and-technical-proposals.md)** — RFP/RFI Response & Technical Proposals
- **[technical-discovery-and-platform-audits](guides/agency-presales/technical-discovery-and-platform-audits.md)** — Technical Discovery & Platform Audits
- **[sow-estimation-and-architecture-reviews](guides/agency-presales/sow-estimation-and-architecture-reviews.md)** — SOW Estimation & Solution Architecture Reviews

### `agency-delivery` (9)
- **[agency-delivery](guides/agency-delivery/agency-delivery.md)** — Enterprise Agency Delivery Governance
- **[composable-architecture-boundaries](guides/agency-delivery/composable-architecture-boundaries.md)** — Composable Architecture Boundaries
- **[multi-brand-multi-locale-governance](guides/agency-delivery/multi-brand-multi-locale-governance.md)** — Multi-Brand & Multi-Locale Governance
- **[non-coding-marops-boundary](guides/agency-delivery/non-coding-marops-boundary.md)** — Engineering vs. Non-Coding MarOps Boundary
- **[delivery-operations-and-engagement-governance](guides/agency-delivery/delivery-operations-and-engagement-governance.md)** — Delivery Operations & Engagement Governance
- **[qa-release-management-and-cutover](guides/agency-delivery/qa-release-management-and-cutover.md)** — QA, Release Management & Production Cutover
- **[client-onboarding-enablement-and-managed-services](guides/agency-delivery/client-onboarding-enablement-and-managed-services.md)** — Client Onboarding, Enablement & Managed Services
- **[mcp-and-agentic-tool-boundaries](guides/agency-delivery/mcp-and-agentic-tool-boundaries.md)** — MCP & Agentic Tool Boundaries
- **[agent-evals-and-multi-agent-guardrails](guides/agency-delivery/agent-evals-and-multi-agent-guardrails.md)** — Agent Evals & Multi-Agent Guardrails

### `agency-practice` (4)
- **[agency-practice](guides/agency-practice/agency-practice.md)** — Internal Agency Practice Operations & Partner Ecosystem
- **[staffing-utilization-and-capacity-planning](guides/agency-practice/staffing-utilization-and-capacity-planning.md)** — Staffing, Utilization & Capacity Planning
- **[reusable-accelerators-and-ip-governance](guides/agency-practice/reusable-accelerators-and-ip-governance.md)** — Reusable Accelerators & IP Governance
- **[knowledge-management-and-partner-cosell](guides/agency-practice/knowledge-management-and-partner-cosell.md)** — Knowledge Management & Partner Co-Sell Programs

### `dxp` (6)
- **[dxp](guides/dxp/dxp.md)** — Composable Digital Experience Platforms (DXP)
- **[dxp-preview-and-revalidation](guides/dxp/dxp-preview-and-revalidation.md)** — DXP Preview Sessions & On-Demand Cache Revalidation
- **[sitecore-xm-cloud-content-sdk](guides/dxp/sitecore-xm-cloud-content-sdk.md)** — Sitecore XM Cloud with Content SDK (`@sitecore-content-sdk/nextjs`)
- **[optimizely-cms-saas-graph](guides/dxp/optimizely-cms-saas-graph.md)** — Optimizely CMS (SaaS) & Optimizely Graph
- **[contentful-sanity-headless-patterns](guides/dxp/contentful-sanity-headless-patterns.md)** — Contentful & Sanity Headless DXP Patterns
- **[aem-edge-delivery-services](guides/dxp/aem-edge-delivery-services.md)** — AEM Edge Delivery Services (EDS)

### `commerce` (5)
- **[commerce](guides/commerce/commerce.md)** — Composable & Enterprise Headless Commerce
- **[shopify-hydrogen-storefront-functions](guides/commerce/shopify-hydrogen-storefront-functions.md)** — Shopify Hydrogen (React Router), Storefront Cart API & Shopify Functions
- **[commercetools-composable-checkout](guides/commerce/commercetools-composable-checkout.md)** — commercetools Composable Commerce & Checkout SDK
- **[adobe-commerce-dropins-mesh](guides/commerce/adobe-commerce-dropins-mesh.md)** — Adobe Commerce Drop-ins, API Mesh & App Builder
- **[ordercloud-configured-commerce](guides/commerce/ordercloud-configured-commerce.md)** — Sitecore OrderCloud & Optimizely Configured Commerce

### `analytics` (4)
- **[analytics](guides/analytics/analytics.md)** — Enterprise Analytics, Event Schemas, and Telemetry Architecture
- **[ga4-datalayer-measurement-protocol](guides/analytics/ga4-datalayer-measurement-protocol.md)** — GA4 Data Layer and Measurement Protocol v2
- **[server-side-gtm-architecture](guides/analytics/server-side-gtm-architecture.md)** — Server-Side Google Tag Manager (sGTM) Architecture
- **[rudderstack-snowplow-otel-events](guides/analytics/rudderstack-snowplow-otel-events.md)** — RudderStack, Snowplow Iglu Schemas, and OpenTelemetry Event Correlation

### `cdp` (5)
- **[cdp](guides/cdp/cdp.md)** — Customer Data Platforms (CDP) and Identity Resolution Architecture
- **[segment-protocols-unify-edge](guides/cdp/segment-protocols-unify-edge.md)** — Segment Analytics.js 2.0, Protocols, Unify, and Edge SDK
- **[sitecore-cdp-cloud-sdk](guides/cdp/sitecore-cdp-cloud-sdk.md)** — Sitecore CDP Integration with Cloud SDK and Engage SDK
- **[adobe-aep-alloy-xdm](guides/cdp/adobe-aep-alloy-xdm.md)** — Adobe Experience Platform Web SDK (`@adobe/alloy`), Edge Network, and XDM
- **[optimizely-odp-identity](guides/cdp/optimizely-odp-identity.md)** — Optimizely Data Platform (ODP) Identity and Real-Time Audiences

### `personalization` (5)
- **[personalization](guides/personalization/personalization.md)** — Personalization, Feature Flagging, and A/B Experimentation Architecture
- **[edge-zero-flicker-experimentation](guides/personalization/edge-zero-flicker-experimentation.md)** — Edge Middleware and Zero-Flicker Experimentation with Vercel Flags SDK
- **[optimizely-feature-experimentation](guides/personalization/optimizely-feature-experimentation.md)** — Optimizely Feature Experimentation SDK v6+ Architecture
- **[sitecore-personalize-decision-models](guides/personalization/sitecore-personalize-decision-models.md)** — Sitecore Personalize Decision Models and Cloud SDK Integration
- **[launchdarkly-feature-flags](guides/personalization/launchdarkly-feature-flags.md)** — LaunchDarkly Feature Flags, Multi-Contexts, and Edge Stores

### `privacy` (5)
- **[privacy](guides/privacy/privacy.md)** — Privacy Engineering & Consent Enforcement Architecture
- **[google-consent-mode-v2](guides/privacy/google-consent-mode-v2.md)** — Google Consent Mode v2 Implementation
- **[google-analytics-ads-ip-consent-governance](guides/privacy/google-analytics-ads-ip-consent-governance.md)** *(Featured)* — Google Analytics to Google Ads & sGTM 2027 IP Consent Governance
- **[cmp-tcf-gpp-implementation](guides/privacy/cmp-tcf-gpp-implementation.md)** — CMP Script Gating, IAB TCF v2.2 & IAB GPP Implementation
- **[gpc-ccpa-gdpr-technical-enforcement](guides/privacy/gpc-ccpa-gdpr-technical-enforcement.md)** — GPC, CCPA/CPRA & GDPR Technical Enforcement

### `crm-integrations` (4)
- **[crm-integrations](guides/crm-integrations/crm-integrations.md)** — Enterprise CRM & Marketing Automation Integrations
- **[hubspot-crm-forms-webhooks](guides/crm-integrations/hubspot-crm-forms-webhooks.md)** — HubSpot CRM, Forms v3 & Webhook Integrations
- **[marketo-engage-rest-integrations](guides/crm-integrations/marketo-engage-rest-integrations.md)** — Adobe Marketo Engage REST Integrations
- **[salesforce-marketing-cloud-apis](guides/crm-integrations/salesforce-marketing-cloud-apis.md)** — Salesforce Marketing Cloud Engagement APIs

### `technical-seo` (5)
- **[technical-seo](guides/technical-seo/technical-seo.md)** — Technical SEO & Core Web Vitals Engineering
- **[structured-data-json-ld](guides/technical-seo/structured-data-json-ld.md)** — Server-Rendered Schema.org JSON-LD Structured Data
- **[sitemaps-robots-hreflang-canonicals](guides/technical-seo/sitemaps-robots-hreflang-canonicals.md)** — Dynamic Sharded Sitemaps, Edge `robots.txt`, `hreflang` & Canonicals
- **[first-party-attribution-google-merchant-api](guides/technical-seo/first-party-attribution-google-merchant-api.md)** — First-Party Attribution Capture & Google Merchant API v1
- **[agentic-discovery-and-llms-txt](guides/technical-seo/agentic-discovery-and-llms-txt.md)** — Agentic Discovery, `llms.txt` & Structured Metadata

</details>

## How It Works

1. **Activate**: Your coding agent loads the `modern-dx-guidance` skill (or one of the domain-specific packs) when working on modern digital experience, commerce, Martech, or multi-team agentic delivery tasks.
2. **Local Hybrid Search**: The agent runs `modern-dx-guidance search "<query>"` (or `list -c <category>`), ranking guides locally from a gzip-compressed index using **Okapi BM25 + TF-IDF cosine similarity + Reciprocal Rank Fusion (`k=60`)**—with zero outbound search requests or API keys.
3. **Retrieve & Apply**: The agent runs `modern-dx-guidance retrieve "<guide-ids>"` to pull curated architectures, anti-patterns, and verification checklists into context—honoring any `.mdgrc` delivery profile policy banner. Output larger than 9.5 KB in a terminal spills to a temp Markdown file so nothing is truncated.

```text
  [ Agent Task ] ──► search / list ──► retrieve (.mdgrc policy) ──► [ Modern Implementation ]
        │                                       ▲
        └──► legacy-scan ./src --json ──────────┘  (verify keepWhen/dropWhen -> retrieve guideId)
```

> [!TIP]
> **Offline & Privacy First**: Once installed or cached by `npx`, the CLI works completely offline (`npx --offline` or `node .../modern-dx.mjs`). To disable any telemetry flag across invocations, set `DISABLE_TELEMETRY=1`, pass `--telemetry=false`, or set `"telemetry": false` in `.mdgrc`.

## Legacy Pattern Scanner

Audit existing client codebases for deprecated DXP, commerce, and Martech APIs across **33 deterministic rules** using `legacy-scan` (or its `analyze` alias), with `keepWhen` / `dropWhen` false-positive guards and a computed **0–100 Modernization Score** (`A+`–`F`):

```sh
# Human-readable text or Markdown audit report
npx -y modern-dx-guidance@latest legacy-scan ./src --format markdown

# GitHub Code Scanning SARIF 2.1.0 output written to disk, failing CI on findings
npx -y modern-dx-guidance@latest legacy-scan ./src --format sarif --output modern-dx-results.sarif --fail-on-findings

# Machine-readable JSON output
npx -y modern-dx-guidance@latest legacy-scan ./src --json
```

Every finding returns the file, line number, severity (`error`, `warning`, `note`), matched rule ID, target `guideId`, and explicit `keepWhen` / `dropWhen` context rules so agents and engineers filter false positives before migrating.

### Reusable GitHub Action

Run `legacy-scan` directly in pull requests or upload SARIF results to GitHub Code Scanning using [`action.yml`](action.yml):

```yaml
- uses: smithdak/modern-dx-guidance@v1
  with:
    path: "."
    format: "sarif"
    output-file: "modern-dx-results.sarif"
    fail-on-findings: "false"
```

<details>
<summary><strong>Browse all 33 deterministic legacy-scan rules</strong></summary>

| Rule ID | Severity | Detects | Recommended Guide |
| :--- | :--- | :--- | :--- |
| `sitecore-legacy-jss` | `error` | `@sitecore-jss/*`, `scjssconfig.json`, `ExperienceEditor`, `withSitecoreContext` | [`sitecore-xm-cloud-content-sdk`](guides/dxp/sitecore-xm-cloud-content-sdk.md) |
| `sitecore-legacy-xp-mvc` | `warning` | `@Html.Sitecore()`, `Sitecore.Context.Item`, `Glass.Mapper.Sc` | [`sitecore-xm-cloud-content-sdk`](guides/dxp/sitecore-xm-cloud-content-sdk.md) |
| `optimizely-cms11-legacy-api` | `warning` | `EPiServer.Core`, `IContentLoader`, `ContentAreaFor`, `@episerver/*` | [`optimizely-cms-saas-graph`](guides/dxp/optimizely-cms-saas-graph.md) |
| `aem-legacy-clientlibs-sightly` | `warning` | `cq:includeClientLib`, `data-sly-use`, `/etc.clientlibs/`, `granite.jquery` | [`aem-edge-delivery-services`](guides/dxp/aem-edge-delivery-services.md) |
| `contentful-legacy-preview-token-client` | `error` | Client-exposed Contentful preview tokens or `preview.contentful.com` | [`contentful-sanity-headless-patterns`](guides/dxp/contentful-sanity-headless-patterns.md) |
| `dxp-insecure-preview-bypass` | `error` | `res.setPreviewData(` or `draftMode().enable()` without secret/HMAC validation | [`dxp-preview-and-revalidation`](guides/dxp/dxp-preview-and-revalidation.md) |
| `dxp-unverified-revalidation-webhook` | `error` | `revalidateTag`/`revalidatePath` in route handlers missing HMAC verification | [`dxp-preview-and-revalidation`](guides/dxp/dxp-preview-and-revalidation.md) |
| `shopify-deprecated-checkout-api` | `error` | `checkoutCreate`, `checkoutLineItemsAdd` mutations | [`shopify-hydrogen-storefront-functions`](guides/commerce/shopify-hydrogen-storefront-functions.md) |
| `shopify-legacy-ajax-cart` | `warning` | `/cart/add.js`, `/cart/update.js`, `@shopify/buy-button-js` | [`shopify-hydrogen-storefront-functions`](guides/commerce/shopify-hydrogen-storefront-functions.md) |
| `commercetools-legacy-v1-sdk` | `error` | `@commercetools/sdk-client`, `@commercetools/api-request-builder` | [`commercetools-composable-checkout`](guides/commerce/commercetools-composable-checkout.md) |
| `adobe-commerce-legacy-rest-checkout` | `warning` | `/V1/guest-carts`, `/V1/carts/mine`, `Magento_Checkout/js/` | [`adobe-commerce-dropins-mesh`](guides/commerce/adobe-commerce-dropins-mesh.md) |
| `ordercloud-legacy-sdk-or-secret` | `error` | `OrderCloudSDK.Config` or client-side `Auth.Anonymous(` with `clientSecret` | [`ordercloud-configured-commerce`](guides/commerce/ordercloud-configured-commerce.md) |
| `universal-analytics-ua` | `error` | `UA-*` measurement IDs, `ga('create')`, `analytics.js` | [`ga4-datalayer-measurement-protocol`](guides/analytics/ga4-datalayer-measurement-protocol.md) |
| `datalayer-unhashed-pii` | `error` | `dataLayer.push(` / `gtag('event')` with unhashed `email`/`phone`/name keys | [`ga4-datalayer-measurement-protocol`](guides/analytics/ga4-datalayer-measurement-protocol.md) |
| `segment-legacy-v1-snippet` | `warning` | Unproxied Segment v1 `analytics.js` snippet | [`segment-protocols-unify-edge`](guides/cdp/segment-protocols-unify-edge.md) |
| `sitecore-engage-with-xmcloud-cloudsdk` | `warning` | `@sitecore/engage` used alongside `@sitecore-content-sdk/*` | [`sitecore-cdp-cloud-sdk`](guides/cdp/sitecore-cdp-cloud-sdk.md) |
| `sitecore-cdp-legacy-boxever` | `error` | `_boxeverq`, `boxever.min.js`, `api.boxever.com` | [`sitecore-cdp-cloud-sdk`](guides/cdp/sitecore-cdp-cloud-sdk.md) |
| `adobe-legacy-analytics` | `error` | `AppMeasurement`, `Visitor.getInstance`, `adobe.target`, `mboxCreate`, `at.js` | [`adobe-aep-alloy-xdm`](guides/cdp/adobe-aep-alloy-xdm.md) |
| `optimizely-odp-legacy-zaius` | `warning` | `zaius.event`, `zaius.customer`, `cloudfront.net/v2/zaius` | [`optimizely-odp-identity`](guides/cdp/optimizely-odp-identity.md) |
| `sync-ab-antiflicker-snippet` | `warning` | Render-blocking `async-hide` or `opacity: 0` timeout scripts | [`edge-zero-flicker-experimentation`](guides/personalization/edge-zero-flicker-experimentation.md) |
| `optimizely-legacy-web-sync-snippet` | `warning` | Synchronous `cdn.optimizely.com/js/` `<script>` missing `async`/`defer` | [`optimizely-feature-experimentation`](guides/personalization/optimizely-feature-experimentation.md) |
| `launchdarkly-legacy-v1-sdk` | `warning` | `launchdarkly-node-server-sdk`, `ldclient-node`, or context objects missing `kind:` | [`launchdarkly-feature-flags`](guides/personalization/launchdarkly-feature-flags.md) |
| `gtag-missing-consent-v2` | `error` | `gtag('consent'|'config')` missing `ad_user_data` / `ad_personalization` | [`google-consent-mode-v2`](guides/privacy/google-consent-mode-v2.md) |
| `unconsented-third-party-pixel` | `error` | Eager `fbq('init'`, `fbevents.js`, `snaptr('init'`, `ttq.load(` without CMP gating | [`cmp-tcf-gpp-implementation`](guides/privacy/cmp-tcf-gpp-implementation.md) |
| `legacy-dnt-without-sec-gpc` | `warning` | `navigator.doNotTrack` / `dnt` header checks missing `Sec-GPC` / `globalPrivacyControl` | [`gpc-ccpa-gdpr-technical-enforcement`](guides/privacy/gpc-ccpa-gdpr-technical-enforcement.md) |
| `ga4-legacy-ip-or-signals-backstop` | `error` | Legacy `anonymize_ip` / Google Signals backstops without Consent Mode v2, or unmasked MP `ip_override` | [`google-analytics-ads-ip-consent-governance`](guides/privacy/google-analytics-ads-ip-consent-governance.md) |
| `sgtm-unredacted-ads-ip-forwarding` | `error` | sGTM edge proxies forwarding raw IP headers or Google Ads / Floodlight tags missing `ip_override` redaction | [`google-analytics-ads-ip-consent-governance`](guides/privacy/google-analytics-ads-ip-consent-governance.md) |
| `ga4-ads-missing-redaction-or-tcf` | `warning` | `ads_data_redaction: false`, default-denied `gtag` missing redaction, or Firebase missing `setConsent` | [`google-analytics-ads-ip-consent-governance`](guides/privacy/google-analytics-ads-ip-consent-governance.md) |
| `hubspot-legacy-hapikey` | `error` | `hapikey=` query auth or HubSpot Contacts v1 endpoints | [`hubspot-crm-forms-webhooks`](guides/crm-integrations/hubspot-crm-forms-webhooks.md) |
| `marketo-legacy-soap-or-unbounded` | `warning` | `MktowsClient` SOAP calls or unbounded `Promise.all` Marketo REST loops | [`marketo-engage-rest-integrations`](guides/crm-integrations/marketo-engage-rest-integrations.md) |
| `sfmc-legacy-v1-auth-or-soap` | `error` | `auth.exacttargetapis.com/v1/requestToken` or `Service.asmx` SOAP endpoints | [`salesforce-marketing-cloud-apis`](guides/crm-integrations/salesforce-marketing-cloud-apis.md) |
| `google-content-api-shopping` | `error` | Deprecated Google Content API for Shopping (`shoppingcontent`) | [`first-party-attribution-google-merchant-api`](guides/technical-seo/first-party-attribution-google-merchant-api.md) |
| `client-only-json-ld-injection` | `note` | Client-side `document.createElement('script')` injection for `application/ld+json` | [`structured-data-json-ld`](guides/technical-seo/structured-data-json-ld.md) |

</details>

## Stack Detector (`doctor`)

Inspect any local repository offline to detect DXP, commerce, analytics/CDP, personalization, privacy, and CRM packages/configs, compute its Modernization Score, recommend an `.mdgrc` delivery profile (`standard`, `composable`, or `enterprise`), and output prioritized guides:

```sh
npx -y modern-dx-guidance@latest doctor .
npx -y modern-dx-guidance@latest doctor ./apps/storefront --json
```

## Reproducible Eval Suite & `docs/` Explorer

- **Reproducible Evaluation Harness ([`evals/`](evals/README.md))**: Deterministic 13-task benchmark comparing legacy `baseline/` fixtures (`0%` pass rate) against compliant `golden/` implementations (`100%` pass rate) using [`evals/tasks.json`](evals/tasks.json) and `npm run eval:calibrate -- --check`.
- **Static Docs Explorer ([`docs/`](docs/index.html))**: Zero-dependency vanilla HTML5/CSS3/JS explorer backed by `docs/data.json` (generated via `npm run build:docs`) and [`docs/llms.txt`](docs/llms.txt) for searching all 56 guides, inspecting all 33 legacy rules, and reviewing eval calibration results.

## Available Skill Packs

Install the unified default (`modern-dx-guidance` + `modern-web-guidance`), opt out with `--dx-only`, or include the four standalone DX domain skill packs:

| Skill Pack | Purpose | Source |
| :--- | :--- | :--- |
| `modern-dx-guidance` | Primary monoskill with offline hybrid search, `.mdgrc`-aware guide retrieval, catalog browser, and `legacy-scan` across all 56 DX guides | [`SKILL.md`](guides/modern-dx-guidance/SKILL.md) |
| `modern-web-guidance` | Vendored Google Chrome/Edge/Firefox/MDN skill with offline semantic + BM25 search and `legacy-scan` across 214 modern web platform guides | [`SKILL.md`](vendor/modern-web-guidance/skill/SKILL.md) |
| `dxp-platform-architecture` | Multi-team governance, composable BFF/preview/revalidation, Sitecore XM Cloud Content SDK, Optimizely CMS SaaS/Graph, Contentful, Sanity, and AEM EDS | [`SKILL.md`](skills-src/dxp-platform-architecture/SKILL.md) |
| `composable-commerce-checkout` | Shopify Hydrogen & Functions, commercetools Composable Commerce & Checkout SDK, Adobe Commerce Drop-ins/API Mesh/App Builder, OrderCloud & Configured Commerce | [`SKILL.md`](skills-src/composable-commerce-checkout/SKILL.md) |
| `martech-privacy-telemetry` | Consent Mode v2, TCF/GPP/`Sec-GPC`, GA4 MP v2, sGTM, RudderStack/Snowplow/OTel, Segment/Sitecore CDP/AEP/ODP, Edge flags, HubSpot/Marketo/SFMC, JSON-LD & Merchant API v1 | [`SKILL.md`](skills-src/martech-privacy-telemetry/SKILL.md) |
| `agency-consulting-operations` | Internal & client-facing consulting lifecycle roles across pre-sales/RFPs/discovery/SOWs/ARB, delivery ops/QA/release/managed services, and practice ops/accelerators/partner co-sell | [`SKILL.md`](skills-src/agency-consulting-operations/SKILL.md) |

```sh
# Install all 6 skills (DX + Web) across all supported agent directories
npx -y modern-dx-guidance@latest install --all --agent all

# Install DX skills only (exclude vendored modern-web-guidance)
npx -y modern-dx-guidance@latest install --dx-only
npx -y modern-dx-guidance@latest install --all --dx-only --agent all

# Interactively choose which skill packs to install
npx -y modern-dx-guidance@latest install --choose

# Install globally for Claude Code and Cursor
npx -y modern-dx-guidance@latest install --all --agent claude,cursor --global

# Update or remove installed skills (supports --dx-only too)
npx -y modern-dx-guidance@latest update
npx -y modern-dx-guidance@latest uninstall --all
```

## Project Configuration (`.mdgrc`)

Commit an optional `.mdgrc` JSON file at your repository root (resolved upward from `cwd` to `.git` root, with `~/.mdgrc` as a user-level fallback) to enforce team-wide architecture guardrails:

| CLI Command | `.mdgrc` Key | Effect |
| :--- | :--- | :--- |
| `npx -y modern-dx-guidance@latest set-delivery-profile enterprise` | `"deliveryProfile": "enterprise" \| "composable" \| "standard"` | Prepends a binding delivery-policy banner to retrieved guides. |
| `npx -y modern-dx-guidance@latest set-allow-preview-features true` | `"allowPreviewFeatures": true` | Unlocks guides gated behind `previewFeature: true`. |
| Pass `--telemetry=false` (or edit `.mdgrc`) | `"telemetry": false` | Persists telemetry opt-out (`DISABLE_TELEMETRY=1`). |

## Alternative Installation Methods

Modern DX Guidance ships **12 packaging manifests and policies across 10 agent ecosystems** under the `modern-dx` marketplace namespace:

<details>
<summary><strong>Claude Code</strong></summary>

```sh
/plugin marketplace add smithdak/modern-dx-guidance
/plugin install modern-dx-guidance@modern-dx
```

Or install skills directly with the CLI:

```sh
npx -y modern-dx-guidance@latest install --all --agent claude
```

</details>

<details>
<summary><strong>Cursor</strong></summary>

Configured via [`.cursor-plugin/plugin.json`](.cursor-plugin/plugin.json), or install skills directly:

```sh
npx -y modern-dx-guidance@latest install --all --agent cursor
```

</details>

<details>
<summary><strong>OpenAI Codex</strong></summary>

```sh
codex plugin marketplace add smithdak/modern-dx-guidance
codex plugin add modern-dx-guidance@modern-dx
```

Or install skills directly:

```sh
npx -y modern-dx-guidance@latest install --all --agent codex
```

</details>

<details>
<summary><strong>GitHub Copilot CLI</strong></summary>

```sh
/plugin marketplace add smithdak/modern-dx-guidance
/plugin install modern-dx-guidance@modern-dx
```

Or install skills directly:

```sh
npx -y modern-dx-guidance@latest install --all --agent copilot
```

</details>

<details>
<summary><strong>Google Antigravity</strong></summary>

```sh
agy plugin install https://github.com/smithdak/modern-dx-guidance
```

Or install into `.agents/skills/`:

```sh
npx -y modern-dx-guidance@latest install --all --agent antigravity
```

</details>

<details>
<summary><strong>Gemini CLI</strong></summary>

Includes [`gemini-extension.json`](gemini-extension.json) and the plan-mode confirmation policy [`policies/modern-dx-guidance.toml`](policies/modern-dx-guidance.toml), or install skills directly:

```sh
npx -y modern-dx-guidance@latest install --all --agent gemini
```

</details>

<details>
<summary><strong>Vercel Skills CLI (<code>npx skills</code>)</strong></summary>

```sh
npx skills add smithdak/modern-dx-guidance
```

Or delegate through the built-in installer:

```sh
npx -y modern-dx-guidance@latest install --all --via-skills-cli
```

</details>

<details>
<summary><strong>Grok Build CLI, Kimi Code, Pi &amp; VS Code</strong></summary>

- **Grok Build CLI** ([`.grok-plugin/marketplace.json`](.grok-plugin/marketplace.json)):
  ```sh
  grok plugin install https://github.com/smithdak/modern-dx-guidance --trust
  ```
- **Kimi Code** ([`kimi.plugin.json`](kimi.plugin.json)):
  ```sh
  /plugins install https://github.com/smithdak/modern-dx-guidance
  ```
- **Pi** ([`package.json`](package.json)):
  ```sh
  pi install git:github.com/smithdak/modern-dx-guidance
  ```
- **VS Code / Agent Plugins**: Exposes `contributes.chatSkills` in [`package.json`](package.json) and [`plugin.json`](plugin.json).

</details>

## Development & Contributing

| Directory | Role |
| :--- | :--- |
| [`guides/`](guides) | Authoritative Markdown guides (`11` categories, `56` guides) and primary [`SKILL.md`](guides/modern-dx-guidance/SKILL.md) |
| [`skills-src/`](skills-src) | Source definitions and reference docs for the 4 standalone DX skill packs |
| [`vendor/modern-web-guidance/`](vendor/modern-web-guidance) | Vendored Google `modern-web-guidance` bundle (synced via `npm run sync:web`, tracked in [`UPSTREAM.json`](vendor/modern-web-guidance/UPSTREAM.json)) |
| [`src/`](src) | Zero-dependency TypeScript source (Node `>= 22` type stripping, `erasableSyntaxOnly: true`) |
| [`skills/`](skills) | Generated distributable output created by `npm run build` (**do not hand-edit**) |
| [`evals/`](evals/README.md) | Reproducible 13-task benchmark harness, baseline/golden fixtures, and calibration runner |
| [`docs/`](docs/index.html) | Static zero-dependency GitHub Pages explorer (`npm run build:docs`) |
| [`tests/`](tests) | End-to-end and unit test suite (`node:test`) covering CLI, installs, sync, manifests, links, and scanner |

```sh
npm run sync:web               # Fetch & verify upstream modern-web-guidance into vendor/ and rebuild
npm run sync:web -- --check    # Check if vendored modern-web-guidance matches latest npm release
npm run build                  # Compile src/ -> skills/modern-dx-guidance/*.mjs + copy vendored web skill
npm run build:docs             # Generate docs/data.json from built guides, rules, upstream meta & evals
npm run validate               # Validate DX guides, vendored web skill, manifests, neutrality & metadata
npm test                       # Run the node:test suite across CLI, E2E installs, sync, manifests, and scanner
npm run eval:calibrate -- --check # Verify 0% baseline / 100% golden calibration without modifying files
npm run preflight              # Run build + validate + test
```

See [`CONTRIBUTING.md`](CONTRIBUTING.md), [`AGENTS.md`](AGENTS.md), [`SECURITY.md`](SECURITY.md), [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md), [`CHANGELOG.md`](CHANGELOG.md), and [`ROADMAP.md`](ROADMAP.md) before opening a pull request.

## License & Attribution

- First-party code and DX guidance in this repository are licensed under the [Apache License 2.0](LICENSE).
- Vendored **Modern Web Guidance** ([`GoogleChrome/modern-web-guidance`](https://github.com/GoogleChrome/modern-web-guidance)) is distributed under **Apache-2.0** (code) and **CC-BY 4.0** (web guides). See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for full attribution and license details.
