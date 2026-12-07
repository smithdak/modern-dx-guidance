---
name: edge-zero-flicker-experimentation
description: Implement zero-flicker experimentation in Edge Middleware using deterministic bucketing and the Vercel Flags SDK flag() and precompute() pattern for static ISR pages.
category: personalization
guide-type: pattern
platforms:
  - vercel-flags
  - nextjs
  - cloudflare-workers
standards:
  - edge-middleware
  - precompute
  - isr
previewFeature: false
last-verified: "2026-12"
---

# Edge Middleware and Zero-Flicker Experimentation with Vercel Flags SDK

Evaluating experiments in Edge Middleware before cache lookup eliminates visual flicker while preserving the performance benefits of Static Site Generation (SSG) and Incremental Static Regeneration (ISR). Using the Vercel **Flags SDK** (`flags` npm package), teams declare strongly typed flags with `flag()`, evaluate batches at the edge with `precompute()`, rewrite requests transparently to encoded static route segments, and keep target pages completely static.

## When to Use

- Running A/B tests or personalized landing/product pages on Next.js (App Router or SvelteKit) without sacrificing ISR/CDN caching or injecting client-side flicker.
- Wiring third-party experimentation providers (LaunchDarkly, Optimizely, Statsig, Vercel Flags, Global Config) behind a unified server-only `flag()` abstraction (`@flags-sdk/*` adapters).
- Migrating away from dynamic `cookies()`/`headers()` SSR opt-outs that disable static caching across entire marketing or catalog routes.
- Pairing edge assignment with {{ GUIDE_REF('dxp-preview-and-revalidation') }} and {{ GUIDE_REF('personalization') }}.

## Recommended Architecture & Implementation

### 1. Declaring Typed Flags and Provider Adapters (`flags.ts`)

Declare flags as server-only callable functions using `flag()` from `flags/next` and wrap shared identity resolution in `dedupe()` so headers and cookies are read once per request:

```typescript
// src/flags.ts
import { dedupe, flag } from 'flags/next';
import { vercelAdapter } from '@flags-sdk/vercel';
import type { ReadonlyRequestCookies } from 'flags';

interface Entities {
  visitor?: { bucketId: string; country?: string };
}

export const identifyVisitor = dedupe(
  ({ cookies, headers }: { cookies: ReadonlyRequestCookies; headers: Headers }): Entities => {
    const bucketId = cookies.get('dxp_bucket_id')?.value ?? 'anonymous';
    const country = headers.get('x-vercel-ip-country') ?? undefined;
    return { visitor: { bucketId, country } };
  },
);

export const heroLayoutExperiment = flag<'control' | 'video-hero' | 'split-cta', Entities>({
  key: 'hero-layout-experiment',
  description: 'Zero-flicker homepage hero layout test',
  defaultValue: 'control',
  options: [
    { value: 'control', label: 'Control' },
    { value: 'video-hero', label: 'Video Hero' },
    { value: 'split-cta', label: 'Split CTA' },
  ],
  adapter: vercelAdapter(),
  identify: identifyVisitor,
});

export const showExpressCheckout = flag<boolean, Entities>({
  key: 'show-express-checkout',
  description: 'Enable express wallet CTA on PDP',
  defaultValue: false,
  options: [
    { value: false, label: 'Off' },
    { value: true, label: 'On' },
  ],
  adapter: vercelAdapter(),
  identify: identifyVisitor,
});

export const marketingPrecomputeFlags = [
  heroLayoutExperiment,
  showExpressCheckout,
] as const;
```

### 2. Edge Middleware `precompute()` & Cache-Preserving Rewrite

In Next.js Middleware (`middleware.ts` or `proxy.ts`), ensure every visitor has a stable `dxp_bucket_id` cookie, run `precompute(marketingPrecomputeFlags)` to evaluate and cryptographically sign the flag outcomes into a compact `code` string, and rewrite internally to `/[code]/...` while leaving the browser URL untouched:

```typescript
// src/middleware.ts
import { NextResponse, type NextRequest } from 'next/server';
import { precompute } from 'flags/next';
import { marketingPrecomputeFlags } from './flags';

export const config = {
  matcher: ['/', '/collections/:path*'],
};

export async function middleware(request: NextRequest) {
  const responseHeaders = new Headers();
  let bucketCookieToSet: string | null = null;

  if (!request.cookies.get('dxp_bucket_id')) {
    const newId = crypto.randomUUID();
    bucketCookieToSet = newId;
    // Pass synthetic cookie into current request evaluation if needed
    request.cookies.set('dxp_bucket_id', newId);
  }

  const code = await precompute(marketingPrecomputeFlags);

  const rewriteUrl = request.nextUrl.clone();
  rewriteUrl.pathname = `/${code}${request.nextUrl.pathname}`;

  const response = NextResponse.rewrite(rewriteUrl, {
    request: { headers: responseHeaders },
  });

  if (bucketCookieToSet) {
    response.cookies.set('dxp_bucket_id', bucketCookieToSet, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 180,
    });
  }

  return response;
}
```

