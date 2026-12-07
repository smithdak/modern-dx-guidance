---
name: sitemaps-robots-hreflang-canonicals
description: Build dynamic sharded XML sitemaps (<=50k URLs) with webhook lastmod, edge robots.txt rules blocking faceted params, bidirectional hreflang, and normalized self-referencing canonicals.
category: technical-seo
guide-type: pattern
platforms:
  - nextjs
  - cloudflare
  - vercel
standards:
  - sitemaps-org
  - robots-txt
  - bcp47
  - rfc-6596
previewFeature: false
last-verified: "2026-12"
---

# Dynamic Sharded Sitemaps, Edge `robots.txt`, `hreflang` & Canonicals

Large enterprise DXP and commerce platforms regularly exceed single-sitemap limits and serve dozens of country-language combinations. Implementing **sharded XML sitemaps** capped at 50,000 URLs, **edge-served `robots.txt`** blocking crawl traps, **bidirectional `hreflang`** clusters with `x-default`, and **normalized self-referencing canonicals** keeps search engine indexing accurate and predictable.

## When to Use

- Scaling beyond 50,000 indexable URLs or combining multiple content sources (CMS pages + commerce catalog SKUs/categories) into a unified sitemap index.
- Preventing crawler waste on faceted commerce query parameters, internal search routes, and checkout endpoints.
- Configuring multi-locale (`en-US`, `en-GB`, `fr-CA`, `x-default`) `hreflang` mappings and canonical URL normalization across multi-region storefronts.

## Recommended Architecture & Implementation

### 1. Dynamic Sharded XML Sitemaps (`<= 50,000` URLs / Shard)

Sitemaps.org limits each sitemap file to **50,000 URLs** and **50 MB uncompressed**. Serve a root `/sitemap.xml` `<sitemapindex>` referencing domain-sharded sub-sitemaps (`/sitemaps/cms/0.xml`, `/sitemaps/products/0.xml`, `/sitemaps/products/1.xml`), and populate `<lastmod>` strictly from persisted CMS/catalog modification timestamps updated via webhooks—never `new Date()` at request time.

```typescript
// lib/seo/sitemap-xml.ts
export interface SitemapEntry {
  loc: string;
  lastmod: string; // ISO-8601 timestamp from CMS/PIM publish webhook
}

export const SITEMAP_SHARD_SIZE = 25_000; // Safe headroom under 50,000 URL / 50MB limits

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function renderSitemapIndexXml(
  shards: Array<{ loc: string; lastmod?: string }>
): string {
  const items = shards
    .map(
      (s) =>
        `  <sitemap><loc>${escapeXml(s.loc)}</loc>${
          s.lastmod ? `<lastmod>${escapeXml(s.lastmod)}</lastmod>` : ''
        }</sitemap>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</sitemapindex>\n`;
}

export function renderUrlSetXml(entries: SitemapEntry[]): string {
  const urls = entries
    .slice(0, SITEMAP_SHARD_SIZE)
    .map(
      (entry) =>
        `  <url><loc>${escapeXml(entry.loc)}</loc><lastmod>${escapeXml(entry.lastmod)}</lastmod></url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
```

Cache sitemap responses at the CDN (`Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400`) and invalidate via webhook tags when CMS items publish or products change availability (see {{ GUIDE_REF('dxp-preview-and-revalidation') }}).

### 2. Edge `robots.txt` Blocking Faceted Query Traps

Generate `robots.txt` dynamically at the edge per hostname/environment: disallow everything on non-production previews, block faceted filter/sort parameters and transactional paths in production, and advertise the exact canonical `Sitemap:` URL for that tenant domain.

```typescript
// app/robots.txt/route.ts
import { NextRequest, NextResponse } from 'next/server';

