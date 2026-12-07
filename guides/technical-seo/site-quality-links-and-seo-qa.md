---
name: site-quality-links-and-seo-qa
description: Enforce pre-release site quality and technical SEO QA across metadata, canonicals, environment noindex guards, link integrity, placeholder copy, image CLS attributes, and unique DOM IDs.
category: technical-seo
guide-type: discipline
platforms:
  - nextjs
  - html
  - vercel
  - cloudflare
standards:
  - html-living-standard
  - core-web-vitals
  - google-search-central
previewFeature: false
last-verified: "2026-12"
---

# Site Quality, Link Integrity & Technical SEO QA

Automated site-quality governance catches the high-frequency publishing and template regressions that quietly erode organic visibility, layout stability, and user trust: missing metadata, stray `noindex` directives pushed to production, dead placeholder anchors, unremoved Lorem Ipsum or `TODO:` copy, unsized images causing Cumulative Layout Shift (CLS), and duplicate DOM `id` attributes. Building deterministic static and pre-release checks into every DXP workflow prevents these defects before cutover.

## When to Use

- Auditing full HTML documents, layout shells, and component templates ahead of a DXP launch or content migration.
- Automating pre-merge Siteimprove-style technical SEO, link integrity, content QA, and media-stability checks in CI.
- Guarding multi-environment deployments (`preview`, `staging`, `production`) against accidental search-engine de-indexing.
- Eliminating layout-shift regressions and broken fragment/ID references in server-rendered and hydrated templates.

## Recommended Architecture & Implementation

### 1. Enforce Core Document Metadata & Single-`<h1>` Hierarchy

Every full indexable HTML document (`<html>` + `<head>`) must output a unique, non-empty `<title>` (typically 30–65 characters), a unique `<meta name="description">` (typically 100–160 characters), and exactly one primary `<h1>` inside `<main>` describing the page subject. In Next.js App Router, declare these deterministically via `generateMetadata` or route-level `metadata` exports, and keep layout shells free of duplicate branding `<h1>` tags in the site header.

```html
<!-- Avoid: missing description and multiple competing <h1> elements -->
<html lang="en">
  <head>
    <title>Home</title>
  </head>
  <body>
    <header><h1>Example Brand</h1></header>
    <main><h1>Spring Catalog</h1></main>
  </body>
</html>

<!-- Prefer: complete metadata and a single semantic <h1> inside <main> -->
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Spring Catalog | Example Brand</title>
    <meta
      name="description"
      content="Browse the Example Brand spring collection with technical specs, availability, and regional delivery options."
    />
    <link rel="canonical" href="https://www.example.com/catalog/spring" />
  </head>
  <body>
    <header><a href="/" class="brand-wordmark">Example Brand</a></header>
    <main><h1>Spring Catalog</h1></main>
  </body>
</html>
```

### 2. Guard Canonicals & Environment-Scoped `noindex` Directives

Emit a normalized, self-referencing `<link rel="canonical" href="https://...">` in `<head>` for every indexable page as covered in {{ GUIDE_REF('sitemaps-robots-hreflang-canonicals') }}. Never hardcode `<meta name="robots" content="noindex">` or `X-Robots-Tag: noindex` unconditionally in shared layouts or edge middleware—gate `noindex` strictly on verified non-production flags so staging safeguards cannot de-index production after a merge.

```typescript
// Avoid: unguarded noindex in a shared layout or middleware
export function getRobotsDirective(): string {
  return "noindex, nofollow";
}

// Prefer: fail-safe environment check for preview/staging only
export function getRobotsMetaContent(): string {
  const isProd =
    process.env.VERCEL_ENV === "production" ||
    process.env.APP_ENV === "production";
  return isProd ? "index, follow" : "noindex, nofollow";
}
```

### 3. Eliminate Dead Links, Empty Anchors & `localhost` Leaks

Audit templates and CMS-rendered components for placeholder anchors (`href="#"`, `href=""`, `href="javascript:void(0)"`), icon-only `<a>` tags missing accessible text or `aria-label`, and hardcoded `http://localhost:` or `127.0.0.1` URLs. Use native `<button type="button">` for in-page actions that do not navigate, valid `#section-id` targets for same-page jumps, and environment-configured base URLs for absolute links.

```html
<!-- Avoid: dead placeholder link, empty anchor, and leaked local URL -->
<a href="#">Open Filter Drawer</a>
<a href="/search"></a>
<a href="http://localhost:3000/pricing">View Pricing</a>

<!-- Prefer: semantic button for actions, accessible label, and relative/env URL -->
<button type="button" aria-controls="filter-drawer" aria-expanded="false">
  Open Filter Drawer
</button>
<a href="/search" aria-label="Search site">
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20"></svg>
</a>
<a href="/pricing">View Pricing</a>
```

### 4. Block Placeholder Copy & Visible `TODO:` Strings Before Release

CMS migrations and rapid frontend sprints frequently leave behind `Lorem ipsum`, `"coming soon placeholder"`, `"insert copy here"`, or visible `TODO:`/`FIXME:`/`TBD:` strings inside JSX/HTML text nodes. Keep developer reminders in code comments (`// TODO: ...`) rather than rendered markup, and block placeholder copy in automated CI scans.

