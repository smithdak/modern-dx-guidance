---
name: optimizely-cms-saas-graph
description: Architect headless experiences on Optimizely CMS SaaS with @optimizely/cms-sdk, GraphClient, Optimizely Graph, and Visual Builder compositions.
category: dxp
guide-type: platform
platforms:
  - optimizely-cms-saas
  - nextjs
  - vercel
standards:
  - graphql
  - visual-builder
  - app-router
previewFeature: false
last-verified: "2026-12"
---

# Optimizely CMS (SaaS) & Optimizely Graph

Optimizely CMS (SaaS) separates cloud-native content authoring and **Visual Builder** layout composition from globally distributed **Optimizely Graph** (`cg.optimizely.com/content/v2`) delivery. With **`@optimizely/cms-sdk`**, teams define content types and Visual Builder Experiences/Sections/Rows/Elements in TypeScript, push schemas to the CMS, and fetch typed compositions via `GraphClient` without writing brittle raw GraphQL fragments by hand.

## When to Use

- Building a headless Next.js or TypeScript frontend backed by Optimizely CMS (SaaS) and Optimizely Graph.
- Modeling Visual Builder **Experiences** (`_experience`), **Sections**, **Rows**, **Columns**, and **Elements** (`_component`) in code.
- Implementing live preview inside the Optimizely Visual Builder iframe using short-lived preview JWTs.
- Migrating from coupled Optimizely CMS PaaS Razor/MVC views to SaaS headless delivery.

## Recommended Architecture & Implementation

### 1. Code-First Content Type & Visual Builder Definitions

Define pages, experiences, and reusable element blocks in TypeScript using `contentType` from `@optimizely/cms-sdk`. Keep schema definitions in version control and sync them during CI/CD deployments via the Optimizely CMS CLI.

```typescript
// src/cms/content-types/hero-element.ts
import { contentType } from "@optimizely/cms-sdk";

export const HeroElementType = contentType({
  key: "HeroElement",
  baseType: "_component",
  displayName: "Hero Element",
  compositionBehaviors: ["elementEnabled", "sectionEnabled"],
  properties: {
    eyebrow: { type: "string", maxLength: 80 },
    headline: { type: "string", required: true, maxLength: 140 },
    ctaLabel: { type: "string", maxLength: 40 },
    ctaHref: { type: "url" },
    mediaReference: { type: "contentReference", allowedTypes: ["_image"] },
  },
});

export const LandingExperienceType = contentType({
  key: "LandingExperience",
  baseType: "_experience",
  displayName: "Landing Experience",
  properties: {
    seoTitle: { type: "string", maxLength: 70 },
    seoDescription: { type: "string", maxLength: 160 },
  },
});
```

### 2. `GraphClient` & Visual Builder Rendering (`OptimizelyComposition`)

Initialize `GraphClient` with `OPTIMIZELY_GRAPH_SINGLE_KEY` (never expose CMS client secrets to the browser) and render Visual Builder trees with `OptimizelyComposition` from `@optimizely/cms-sdk/react/server`. Register component mappings once via `initContentTypeRegistry` / `initComponentRegistry` at app startup.

```typescript
// src/cms/graph-client.ts
import { GraphClient } from "@optimizely/cms-sdk";

export const graphClient = new GraphClient(process.env.OPTIMIZELY_GRAPH_SINGLE_KEY!, {
  graphUrl: process.env.OPTIMIZELY_GRAPH_GATEWAY || "https://cg.optimizely.com/content/v2",
});
```

```tsx
// src/app/[locale]/[[...slug]]/page.tsx
import { notFound } from "next/navigation";
import { OptimizelyComposition } from "@optimizely/cms-sdk/react/server";
import { graphClient } from "@/cms/graph-client";

interface PageProps {
  params: Promise<{ locale: string; slug?: string[] }>;
}

export default async function ExperiencePage({ params }: PageProps) {
  const { locale, slug = [] } = await params;
  const path = "/" + [locale, ...slug].join("/");

  const [item] = await graphClient.getContentByPath(path, {
    locales: [locale],
  });

  if (!item) {
    notFound();
  }

  return (
    <main data-locale={locale}>
      <OptimizelyComposition content={item} />
    </main>
  );
}
```

### 3. Live Visual Builder Preview Route (`getPreviewContent`)

