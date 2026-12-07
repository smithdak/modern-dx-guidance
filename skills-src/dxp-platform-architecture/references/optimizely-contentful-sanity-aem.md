# Optimizely CMS SaaS, Contentful, Sanity & AEM Edge Delivery

## 1. Optimizely CMS (SaaS) & Optimizely Graph

Optimizely CMS (SaaS) pairs Visual Builder (Experiences, Sections, Rows, Elements) with **Optimizely Graph** (`https://cg.optimizely.com/content/v2`) and `@optimizely/cms-sdk`.

```ts
import { GraphClient } from "@optimizely/cms-sdk";

const graphClient = new GraphClient(process.env.OPTIMIZELY_GRAPH_SINGLE_KEY!, {
  graphUrl: process.env.OPTIMIZELY_GRAPH_GATEWAY || "https://cg.optimizely.com/content/v2",
});

export async function loadPage(path: string, locale = "en") {
  const [content] = await graphClient.getContentByPath(path, { locales: [locale] });
  return content ?? null;
}
```

- **Preview**: Use HMAC or Basic credentials exclusively on server preview routes (`draftMode`)—never expose HMAC keys or `OPTIMIZELY_GRAPH_SECRET` in browser bundles.
- **Avoid**: Legacy Episerver Alloy/MVC server-rendered templates or polling private CMS admin APIs for storefront traffic.

## 2. Contentful (GraphQL CDA + Live Preview)

- Fetch published entries via the Contentful GraphQL Content Delivery API (`graphql.contentful.com`) using persisted/typed queries and cache tags per entry ID.
- Enable **Live Preview** only inside authenticated Draft Mode using `@contentful/live-preview` (`ContentfulLivePreviewProvider` + `useContentfulInspectorMode` / `useContentfulLiveUpdates`), keeping `CONTENTFUL_PREVIEW_ACCESS_TOKEN` strictly server-side.

## 3. Sanity (GROQ + TypeGen + Visual Editing / Stega)

- Generate static TypeScript types from your schema and GROQ queries via Sanity TypeGen (`sanity typegen generate`).
- Use `next-sanity` `defineLive` / `sanityFetch` and render `<VisualEditing />` **only when `draftMode().isEnabled` is true** so Content Source Maps / Stega invisible Unicode characters never pollute production DOM or JSON-LD!

```tsx
// app/layout.tsx (excerpt)
import { draftMode } from "next/headers";
import { VisualEditing } from "next-sanity";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { isEnabled } = await draftMode();
  return (
    <html lang="en">
      <body>
        {children}
        {isEnabled ? <VisualEditing /> : null}
      </body>
    </html>
  );
}
```

## 4. Adobe Experience Manager (AEM) Edge Delivery Services

- Author via Document-based authoring or Universal Editor; render blocks using the **eager / lazy / delayed** lifecycle so LCP images and hero blocks execute in `loadEager` while analytics/Martech remain isolated in `loadDelayed` (~3s after LCP).
- Implement clean DOM transformation in `blocks/<name>/<name>.js` via `export default async function decorate(block)` using vanilla ES modules with zero heavy client frameworks on the critical path.

## Verification Checklist

- [ ] Optimizely Graph queries use `cg.optimizely.com/content/v2` and server-only preview keys.
- [ ] Sanity Stega encoding is strictly disabled in published mode (`draftMode().isEnabled === false`) and stripped before JSON-LD serialization.
- [ ] Contentful Preview tokens never appear in `NEXT_PUBLIC_*` client bundles.
- [ ] AEM EDS blocks load Martech/third-party scripts exclusively in the `delayed` phase to protect LCP and INP.