### 3. Static / ISR Target Route Consuming Precomputed Codes

Read precomputed values inside `app/[code]/page.tsx` by passing `(code, marketingPrecomputeFlags)` directly to each flag function. Because the page never calls `cookies()` or `headers()` directly, Next.js caches each variant permutation cleanly as static/ISR output:

```tsx
// src/app/[code]/page.tsx
import {
  heroLayoutExperiment,
  showExpressCheckout,
  marketingPrecomputeFlags,
} from '../../flags';

export const revalidate = 300; // ISR per variant code permutation

export default async function HomePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const heroVariant = await heroLayoutExperiment(code, marketingPrecomputeFlags);
  const expressCheckout = await showExpressCheckout(code, marketingPrecomputeFlags);

  return (
    <main data-hero-variant={heroVariant}>
      {heroVariant === 'video-hero' ? <VideoHero /> : <StandardHero />}
      {expressCheckout && <ExpressCheckoutBanner />}
    </main>
  );
}
```

### 4. Flags Explorer Discovery Endpoint

Expose `app/.well-known/vercel/flags/route.ts` with `createFlagsDiscoveryEndpoint` (merging provider metadata via `mergeProviderData` when combining external adapters) so QA and engineering teams can inspect active flag states and override variants securely in preview environments:

```typescript
// src/app/.well-known/vercel/flags/route.ts
import { createFlagsDiscoveryEndpoint } from 'flags/next';
import { getProviderData } from '@flags-sdk/vercel';
import * as flags from '../../../flags';

export const GET = createFlagsDiscoveryEndpoint(async () => {
  return getProviderData(flags);
});
```

## Anti-Patterns & Deprecated Approaches

- **Rendering client-side anti-flicker scripts (`async-hide` or `opacity: 0` body wrappers)**: Delays LCP and introduces severe visual jitter when network calls stall.
- **Calling `cookies()` or `headers()` inside App Router page components for flag evaluation**: Forces dynamic SSR on every request, bypassing CDN/ISR caching and raising origin compute costs.
- **Evaluating sequential `await flagA(); await flagB();` on dynamic routes**: When precompute is not used, batch dynamic flags via `evaluate([flagA, flagB])` from `flags/next` instead of sequential awaits.
- **Permitting client components to read unencrypted targeting rules**: Never ship proprietary targeting criteria or flag secrets to browser bundles; pass only resolved boolean/variant props or encrypted `<FlagValues />` payloads.
- **Omitting `FLAGS_SECRET` on non-Vercel or prebuilt deployments**: Precomputed codes require a 32-byte base64 `FLAGS_SECRET` per environment outside Vercel's automatic OIDC/signing runtime.

## Enterprise & Multi-Team Delivery Considerations

- **Permutation budget (`generatePermutations`)**: Keep the number of flags inside a single `precompute` group small (`<= 4–6` flags with bounded `options` arrays) so CDN cache variants do not explode combinatorially.
- **Bot & crawler stability**: Route known search-engine crawlers (`Googlebot`, `Bingbot`) deterministically to the `control` code in middleware so SEO indexing stays consistent per {{ GUIDE_REF('technical-seo') }}.
- **Provider adapter portability**: Standardizing on `flags` (`@flags-sdk/vercel`, `@flags-sdk/launchdarkly`, `@flags-sdk/optimizely`, or `@flags-sdk/edge-config`) decouples application components from vendor SDK churn.
- **Telemetry emission**: Log exposure events (`heroLayoutExperiment`, `dxp_bucket_id`) asynchronously on the server or after hydration only when CMP analytics consent is granted—never block the edge middleware response on third-party analytics calls.

## Verification Checklist

- [ ] Edge Middleware computes `precompute(flagGroup)` and rewrites internally without changing the visible browser URL.
- [ ] Target App Router pages read `(code, flagGroup)` without calling `cookies()` or `headers()`, preserving ISR/CDN cache hits.
- [ ] First-visit requests mint a persistent `HttpOnly; Secure; SameSite=Lax` bucketing cookie and evaluate deterministically.
- [ ] Zero render-blocking anti-flicker CSS/JS snippets appear in HTML `<head>`.
- [ ] Known search crawlers consistently receive the `control` variant to protect canonical SEO indexing.
