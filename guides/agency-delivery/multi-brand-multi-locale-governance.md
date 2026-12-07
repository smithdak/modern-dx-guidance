---
name: multi-brand-multi-locale-governance
description: Implement multi-tenant hostname and locale routing, design-system token isolation, and tenant-scoped configuration for global brand portfolios.
category: agency-delivery
guide-type: pattern
platforms:
  - nextjs
  - vercel
  - sitecore-xm-cloud
  - contentful
standards:
  - bcp-47
  - wcag-2-2
  - w3c-design-tokens
previewFeature: false
last-verified: "2026-12"
---

# Multi-Brand & Multi-Locale Governance

Enterprise holding companies and global manufacturers routinely operate 5 to 50+ regional storefronts and brand sites on a shared DXP and commerce codebase. Without strict multi-tenant resolution, design-token scoping, and tenant-isolated credentials, teams quickly devolve into copy-pasted repositories, broken `hreflang` alternates, cross-brand data leaks, and untestable conditional branches (`if (brand === 'acme')`). This guide defines a scalable multi-brand and multi-locale governance architecture.

## When to Use

- Launching a shared multi-brand or multi-region platform on a unified Next.js / React Router codebase.
- Resolving custom brand hostnames (`brand-a.com`, `brand-b.de`) and locale path prefixes (`/en-us`, `/de-de`) at the edge before SSR/ISR cache lookup.
- Enforcing brand theming via W3C CSS design tokens rather than duplicating component libraries.
- Isolating CMS sites, commerce stores/channels, consent templates, and analytics measurement IDs per tenant.

## Recommended Architecture & Implementation

### 1. Deterministic Tenant Registry & Edge Hostname Resolution

Store a strongly typed, immutable tenant registry keyed by normalized hostname. Resolve `{ tenantId, siteName, defaultLocale, supportedLocales, commerceChannel, consentProfileId }` in Edge Middleware and rewrite to an internal route segment (`/[tenant]/[locale]/...`) so CDN and Next.js/framework cache keys stay cleanly partitioned per tenant and locale.

```typescript
// src/tenancy/tenant-registry.ts
export interface TenantConfig {
  tenantId: string;
  brandKey: "northstar" | "apex";
  primaryHost: string;
  defaultLocale: string; // BCP 47 lowercase e.g. "en-us"
  supportedLocales: readonly string[];
  dxpSiteName: string;
  commerceChannelKey: string;
  currency: string;
  ga4MeasurementEnvKey: string;
  cmpDomainScriptId: string;
}

const TENANT_MAP: Record<string, TenantConfig> = {
  "www.northstar-industrial.com": {
    tenantId: "northstar-na",
    brandKey: "northstar",
    primaryHost: "www.northstar-industrial.com",
    defaultLocale: "en-us",
    supportedLocales: ["en-us", "en-ca", "fr-ca"],
    dxpSiteName: "northstar-na",
    commerceChannelKey: "northstar-us-channel",
    currency: "USD",
    ga4MeasurementEnvKey: "GA4_ID_NORTHSTAR_NA",
    cmpDomainScriptId: "ot-northstar-na-01",
  },
  "www.apex-tools.eu": {
    tenantId: "apex-eu",
    brandKey: "apex",
    primaryHost: "www.apex-tools.eu",
    defaultLocale: "en-gb",
    supportedLocales: ["en-gb", "de-de", "fr-fr"],
    dxpSiteName: "apex-eu",
    commerceChannelKey: "apex-eu-channel",
    currency: "EUR",
    ga4MeasurementEnvKey: "GA4_ID_APEX_EU",
    cmpDomainScriptId: "ot-apex-eu-01",
  },
};

export function resolveTenantByHost(rawHost: string | null): TenantConfig | null {
  if (!rawHost) return null;
  const normalizedHost = rawHost.split(":")[0].trim().toLowerCase();
  return TENANT_MAP[normalizedHost] ?? null;
}

export function resolveTenantLocale(tenant: TenantConfig, pathname: string): {
  locale: string;
  needsRedirect: boolean;
  strippedPath: string;
} {
  const segments = pathname.split("/").filter(Boolean);
  const candidate = segments[0]?.toLowerCase();

  if (candidate && tenant.supportedLocales.includes(candidate)) {
    return {
      locale: candidate,
      needsRedirect: false,
      strippedPath: "/" + segments.slice(1).join("/"),
    };
  }

  return {
    locale: tenant.defaultLocale,
    needsRedirect: true,
    strippedPath: pathname || "/",
  };
}
```

### 2. Edge Middleware Rewrite (Cache-Key Partitioned)

Execute tenant and locale resolution before static/ISR cache lookup, preserving static assets and webhook endpoints:

```typescript
// src/middleware.ts
import { NextResponse, type NextRequest } from "next/server";
import { resolveTenantByHost, resolveTenantLocale } from "./tenancy/tenant-registry";

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/") ||
    pathname === "/robots.txt" ||
    pathname.startsWith("/sitemap")
  ) {
    return NextResponse.next();
  }

  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const tenant = resolveTenantByHost(host);
  if (!tenant) {
    return new NextResponse("Unknown tenant host", { status: 404 });
  }

  const { locale, needsRedirect, strippedPath } = resolveTenantLocale(tenant, pathname);
  if (needsRedirect) {
    const redirectUrl = req.nextUrl.clone();
    redirectUrl.pathname = `/${locale}${strippedPath === "/" ? "" : strippedPath}`;
    return NextResponse.redirect(redirectUrl, 308);
  }

  const rewriteUrl = req.nextUrl.clone();
  rewriteUrl.pathname = `/_tenants/${tenant.tenantId}/${locale}${strippedPath === "/" ? "" : strippedPath}`;

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-tenant-id", tenant.tenantId);
  requestHeaders.set("x-tenant-locale", locale);

  return NextResponse.rewrite(rewriteUrl, { request: { headers: requestHeaders } });
}
```

### 3. Semantic Design-System Tokens via `[data-brand]`

Never branch component JSX on `brandKey`. Express brand identity through semantic CSS custom properties bound to `[data-brand="northstar"]` / `[data-brand="apex"]` at the root `<html>` element, ensuring WCAG 2.2 AA contrast ratios are verified per brand token file in CI.

```css
/* packages/design-tokens/src/brands.css */
:root[data-brand="northstar"] {
  --color-brand-primary: #0b4f6c;
  --color-brand-primary-contrast: #ffffff;
  --color-surface-canvas: #f8fafc;
  --font-display: "Plus Jakarta Sans", system-ui, sans-serif;
  --radius-control: 0.375rem;
}

:root[data-brand="apex"] {
  --color-brand-primary: #9a2a14;
  --color-brand-primary-contrast: #ffffff;
  --color-surface-canvas: #ffffff;
  --font-display: "IBM Plex Sans", system-ui, sans-serif;
  --radius-control: 0.125rem;
}
```

Combine this pattern with {{ GUIDE_REF('sitecore-xm-cloud-content-sdk') }} for multisite DXP resolution, {{ GUIDE_REF('sitemaps-robots-hreflang-canonicals') }} for cross-locale canonical/`hreflang` emission, and {{ GUIDE_REF('cmp-tcf-gpp-implementation') }} for region-appropriate consent defaults.

## Anti-Patterns & Deprecated Approaches

- **Forking repositories per brand or country:** Duplicating the codebase per regional market multiplies security patching, accessibility fixes, and SDK upgrades linearly across tenants.
- **Accept-Language auto-redirects on every root hit without cookie override or crawler bypass:** Automatically 302-redirecting bots or users away from canonical URLs based on `Accept-Language` breaks search indexing (`hreflang`) and traps users who intentionally selected another locale.
- **Shared analytics or consent IDs across distinct legal entities:** Pointing multiple brands with different privacy controllers at one CMP script ID or one unpartitioned CDP workspace violates GDPR controller boundaries.
- **Inline `if (brand === ...)` styling overrides inside shared UI components:** Hardcoding brand exceptions inside component logic destroys design-system maintainability; use semantic tokens and explicit slot composition instead.

## Enterprise & Multi-Team Delivery Considerations

- **Tenant-Scoped Secrets & Webhook Routing:** Store CMS preview secrets, commerce client secrets, and webhook HMAC keys keyed by `tenantId` (e.g., via Vault/Vercel/AWS Secrets Manager) so a single compromised credential cannot affect sibling brands.
- **Cache Purge Isolation:** Tag ISR/CDN cache entries with `tenant:<tenantId>:route:<slug>` so publishing a press release on Brand A never invalidates Brand B's edge cache (see {{ GUIDE_REF('dxp-preview-and-revalidation') }}).
- **Locale Fallback Governance:** Define explicit fallback rules in CMS queries (e.g., `fr-ca` falls back only to `en-ca` for missing legal copy, never silently mixing `USD` prices with `CAD` SKUs).
- **Accessibility & Contrast Testing per Brand:** Run automated `axe-core` contrast verification against every `[data-brand]` token set in Storybook/Playwright before release.

## Verification Checklist

- [ ] Every production and preview hostname maps unambiguously to a single `TenantConfig` entry, returning HTTP 404 (not a fallback brand) for unknown hosts.
- [ ] CDN and Next.js cache keys include both `tenantId` and `locale`, preventing cross-tenant or cross-language cache poisoning.
- [ ] `<html lang={locale} data-brand={tenant.brandKey}>` is rendered server-side on initial HTML response.
- [ ] Revalidation webhooks validate tenant-scoped secrets and purge only cache tags prefixed with the matching `tenantId`.
- [ ] All `[data-brand]` themes pass WCAG 2.2 AA contrast checks and emit valid `hreflang` + self-referencing canonicals for supported locales.