export function GET(req: NextRequest): NextResponse {
  const host = req.headers.get('host') ?? 'www.example.com';
  const isProduction = process.env.VERCEL_ENV === 'production' || process.env.APP_ENV === 'production';

  const body = isProduction
    ? [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        'Disallow: /checkout',
        'Disallow: /cart',
        'Disallow: /account',
        'Disallow: /search',
        'Disallow: /*?*sort=',
        'Disallow: /*?*filter=',
        'Disallow: /*?*price_min=',
        'Disallow: /*?*price_max=',
        '',
        `Sitemap: https://${host}/sitemap.xml`,
      ].join('\n')
    : ['User-agent: *', 'Disallow: /'].join('\n');

  return new NextResponse(`${body}\n`, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
```

### 3. Bidirectional `hreflang` (`x-default` + Regional Locales) & Normalized Canonicals

Every localized page must output:
1. A **self-referencing canonical** normalized to lowercase HTTPS, consistent trailing-slash convention, and stripped of tracking/filter parameters.
2. **Bidirectional `hreflang` alternates**: if `en-US` points to `en-GB`, `en-GB` must point back to `en-US` (using exact canonical URLs, never redirected or `noindex` URLs), plus `x-default` pointing to the global language selector or primary fallback locale.

```typescript
// lib/seo/canonical-hreflang.ts
const TRACKING_PARAMS = new Set([
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'gclid', 'gbraid', 'wbraid', 'fbclid', 'ttclid', 'msclkid',
]);

export function normalizeCanonicalUrl(rawUrl: string, allowParams: string[] = []): string {
  const url = new URL(rawUrl);
  url.protocol = 'https:';
  url.hash = '';
  url.pathname = url.pathname.replace(/\/+$/, '') || '/';

  const allowed = new Set(allowParams);
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAMS.has(key.toLowerCase()) || !allowed.has(key)) {
      url.searchParams.delete(key);
    }
  }
  url.searchParams.sort();
  return url.toString();
}

export interface HreflangAlternate {
  hrefLang: string; // BCP-47 e.g. 'en-US', 'fr-CA', 'x-default'
  href: string;
}

export function buildHreflangAlternates(params: {
  origin: string;
  localizedPaths: Array<{ locale: string; path: string }>;
  xDefaultPath: string;
}): HreflangAlternate[] {
  const alternates = params.localizedPaths.map((item) => ({
    hrefLang: item.locale,
    href: normalizeCanonicalUrl(`${params.origin}${item.path}`),
  }));

  alternates.push({
    hrefLang: 'x-default',
    href: normalizeCanonicalUrl(`${params.origin}${params.xDefaultPath}`),
  });

  return alternates;
}
```

## Anti-Patterns & Deprecated Approaches

- **Cross-Locale Canonicalizing to One Master Language**: Setting `<link rel="canonical" href="https://example.com/en-us/...">` on the `/en-gb/` or `/fr-fr/` page tells Google to drop localized URLs from regional search results; each locale page must have a **self-referencing canonical**.
- **Generating `<lastmod>` with `new Date().toISOString()` on Every Request**: Signals false churn to search engines and undermines crawl trust; use actual persisted CMS/catalog modification timestamps.
- **Including `noindex`, Redirected (`301`/`302`), or `404` URLs Inside XML Sitemaps**: Wastes crawl budget and triggers Search Console indexing errors.
- **Using `<priority>` and `<changefreq>` to Force Crawl Cadence**: Google ignores `<priority>` and `<changefreq>`; invest engineering effort in accurate `<lastmod>` values and clean internal linking instead.

## Enterprise & Multi-Team Delivery Considerations

- **Multi-Brand Host Isolation**: Resolve `Sitemap:` URLs, canonical origins, and `hreflang` domain mappings strictly from the active tenant configuration via {{ GUIDE_REF('multi-brand-multi-locale-governance') }}.
- **Distributed Sitemap Generation**: Pre-compute or cache shard manifests in object storage/KV when catalog sizes exceed 250,000 SKUs so cold crawler bursts never overwhelm origin databases.
- **Validation in CI**: Verify every sitemap shard stays below 50,000 URLs, returns HTTP `200` with `application/xml`, and that `hreflang` clusters pass symmetry checks (A -> B implies B -> A).
- **AI Crawler & `llms.txt` Governance**: Separate model-training bots from live retrieval agents in edge `robots.txt` and publish cache-tagged `/llms.txt` manifests via {{ GUIDE_REF('agentic-discovery-and-llms-txt') }}.

## Verification Checklist

- [ ] `/sitemap.xml` returns a valid `<sitemapindex>` whose child shards each contain `<= 50,000` indexable canonical `200`-status URLs with real `<lastmod>` timestamps.
- [ ] Production `/robots.txt` blocks faceted query traps (`sort=`, `filter=`) and internal routes while referencing the tenant's `Sitemap:` URL; non-production environments disallow crawling.
- [ ] Every localized page emits a self-referencing normalized canonical URL and symmetric `hreflang` alternates including `x-default`.
- [ ] Tracking parameters (`utm_*`, `gclid`, `fbclid`) are stripped from canonical and `hreflang` URLs.
