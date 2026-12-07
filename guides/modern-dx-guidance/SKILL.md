---
name: modern-dx-guidance
description: Engineering and consulting guidance for modern digital and agentic experiences across small-to-large multi-team engagements: DXP/CMS (Sitecore XM Cloud, Optimizely, Contentful, Sanity, AEM Edge Delivery), composable commerce (Shopify Hydrogen/Functions, commercetools, Adobe Commerce, OrderCloud), analytics/sGTM, CDPs, edge flags, Consent Mode v2/TCF/GPP/GPC, CRM webhooks, technical SEO/llms.txt, MCP/agent guardrails, and delivery/SOW/ARB operations. Trigger when building, auditing, migrating, or governing DXP, commerce, Martech, agentic, or client engagements. DO NOT trigger for paid media buying, campaign calendars, email creative/copywriting, or social media management.
---

# Modern DX Guidance

Use this skill whenever implementing, refactoring, or auditing modern digital experience and agentic engineering systems—DXP/CMS platforms, headless commerce storefronts, privacy-first Martech, MCP/agentic workflows, or consulting delivery—across small-to-large multi-team engagements. Search the offline guide corpus before choosing SDKs, event schemas, consent hooks, agent guardrails, or CRM/SEO patterns—never guess legacy APIs from memory.

## Core Workflow (`search` -> `retrieve`)

1. **Discover relevant guides** with `search`:
   ```sh
   npx -y modern-dx-guidance@latest search "<query>" --skill-version SKILL_VERSION
   ```
   Keep queries concise and in English (e.g., `"sitecore content sdk"`, `"consent mode v2"`, `"commercetools checkout session"`). Output is a JSON array of `{ "id", "description" }` (max 10 items).

2. **Browse by domain category** when exploring unfamiliar areas:
   ```sh
   npx -y modern-dx-guidance@latest list --categories --skill-version SKILL_VERSION
   npx -y modern-dx-guidance@latest list -c <slug> --skill-version SKILL_VERSION
   ```
   Valid category slugs: `agency-presales`, `agency-delivery`, `agency-practice`, `dxp`, `commerce`, `analytics`, `cdp`, `personalization`, `privacy`, `crm-integrations`, `technical-seo`.

3. **Retrieve full guide(s)** before writing code:
   ```sh
   npx -y modern-dx-guidance@latest retrieve "<guide-id-1>,<guide-id-2>" --skill-version SKILL_VERSION
   ```
   If retrieved output exceeds 9.5 KB in a terminal, the CLI writes the full Markdown to a temp file and prints its path—read that file completely with your file-reading tool (never truncate with `head` or `cat`).

4. **Diagnose stack & recommended guides** with `doctor` (offline workspace inspection):
   ```sh
   npx -y modern-dx-guidance@latest doctor . --json --skill-version SKILL_VERSION
   ```
   Detects frameworks, DXP/commerce/CDP/privacy/CRM packages, workspace `.mdgrc`, recommended delivery profile, and prioritized guides.

5. **Scan for deprecated patterns** in existing repositories:
   ```sh
   npx -y modern-dx-guidance@latest legacy-scan . --format json --skill-version SKILL_VERSION
   npx -y modern-dx-guidance@latest legacy-scan . --format markdown --output audit.md --skill-version SKILL_VERSION
   npx -y modern-dx-guidance@latest legacy-scan . --format sarif --output results.sarif --skill-version SKILL_VERSION
   ```
   Supported formats: `text`, `json`, `markdown`, `sarif` (add `--fail-on-findings` in CI gates). Inspect `keepWhen` and `dropWhen` criteria on every finding before scheduling a migration, then `retrieve` the recommended `guideId` for each confirmed finding.

## Using npx / pnpx / Offline Installed CLI