```tsx
// Avoid: placeholder copy or TODO rendered into user-facing DOM
export function PromoBanner() {
  return <p>TODO: Insert hero copy here — Lorem ipsum dolor sit amet.</p>;
}

// Prefer: validated CMS content with explicit fallback handling
export function PromoBanner({ headline }: { headline: string }) {
  return <p>{headline}</p>;
}
```

### 5. Prevent Image CLS, Empty `src` & Unmuted Autoplay Media

Every `<img>` must have a valid non-empty `src` (never `""` or `"#"`) and explicit intrinsic `width` and `height` attributes (or CSS `aspect-ratio` / Next.js `<Image fill>`) so browsers reserve layout space before pixels decode, keeping CLS `<= 0.1`. Any ambient `<video autoplay>` must include `muted` and `playsInline` (and avoid intrusive sound).

```html
<!-- Avoid: empty src, missing dimensions (CLS), and unmuted autoplay -->
<img src="" alt="Product preview" />
<img src="/images/hero.webp" alt="Product hero" />
<video src="/media/ambient.mp4" autoplay loop></video>

<!-- Prefer: non-empty src, explicit width/height, and muted playsinline video -->
<img
  src="/images/hero.webp"
  alt="Product hero"
  width="1200"
  height="630"
  decoding="async"
/>
<video src="/media/ambient.mp4" autoplay muted loop playsinline aria-hidden="true"></video>
```

### 6. Guarantee Unique Static DOM `id` Attributes

Duplicate `id="..."` values inside a document break label associations, skip links, ARIA `aria-labelledby`/`aria-describedby` references, and fragment navigation. When rendering reusable components multiple times on a page, generate scoped IDs with `useId()` (React) or deterministic item keys instead of static string literals.

```tsx
// Avoid: hardcoded id repeated across multiple card instances
export function ProductCard({ title }: { title: string }) {
  return (
    <article aria-labelledby="card-title">
      <h2 id="card-title">{title}</h2>
    </article>
  );
}

// Prefer: component-scoped unique ID via useId()
import { useId } from "react";

export function ProductCard({ title }: { title: string }) {
  const titleId = useId();
  return (
    <article aria-labelledby={titleId}>
      <h2 id={titleId}>{title}</h2>
    </article>
  );
}
```

## Anti-Patterns & Deprecated Approaches

- **Using `<a href="#">` or `<a href="javascript:void(0)">` as JavaScript Click Triggers:** Scrolls to the top of the page, pollutes browser history, breaks keyboard expectations, and fails link-quality audits; use `<button type="button">` instead.
- **Embedding Multiple `<h1>` Elements for Styling Convenience:** Dilutes document outline and confuses screen reader navigation; style heading hierarchy visually with CSS classes while keeping one `<h1>` per page.
- **Shipping `<img>` Tags Without `width` and `height`:** Causes visible layout jumps during hydration and image decoding, failing Core Web Vitals CLS thresholds.
- **Relying on Manual Visual Spot-Checks for Broken Links or `noindex` Leaks:** Human QA easily misses a `noindex` meta tag inside a shared layout or a stray `localhost` href inside a footer partial; enforce automated checks in CI.

## Enterprise & Multi-Team Delivery Considerations

- **Unified Pre-Release Quality Gate:** Pair Siteimprove-style static/DOM QA (`modern-dx-guidance legacy-scan --suite siteimprove`) with WCAG verification ({{ GUIDE_REF('wcag-accessibility-engineering') }}), frontend security checks ({{ GUIDE_REF('frontend-security-and-csp') }}), and release-candidate gates in {{ GUIDE_REF('qa-release-management-and-cutover') }}.
- **CMS Authoring Guardrails:** Configure CMS schema validations (required alt text, non-empty SEO meta description, no placeholder copy) alongside frontend fallback guards so editors cannot publish incomplete pages.
- **Multi-Locale & Multi-Brand Parity:** Verify canonicals, `hreflang` alternates, and `robots.txt` rules per brand domain rather than assuming single-domain defaults.

## Verification Checklist

- [ ] Every indexable HTML document has a unique `<title>`, non-empty `<meta name="description">`, single `<h1>`, and normalized self-referencing `<link rel="canonical">`.
- [ ] `noindex` / `X-Robots-Tag: noindex` directives are strictly gated to non-production environments.
- [ ] Zero `href="#"`, `href=""`, `javascript:void(0)`, empty `<a>` elements, or hardcoded `localhost`/`127.0.0.1` links exist in templates.
- [ ] Zero `Lorem ipsum`, placeholder copy, or visible `TODO:`/`FIXME:`/`TBD:` strings appear in rendered markup.
- [ ] All `<img>` tags specify non-empty `src` plus `width`/`height` (or managed `aspect-ratio`/`fill`), and ambient `<video autoplay>` elements include `muted`.
- [ ] Static and dynamic DOM `id` values are unique within every rendered page.
