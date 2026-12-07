# Technical SEO & Core Web Vitals Engineering

In headless DXP and composable commerce architectures, technical SEO failures commonly stem from client-rendered metadata, uncontrolled faceted navigation exploding crawl budget, canonical drift across query parameters, and third-party Martech/CMP scripts degrading Largest Contentful Paint (LCP) and Interaction to Next Paint (INP). Treating crawlability, SSR metadata, and Martech performance budgets as code-enforced architectural contracts prevents organic visibility loss at scale.

## When to Use

- Architecting metadata, canonicals, sitemaps, `robots.txt`, and structured data pipelines for Next.js App Router or headless DXP/commerce storefronts.
- Auditing why search crawlers fail to index product variants, localized pages, or CMS landing pages.
- Establishing strict JavaScript execution and Core Web Vitals budgets for analytics, CDP, personalization, and CMP scripts.

## Recommended Architecture & Implementation

### 1. SSR Metadata Completeness & Status Code Hygiene

All indexable routes must emit `<title>`, `<meta name="description">`, `<link rel="canonical">`, `hreflang` alternates, and JSON-LD in the **initial SSR HTML document**—never injected post-hydration via `useEffect`. Return true `404 Not Found` or `410 Gone` HTTP status codes for missing products or deleted CMS slugs instead of rendering a soft-404 UI with status `200`.

```typescript
// app/[locale]/products/[slug]/page.tsx (Next.js App Router Metadata Contract)
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

interface ProductSeoRecord {
  slug: string;
  title: string;
  metaDescription: string;
  canonicalUrl: string;
  alternates: Record<string, string>;
  indexable: boolean;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const product = await fetchProductSeo(locale, slug);
  if (!product) notFound();

  return {
    title: product.title,
    description: product.metaDescription,
    alternates: {
      canonical: product.canonicalUrl,
      languages: product.alternates,
    },
    robots: product.indexable
      ? { index: true, follow: true }
      : { index: false, follow: true },
  };
}

declare function fetchProductSeo(
  locale: string,
  slug: string
): Promise<ProductSeoRecord | null>;
```

### 2. Crawl Budget Protection & Parameter Normalization

Faceted commerce filters (`?color=blue&size=m&sort=price_asc`) and tracking parameters (`?utm_source=...&gclid=...`) create combinatorial URL explosions that waste crawl budget. Enforce three layers of defense:

1. **Edge Parameter Stripping for Cache & Canonicals**: Ignore known tracking parameters (`utm_*`, `gclid`, `fbclid`, `msclkid`) when generating `<link rel="canonical">` and CDN cache keys.
2. **Faceted Search Policy**: Allow indexation only for curated category + primary attribute combinations mapped to clean path segments (e.g., `/shoes/running`), while marking multi-facet query combinations `noindex, follow` and disallowing unbounded sort/filter parameters in `robots.txt`.
3. **Pagination**: Use clean self-referencing canonicals on paginated pages (`/category?page=2`) rather than canonicalizing page 2 back to page 1, so deeper product links remain discoverable.

### 3. Protecting LCP & INP from Martech Payloads

Third-party analytics, CDP, and CMP bundles are the leading cause of INP regressions on modern storefronts:

- **Zero Render-Blocking Tags**: Never load GTM, Segment, or Adobe Web SDK synchronously in `<head>`. Only minimal consent-default stubs (`gtag('consent', 'default', ...)`) belong inline; defer full tag libraries (`afterInteractive` or `lazyOnload`).
- **Offload Fan-Out to Server-Side Containers**: Replace multiple browser pixels with a single first-party endpoint via `server-side-gtm-architecture` (via `npx -y modern-dx-guidance@latest retrieve "server-side-gtm-architecture"`) or edge CDP proxy (`segment-protocols-unify-edge` (via `npx -y modern-dx-guidance@latest retrieve "segment-protocols-unify-edge"`)).
- **Zero Anti-Flicker Hiding Snippets**: Eliminate client-side `opacity: 0` anti-flicker scripts that stall LCP; use edge middleware experimentation via `edge-zero-flicker-experimentation` (via `npx -y modern-dx-guidance@latest retrieve "edge-zero-flicker-experimentation"`).
- **Reserve Space for Consent Banners (CLS)**: Render cookie banners as non-layout-shifting fixed overlays (`position: fixed`) rather than pushing down top-of-page hero containers.

### 4. Coordinated Technical SEO Guides

- Emit type-safe Schema.org JSON-LD via `structured-data-json-ld` (via `npx -y modern-dx-guidance@latest retrieve "structured-data-json-ld"`).
- Implement sharded XML sitemaps, edge `robots.txt`, `hreflang`, and canonicals via `sitemaps-robots-hreflang-canonicals` (via `npx -y modern-dx-guidance@latest retrieve "sitemaps-robots-hreflang-canonicals"`).
- Govern `/llms.txt` manifests, AI crawler `robots.txt` policies, and Markdown content negotiation via `agentic-discovery-and-llms-txt` (via `npx -y modern-dx-guidance@latest retrieve "agentic-discovery-and-llms-txt"`).
- Capture consent-gated first-party attribution and sync Google Merchant API v1 feeds via `first-party-attribution-google-merchant-api` (via `npx -y modern-dx-guidance@latest retrieve "first-party-attribution-google-merchant-api"`).

## Anti-Patterns & Deprecated Approaches

- **Client-Side Only SEO Meta & JSON-LD Injection**: Relying on `useEffect` or client JavaScript to populate `<title>`, canonicals, or JSON-LD risks delayed indexing and mismatches during partial rendering.
- **Soft 404s (`200 OK` on Missing SKUs/Pages)**: Returning HTTP `200` with a "Product Not Found" component wastes crawl budget and keeps dead URLs in search indexes.
- **Using Deprecated `rel="prev"` / `rel="next"` Pagination Directives as Primary Discovery**: Google Search no longer uses `rel="prev/next"` as an indexing signal; maintain crawlable `<a href>` pagination links with self-referencing canonicals.
- **Blocking Staging Sites Only via `robots.txt`**: Blocking crawlers in `robots.txt` prevents Google from seeing a `noindex` meta tag and can still leave staging URLs indexed if externally linked; enforce HTTP `X-Robots-Tag: noindex, nofollow` and basic auth/IP allowlists on non-production environments.

## Enterprise & Multi-Team Delivery Considerations

- **CI Performance & SEO Gates**: Run automated Lighthouse/Playwright checks in CI verifying SSR HTML contains expected `canonical`, `hreflang`, JSON-LD `<script type="application/ld+json">`, and LCP/INP thresholds under simulated Martech payloads.
- **Redirect Governance**: Enforce edge redirect maps (`301`/`308` permanent, single-hop—never redirect chains) backed by KV/Edge Config when DXP slugs or commerce URL structures migrate.
- **Multi-Brand & Multi-Locale Parity**: Validate per-tenant domain mappings so `www.brand-a.com` never emits canonicals or sitemaps pointing to `www.brand-b.com`.

## Verification Checklist

- [ ] `curl -sS https://<domain>/<route>` returns full `<title>`, `<meta name="description">`, `<link rel="canonical">`, `hreflang`, and JSON-LD in raw SSR HTML without JS execution.
- [ ] Non-existent product/CMS routes return HTTP `404` or `410`, never `200` soft-404s.
- [ ] Non-production environments return `X-Robots-Tag: noindex, nofollow` headers and restrict crawler access via authentication.
- [ ] Martech/CMP scripts load asynchronously without render-blocking `<head>` tags, anti-flicker opacity hides, or CLS shifts on hero containers.
