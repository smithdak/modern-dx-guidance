---
name: contentful-sanity-headless-patterns
description: Implement typed Contentful GraphQL with @contentful/live-preview and Sanity GROQ TypeGen with next-sanity VisualEditing and Content Source Maps.
category: dxp
guide-type: platform
platforms:
  - contentful
  - sanity
  - nextjs
  - vercel
standards:
  - graphql
  - groq
  - content-source-maps
previewFeature: false
last-verified: "2026-12"
---

# Contentful & Sanity Headless DXP Patterns

Contentful and Sanity are the dominant pure-play headless CMS choices in composable agency builds. Both fail at enterprise scale when teams bypass TypeScript schema generation, leak preview tokens into browser bundles, or build brittle manual preview overlays. This guide codifies current production patterns: **Contentful GraphQL/CDA + `@contentful/live-preview`** and **Sanity GROQ + TypeGen + `next-sanity` `defineLive` / `<VisualEditing />` with Content Source Maps (Stega)**.

## When to Use

- Architecting Next.js App Router storefronts powered by Contentful or Sanity.
- Implementing real-time, click-to-edit visual authoring overlays without polling or full-page reloads.
- Generating end-to-end TypeScript types directly from Contentful GraphQL schemas or Sanity GROQ queries (`sanity typegen`).
- Isolating preview credentials (`CONTENTFUL_PREVIEW_ACCESS_TOKEN`, `SANITY_API_READ_TOKEN`) strictly to server components and draft-mode handlers.

## Recommended Architecture & Implementation

### 1. Contentful: CDA/GraphQL & `@contentful/live-preview`

Fetch untransformed Contentful entries in React Server Components (switching between `cdn.contentful.com` and `preview.contentful.com` via `draftMode()`), and pass the raw entry (preserving `sys.id`) into leaf `"use client"` components wrapped with `useContentfulLiveUpdates` and `useContentfulInspectorMode`. Never import `@contentful/live-preview/react` hooks inside Server Components.

```tsx
// src/components/contentful/ContentfulPreviewProvider.tsx
"use client";

import type { ReactNode } from "react";
import { ContentfulLivePreviewProvider } from "@contentful/live-preview/react";

export function ContentfulPreviewProvider({
  locale,
  isPreview,
  children,
}: {
  locale: string;
  isPreview: boolean;
  children: ReactNode;
}) {
  return (
    <ContentfulLivePreviewProvider
      locale={locale}
      enableInspectorMode={isPreview}
      enableLiveUpdates={isPreview}
    >
      {children}
    </ContentfulLivePreviewProvider>
  );
}
```

```tsx
// src/components/contentful/ArticleView.tsx
"use client";

import {
  useContentfulInspectorMode,
  useContentfulLiveUpdates,
} from "@contentful/live-preview/react";

export interface ContentfulArticleEntry {
  sys: { id: string };
  title: string;
  summary: string;
}

export function ArticleView({
  initialArticle,
  locale,
}: {
  initialArticle: ContentfulArticleEntry;
  locale: string;
}) {
  const article = useContentfulLiveUpdates(initialArticle, { locale });
  const inspectorProps = useContentfulInspectorMode({ entryId: article.sys.id });

  return (
    <article>
      <h1 {...inspectorProps({ fieldId: "title" })}>{article.title}</h1>
      <p {...inspectorProps({ fieldId: "summary" })}>{article.summary}</p>
    </article>
  );
}
```

### 2. Sanity: GROQ, TypeGen & `next-sanity` `defineLive` / `<VisualEditing />`

For Sanity, use `defineQuery` with `sanity typegen generate` so every GROQ projection produces strict TypeScript return types. Configure `defineLive` from `next-sanity/live` on the server to expose `sanityFetch` and `<SanityLive />`, and mount `<VisualEditing />` conditionally when `draftMode()` is enabled so Stega Content Source Maps power click-to-edit inside Sanity Presentation Tool.