When editors open a page in Optimizely CMS Visual Builder, the CMS loads your preview route with `key`, `ver`, `loc`, and a short-lived `preview_token`. Verify the preview context, enable Next.js Draft Mode, and query `graphClient.getPreviewContent(...)` with `cache: "no-store"`—never caching unpublished drafts at the CDN edge.

```tsx
// src/app/preview/page.tsx
import { OptimizelyComposition } from "@optimizely/cms-sdk/react/server";
import { GraphClient } from "@optimizely/cms-sdk";

interface PreviewSearchParams {
  key?: string;
  ver?: string;
  loc?: string;
  preview_token?: string;
}

export const dynamic = "force-dynamic";

export default async function OptimizelyPreviewPage({
  searchParams,
}: {
  searchParams: Promise<PreviewSearchParams>;
}) {
  const { key, ver, loc, preview_token } = await searchParams;
  if (!key || !preview_token) {
    return <p>Missing Optimizely preview parameters.</p>;
  }

  const previewClient = new GraphClient(process.env.OPTIMIZELY_GRAPH_SINGLE_KEY!, {
    graphUrl: process.env.OPTIMIZELY_GRAPH_GATEWAY || "https://cg.optimizely.com/content/v2",
  });

  const content = await previewClient.getPreviewContent({
    contentKey: key,
    version: ver,
    locale: loc,
    token: preview_token,
  });

  if (!content) {
    return <p>Draft content not found.</p>;
  }

  return (
    <main>
      <OptimizelyComposition content={content} />
    </main>
  );
}
```

Pair Optimizely CMS SaaS delivery with {{ GUIDE_REF('optimizely-odp-identity') }} for Real-Time Audiences, {{ GUIDE_REF('optimizely-feature-experimentation') }} for edge experimentation, and {{ GUIDE_REF('dxp-preview-and-revalidation') }} for Optimizely Graph webhook tag revalidation.

## Anti-Patterns & Deprecated Approaches

- **Using legacy Optimizely Content Delivery REST API v2/v3 polling instead of Optimizely Graph:** Optimizely CMS (SaaS) relies on Optimizely Graph (`cg.optimizely.com/content/v2`) for sub-50ms edge GraphQL queries and Visual Builder compositions.
- **Manually duplicating GraphQL fragment trees for every Visual Builder node type:** Hand-coded nested GraphQL strings break whenever Visual Builder layouts add columns or nested sections; use `@optimizely/cms-sdk` composition helpers.
- **Using CMS admin OAuth `client_secret` on public page renders:** Management API credentials (`OPTIMIZELY_CMS_CLIENT_SECRET`) are strictly for CI schema sync and backend authoring automation; runtime reads use `OPTIMIZELY_GRAPH_SINGLE_KEY` or preview JWTs.
- **Allowing `/preview` responses to carry `public, s-maxage` headers:** Preview routes must declare `force-dynamic` / `no-store` and restrict iframe embedding to your `*.cms.optimizely.com` tenant domain.

## Enterprise & Multi-Team Delivery Considerations

- **Graph Webhook Revalidation:** Subscribe to Optimizely Graph `content` publish webhooks with HMAC verification and invalidate `tenant:<id>:route:<path>` and `tenant:<id>:key:<contentKey>` tags.
- **Display Templates & Grid Governance:** Constrain Visual Builder section/row Display Templates in code so editors select from pre-tested, WCAG-compliant layout presets rather than arbitrary CSS classes.
- **Localization Fallbacks:** Pass explicit `locales` arrays to `GraphClient` per tenant configuration (see {{ GUIDE_REF('multi-brand-multi-locale-governance') }}) so regional markets never leak cross-currency copy.
- **Experimentation Alignment:** Combine Optimizely CMS SaaS Experiences with {{ GUIDE_REF('optimizely-feature-experimentation') }} flags evaluated in Edge Middleware before SSR render.

## Verification Checklist

- [ ] All Visual Builder Experiences and Elements are defined via `@optimizely/cms-sdk` `contentType()` and synced in CI.
- [ ] `GraphClient` targets `https://cg.optimizely.com/content/v2` using `OPTIMIZELY_GRAPH_SINGLE_KEY` on server/edge reads.
- [ ] `/preview` validates `preview_token`, runs with `force-dynamic` / `no-store`, and restricts `frame-ancestors` to the CMS tenant origin.
- [ ] `OptimizelyComposition` renders every registered element and handles unregistered element keys gracefully without crashing.
- [ ] Optimizely Graph webhooks trigger selective cache-tag revalidation rather than full-site purges.
