---
name: dxp-platform-architecture
description: Composable and headless DXP architecture skill for multi-team agency delivery covering structured content modeling, Draft Mode/preview sessions, webhook-driven ISR/cache-tag invalidation, multi-brand/multi-locale edge routing, Sitecore XM Cloud Content SDK, Optimizely CMS SaaS/Graph, Contentful Live Preview, Sanity GROQ/Visual Editing, and AEM Edge Delivery Services. Trigger when designing or implementing headless CMS/DXP code. DO NOT trigger for paid media buying, campaign operations, email creative workflows, or social media tooling.
---

# DXP Platform Architecture

Use this skill when designing, scaffolding, or refactoring composable Digital Experience Platform (DXP) applications across multi-team enterprise agency engagements.

## Core Engineering Principles

1. **Contract-first BFF & CMS isolation**: Keep CMS SDK clients, GraphQL endpoints, and preview secrets in server/BFF boundaries. Map raw CMS field shapes into typed domain view-models before passing props to UI components.
2. **Webhook-driven on-demand revalidation**: Never rely solely on short TTL polling for editorial updates. Authenticate CMS publish webhooks with HMAC signatures or constant-time shared secrets and call `revalidateTag` / CDN surrogate-key purges scoped to affected tenants, locales, and routes.
3. **Preview isolation**: Gate Draft Mode / visual editing cookies behind signed short-lived tokens or CMS editorial handshakes, and ensure `Cache-Control: private, no-store` on all preview responses so draft content never leaks into shared CDN caches.
4. **Multi-brand & multi-locale routing**: Resolve tenant hostname, site key, and BCP-47 locale in edge middleware before rendering, keeping design tokens and CMS component maps decoupled per brand.

## Reference Guides

Read the relevant reference file in full before implementing platform-specific code:

- [Headless DXP Architecture, Preview & Revalidation](references/headless-dxp-architecture.md) — Multi-team governance, composable BFF boundaries, secure Draft Mode, webhook ISR/cache-tag invalidation, and multi-brand/multi-locale edge routing.
- [Sitecore XM Cloud Content SDK](references/sitecore-xm-cloud-content-sdk.md) — `@sitecore-content-sdk/nextjs`, `sitecore.config.ts` (`defineConfig`), `SitecoreClient`, `defineMiddleware`, `.sitecore/component-map.ts`, Experience Edge GraphQL, and Pages Builder (replacing legacy JSS and Experience Editor chromes).
- [Optimizely CMS SaaS, Contentful, Sanity & AEM Edge Delivery](references/optimizely-contentful-sanity-aem.md) — `@optimizely/cms-sdk` `GraphClient` (`cg.optimizely.com/content/v2`), Contentful GraphQL + `@contentful/live-preview`, Sanity GROQ + TypeGen + `next-sanity` `<VisualEditing />` (Stega/Content Source Maps), and AEM Edge Delivery Services (`decorate` block lifecycle & LCP budgets).

## Companion Full-Corpus CLI

If `modern-dx-guidance` is installed, retrieve deeper platform or companion guides via:

```sh
npx -y modern-dx-guidance@latest search "sitecore xm cloud content sdk"
npx -y modern-dx-guidance@latest retrieve "dxp-preview-and-revalidation"
```

On Windows PowerShell use `npx.cmd`; in pnpm workspaces use `pnpx`; in air-gapped environments use `npx --offline` or run `node <installed-skill-dir>/modern-dx.mjs ...`.

## Scope Exclusions

**DO NOT trigger / Out of scope**: Non-coding Marketing Operations (paid media buying, campaign calendars, email copywriting/HTML newsletter templates, or social media scheduling).