```typescript
// src/sanity/live.ts
import { createClient } from "next-sanity";
import { defineLive } from "next-sanity/live";

export const sanityClient = createClient({
  projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID!,
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET!,
  apiVersion: "2026-01-01",
  useCdn: true,
  stega: {
    studioUrl: process.env.NEXT_PUBLIC_SANITY_STUDIO_URL || "/studio",
  },
});

export const { sanityFetch, SanityLive } = defineLive({
  client: sanityClient,
  serverToken: process.env.SANITY_API_READ_TOKEN!,
  browserToken: process.env.SANITY_API_READ_TOKEN!, // Provided to browser only when Draft Mode is active
});
```

```tsx
// src/app/layout.tsx (Sanity root wiring)
import { draftMode } from "next/headers";
import { VisualEditing } from "next-sanity";
import { SanityLive } from "@/sanity/live";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { isEnabled: isDraftMode } = await draftMode();

  return (
    <html lang="en">
      <body>
        {children}
        <SanityLive />
        {isDraftMode && <VisualEditing />}
      </body>
    </html>
  );
}
```

```typescript
// src/sanity/queries.ts
import { defineQuery } from "next-sanity";

export const PAGE_BY_SLUG_QUERY = defineQuery(`
  *[_type == "landingPage" && slug.current == $slug][0]{
    _id,
    title,
    "slug": slug.current,
    seo { metaTitle, metaDescription },
    sections[]{ _key, _type, heading, body }
  }
`);
```

Ensure Stega zero-width characters are stripped via `stegaClean()` from `@sanity/client/stega` before performing string equality checks (e.g., `variant === "dark"` or analytics event properties) so invisible Unicode markers never break CSS classes or telemetry!

## Anti-Patterns & Deprecated Approaches

- **Passing Stega-encoded Sanity strings directly into CSS class names, switch statements, or analytics events:** Invisible Stega markers break `===` comparisons and corrupt GA4/CDP payloads; always wrap logic-sensitive fields in `stegaClean(...)`.
- **Transforming or stripping `sys.id` / `__typename` before `useContentfulLiveUpdates`:** Custom DTO mappers that discard `sys.id` silently disable Contentful live updates and inspector mode.
- **Using Contentful Management API (CMA) tokens for runtime storefront delivery:** Runtime reads must use CDA (`cdn.contentful.com`) in production and CPA (`preview.contentful.com`) strictly inside authenticated Draft Mode.
- **Using `useCdn: true` on Sanity draft/preview queries or omitting `tags` on Contentful fetch:** Draft queries must bypass CDN caching, while published queries should attach cache tags invalidated via {{ GUIDE_REF('dxp-preview-and-revalidation') }}.

## Enterprise & Multi-Team Delivery Considerations

- **Contentful Environment Aliases & Migrations:** Manage schema changes via scripted Contentful migration files tested against ephemeral sandbox environments before promoting the `master` alias.
- **Sanity Releases & Datasets:** Partition production vs staging datasets (`production`, `staging`) and run `sanity typegen generate` in CI so stale GROQ projections fail TypeScript compilation immediately.
- **GraphQL Query Cost & Rate Limits:** On Contentful GraphQL, cap query complexity (`<= 11,000` points) by limiting nested collection depths and replacing deep links with shallow IDs resolved via cached sub-queries.
- **Visual Editing CSP Isolation:** Lock `frame-ancestors` to `https://app.contentful.com` or your Sanity Studio origin when Draft Mode is active.

## Verification Checklist

- [ ] Contentful production reads use `CONTENTFUL_ACCESS_TOKEN` (`cdn.contentful.com`); CPA (`preview.contentful.com`) is invoked only when `draftMode().isEnabled` is true.
- [ ] Sanity `sanityFetch` uses `defineLive` with `SANITY_API_READ_TOKEN` stored server-side and `stegaClean()` applied to all enum/analytics/style comparisons.
- [ ] `sanity typegen` or GraphQL Codegen runs in CI and fails builds on schema/query mismatches.
- [ ] Live preview hooks (`@contentful/live-preview/react`) are isolated strictly inside `"use client"` components.
- [ ] Publish webhooks from Contentful/Sanity verify HMAC signatures and purge granular route/entry cache tags.
