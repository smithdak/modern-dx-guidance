# Sitecore XM Cloud Content SDK

For greenfield Sitecore XM Cloud projects (Next.js App Router or Pages Router), use the **Sitecore Content SDK** (`@sitecore-content-sdk/nextjs`) rather than legacy `@sitecore-jss/*` packages or Experience Editor chromes.

## Recommended Architecture

### 1. Centralized Configuration (`sitecore.config.ts`)

Define defaults, Experience Edge context IDs, and multisite/personalization settings centrally using `defineConfig`:

```ts
// sitecore.config.ts
import { defineConfig } from "@sitecore-content-sdk/nextjs/config";

export default defineConfig({
  defaultSite: process.env.NEXT_PUBLIC_DEFAULT_SITE_NAME || "main-brand",
  defaultLanguage: process.env.NEXT_PUBLIC_DEFAULT_LANGUAGE || "en",
  api: {
    edge: {
      contextId: process.env.SITECORE_EDGE_CONTEXT_ID || "",
      clientContextId: process.env.NEXT_PUBLIC_SITECORE_EDGE_CONTEXT_ID || "",
      edgeUrl: process.env.SITECORE_EDGE_URL || "https://edge-platform.sitecorecloud.io",
    },
    local: {
      apiKey: process.env.SITECORE_API_KEY || "",
      apiHost: process.env.SITECORE_API_HOST || "",
    },
  },
});
```

### 2. Unified `SitecoreClient`

Use `SitecoreClient` on the server to fetch layout data, routes, dictionaries, and XM Cloud Pages Builder editing metadata:

```ts
// src/lib/sitecore-client.ts
import { SitecoreClient } from "@sitecore-content-sdk/nextjs/client";
import scConfig from "../../sitecore.config";

export const sitecoreClient = new SitecoreClient({
  ...scConfig,
});
```

### 3. Explicit Middleware Composition (`defineMiddleware`)

Replace auto-generated JSS plugin chains with explicit ordered middleware via `defineMiddleware`:

```ts
// src/middleware.ts
import { type NextFetchEvent, type NextRequest } from "next/server";
import {
  AppRouterMultisiteMiddleware,
  LocaleMiddleware,
  PersonalizeMiddleware,
  RedirectsMiddleware,
  defineMiddleware,
} from "@sitecore-content-sdk/nextjs/middleware";
import scConfig from "../sitecore.config";
import sites from "../.sitecore/sites.json";

const locale = new LocaleMiddleware({
  defaultLocale: scConfig.defaultLanguage,
  locales: ["en", "fr-ca", "es"],
});

const multisite = new AppRouterMultisiteMiddleware({
  sites,
  defaultSite: scConfig.defaultSite,
});

const redirects = new RedirectsMiddleware({
  ...scConfig.api.edge,
  sites,
});

const personalize = new PersonalizeMiddleware({
  ...scConfig.api.edge,
  sites,
});

export function middleware(req: NextRequest, ev: NextFetchEvent) {
  return defineMiddleware(locale, multisite, redirects, personalize).exec(req, ev);
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)"],
};
```

### 4. Component Map (`.sitecore/component-map.ts`)

Register components explicitly in `.sitecore/component-map.ts` so XM Cloud Pages Builder renders components cleanly without legacy Experience Editor chromes or `withSitecoreContext` boilerplate where server props suffice.

## Anti-Patterns & Deprecated Approaches

- **Do NOT use `@sitecore-jss/sitecore-jss-nextjs` or `scjssconfig.json`** for greenfield XM Cloud builds; these are superseded by `@sitecore-content-sdk/nextjs` and `sitecore.config.ts`.
- **Do NOT embed legacy Experience Editor chrome/editing scripts** (`ee` markup hacks); target XM Cloud Pages Builder editing data cleanly.
- **Do NOT query authoring CM endpoints at runtime** from production storefronts; read published layout data from Experience Edge GraphQL.

## Verification Checklist

- [ ] `package.json` uses `@sitecore-content-sdk/nextjs` (zero `@sitecore-jss/*` dependencies in greenfield XM Cloud apps).
- [ ] `sitecore.config.ts` separates server `SITECORE_EDGE_CONTEXT_ID` from public preview/client context IDs.
- [ ] `src/middleware.ts` composes `LocaleMiddleware`, `AppRouterMultisiteMiddleware`, `RedirectsMiddleware`, and `PersonalizeMiddleware` explicitly via `defineMiddleware`.
- [ ] Component map entries match Sitecore rendering names 1:1 and handle missing datasource fields gracefully.
