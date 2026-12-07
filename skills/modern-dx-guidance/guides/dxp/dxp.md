# Composable Digital Experience Platforms (DXP)

Modern composable Digital Experience Platforms decouple editorial authoring and content graph delivery from customer-facing frontend runtimes. When agencies treat a headless CMS like a raw HTML blob store or fetch uncached GraphQL trees at request time, teams lose visual editing fidelity, break Core Web Vitals (LCP/CLS), and blow through API rate limits. This discipline defines the architectural baseline for structured content modeling, component registries, edge caching, and visual authoring across enterprise DXP platforms.

## When to Use

- Establishing content modeling standards, component mapping contracts, and caching tiers on a greenfield DXP engagement.
- Evaluating or integrating Sitecore XM Cloud, Optimizely CMS (SaaS), Contentful, Sanity, or Adobe Experience Manager Edge Delivery Services (EDS).
- Migrating a coupled monolith (traditional Sitecore XP MVC, on-prem AEM Sightly/HTL, Optimizely PaaS MVC) toward headless edge delivery.
- Standardizing visual editing boundaries across multi-brand and multi-locale editorial teams.

## Recommended Architecture & Implementation

### 1. Structured Content Modeling & Component Registry

Separate **semantic domain entities** (Products, Authors, Locations, Legal Disclosures) from **presentation composition** (Page Experiences, Sections, Grid Slots, Editorial Blocks). Every CMS block maps 1:1 to a strongly typed frontend component registered in a central component registry with Zod/TypeScript validation and an explicit fallback renderer so unrecognized CMS components never crash SSR.

```typescript
// src/dxp/component-registry.tsx
import type { ComponentType, ReactNode } from "react";

export interface CanonicalBlockProps<TFields = Record<string, unknown>> {
  blockId: string;
  blockType: string;
  fields: TFields;
  children?: ReactNode;
}

type BlockRenderer = ComponentType<CanonicalBlockProps<any>>;

const REGISTRY = new Map<string, BlockRenderer>();

export function registerDxpBlock<TFields>(
  blockType: string,
  Component: ComponentType<CanonicalBlockProps<TFields>>
): void {
  REGISTRY.set(blockType, Component);
}

export function DxpBlockSlot({
  blockId,
  blockType,
  fields,
  isPreview,
  children,
}: CanonicalBlockProps & { isPreview: boolean }) {
  const Component = REGISTRY.get(blockType);
  if (!Component) {
    // Fail safely in production; surface actionable diagnostic in author preview
    if (isPreview) {
      return (
        <div data-dxp-missing-block={blockType} className="border border-dashed p-4 text-sm">
          Unregistered DXP block type: <code>{blockType}</code> (id: {blockId})
        </div>
      );
    }
    return null;
  }
  return (
    <Component blockId={blockId} blockType={blockType} fields={fields}>
      {children}
    </Component>
  );
}
```

### 2. Platform Selection & SDK Alignment

Select the platform guide matching the client stack:
- **Sitecore XM Cloud**: `sitecore-xm-cloud-content-sdk` (via `npx -y modern-dx-guidance@latest retrieve "sitecore-xm-cloud-content-sdk"`) (`@sitecore-content-sdk/nextjs`, `SitecoreClient`, `defineMiddleware`, Experience Edge).
- **Optimizely CMS (SaaS) & Graph**: `optimizely-cms-saas-graph` (via `npx -y modern-dx-guidance@latest retrieve "optimizely-cms-saas-graph"`) (`@optimizely/cms-sdk`, `GraphClient`, Visual Builder).
- **Contentful & Sanity**: `contentful-sanity-headless-patterns` (via `npx -y modern-dx-guidance@latest retrieve "contentful-sanity-headless-patterns"`) (`@contentful/live-preview`, `next-sanity` `defineLive` + `<VisualEditing />`, TypeGen).
- **AEM Edge Delivery Services**: `aem-edge-delivery-services` (via `npx -y modern-dx-guidance@latest retrieve "aem-edge-delivery-services"`) (`decorate`, `loadEager`/`loadLazy`/`loadDelayed`, Universal Editor).

### 3. Caching, Preview & Revalidation Separation

Never mix unauthenticated public CDN caches with author draft sessions. Public routes serve edge-cached or ISR-tagged responses invalidated via webhooks, while author preview enters an isolated cookie/header-gated Draft Mode pipeline that bypasses CDN caching as detailed in `dxp-preview-and-revalidation` (via `npx -y modern-dx-guidance@latest retrieve "dxp-preview-and-revalidation"`).

```typescript
// src/dxp/fetch-policy.ts
export interface DxpFetchPolicy {
  isPreview: boolean;
  cacheTags: string[];
  revalidateSeconds: number | false;
}

export function buildDxpFetchInit(policy: DxpFetchPolicy): RequestInit & {
  next?: { revalidate?: number | false; tags?: string[] };
} {
  if (policy.isPreview) {
    return {
      cache: "no-store",
    };
  }
  return {
    next: {
      revalidate: policy.revalidateSeconds,
      tags: policy.cacheTags,
    },
  };
}
```

## Anti-Patterns & Deprecated Approaches

- **Storing raw HTML strings or inline `<style>`/`<script>` blobs in CMS Rich Text fields:** Raw HTML bypasses React/design-system governance, introduces XSS risk, breaks accessibility, and prevents native mobile or multi-channel reuse; store structured Rich Text ASTs/Portable Text instead.
- **Unbounded GraphQL depth or wildcard queries on every page request:** Fetching deep recursive reference trees at runtime inflates payload sizes and triggers Experience Edge / Optimizely Graph / Contentful query complexity limits; use persisted queries, strict field projections, and cache tags.
- **Recommending legacy JSS/Experience Editor or coupled MVC renderers for greenfield cloud DXP:** Use modern Content SDK, Visual Builder, Live Preview / Stega, or EDS Universal Editor pipelines.
- **Client-side fetching of primary above-the-fold page layout:** Rendering the hero and H1 only after client hydration destroys LCP and degrades SEO indexing (see `technical-seo` (via `npx -y modern-dx-guidance@latest retrieve "technical-seo"`)).

## Enterprise & Multi-Team Delivery Considerations

- **Content Governance & Schema CI:** Version CMS content type definitions as code (via SDK schemas, migrations, or Contentful/Sanity schema repos) and run schema diff checks in PR pipelines.
- **LCP & CLS Protection:** Enforce explicit width/height or `aspect-ratio` metadata on media assets from the DXP and mark only the first above-the-fold hero image `fetchPriority="high"` / `priority`.
- **Multi-Brand & Multi-Locale Partitioning:** Scope CMS queries and cache tags by `tenantId` and BCP-47 `locale` following `multi-brand-multi-locale-governance` (via `npx -y modern-dx-guidance@latest retrieve "multi-brand-multi-locale-governance"`).
- **Consent-Free Core Content:** Public editorial page delivery must work seamlessly with zero tracking cookies and before any CMP script finishes loading.

## Verification Checklist

- [ ] Every CMS block type resolves through a typed registry with safe production fallback and explicit preview diagnostics.
- [ ] Primary route content, H1, metadata, and JSON-LD render in server HTML without client-side layout waterfalls.
- [ ] Draft preview requests set `cache: "no-store"` and cannot be stored in shared CDN caches.
- [ ] GraphQL/GROQ queries use explicit field projections, bounded reference depth, and tenant/locale cache tags.
- [ ] Media components enforce explicit dimensions (`width`/`height` or `aspectRatio`) to keep CLS `< 0.1`.