- **pnpm workspaces**: Substitute `pnpx modern-dx-guidance@latest ...` (or `pnpm dlx`).
- **Windows PowerShell / cmd**: If `npx` fails shim resolution or execution policy checks, invoke `npx.cmd -y modern-dx-guidance@latest ...`.
- **Offline / cached npm**: Pass `--offline` (`npx --offline modern-dx-guidance ...`).
- **Air-gapped or pre-installed skill directories**: Execute the self-contained bundle directly with Node.js >= 22—no network or package registry required:
  ```sh
  node <installed-skill-dir>/modern-dx.mjs doctor . --json
  node <installed-skill-dir>/modern-dx.mjs search "google consent mode v2"
  node <installed-skill-dir>/modern-dx.mjs retrieve "google-consent-mode-v2"
  node <installed-skill-dir>/modern-dx.mjs legacy-scan ./src --format sarif
  ```
  (Standard install paths include `.agents/skills/modern-dx-guidance/modern-dx.mjs`, `.claude/skills/modern-dx-guidance/modern-dx.mjs`, `.cursor/skills/modern-dx-guidance/modern-dx.mjs`, `.codex/skills/modern-dx-guidance/modern-dx.mjs`, `.github/skills/modern-dx-guidance/modern-dx.mjs`, and `.gemini/skills/modern-dx-guidance/modern-dx.mjs`.)

## Project Delivery Profiles (`.mdgrc`)

If `.mdgrc` sets `deliveryProfile` (`enterprise`, `composable`, or `standard`), `retrieve` prepends a `> [!IMPORTANT]` policy banner. Treat that banner as binding for architectural decisions (e.g., BFF/edge secret isolation, consent-first dispatch, PII allowlisting).

If a guide is gated behind `previewFeature: true`, ask the human developer to run `npx modern-dx-guidance@latest set-allow-preview-features` rather than editing `.mdgrc` silently.

## Strict Scope Boundaries

Apply this skill only to **software engineering deliverables**: DXP/CMS rendering, commerce cart/checkout/order orchestration, typed analytics & sGTM, CDP identity & Edge SDKs, zero-flicker experimentation/feature flags, CMP/Consent Mode v2/TCF/GPP/GPC enforcement, resilient CRM/webhook integrations, technical SEO, and Google Merchant API v1 feeds.

**DO NOT trigger / Out of scope** for non-coding Marketing Operations (MarOps): paid media buying or ad bidding strategy, campaign calendars, email copywriting/HTML newsletter design, or social media scheduling and community management. For exact boundaries, retrieve `non-coding-marops-boundary`.

## Fast Lookup Cheatsheet

| Task | Recommended Search Query |
| :--- | :--- |
| Pre-sales, RFPs, discovery, SOWs & ARB | `"rfp discovery sow architecture review"` |
| Delivery ops, QA, cutover & managed services | `"delivery operations qa release managed services"` |
| Practice staffing, accelerators & partner co-sell | `"practice staffing accelerators partner cosell"` |
| Sitecore XM Cloud app setup | `"sitecore xm cloud content sdk"` |
| Optimizely CMS SaaS / Graph | `"optimizely cms saas graph"` |
| Shopify Hydrogen & Functions | `"shopify hydrogen storefront functions"` |
| commercetools Checkout & BFF | `"commercetools composable checkout"` |
| Adobe Commerce Drop-ins & Mesh | `"adobe commerce dropins mesh"` |
| GA4 + Measurement Protocol v2 | `"ga4 datalayer measurement protocol"` |
| Server-side GTM tagging | `"server side gtm architecture"` |
| Segment / Sitecore CDP / AEP / ODP | `"cdp identity resolution"` |
| Edge zero-flicker experimentation | `"edge zero flicker experimentation"` |
| Consent Mode v2 / TCF / GPP / GPC | `"consent mode tcf gpp gpc"` |
| **Featured:** GA4 -> Google Ads & sGTM IP (2027) | `"google analytics ads ip consent 2027 sgtm"` |
| HubSpot / Marketo / SFMC webhooks | `"crm integrations webhooks idempotency"` |
| JSON-LD / sitemaps / Merchant API v1 | `"structured data merchant api"` |
| MCP tool boundaries & approval gates | `"mcp agentic tool boundaries"` |
| Coding-agent evals & multi-agent guardrails | `"agent evals multi agent guardrails"` |
| AI crawler governance & `llms.txt` | `"agentic discovery llms txt"` |
