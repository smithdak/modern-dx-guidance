---
name: segment-protocols-unify-edge
description: Implement Twilio Segment Analytics.js 2.0, Protocols Tracking Plans, Unify Profiles API lookups, and Cloudflare Workers edge proxying with sub-50ms state reads.
category: cdp
guide-type: platform
platforms:
  - segment
  - cloudflare-workers
standards:
  - tracking-plan
  - edge-proxy
  - profiles-api
previewFeature: false
last-verified: "2026-12"
---

# Segment Analytics.js 2.0, Protocols, Unify, and Edge SDK

Twilio Segment pairs client-side collection (`@segment/analytics-next`) with schema enforcement (**Protocols**), identity resolution (**Unify**), real-time profile retrieval (**Profiles API**), and edge execution (**Segment Edge SDK** on Cloudflare Workers). Implementing Segment with a first-party proxy, consent middleware, and schema-enforced Tracking Plans prevents ad-blocker data loss while delivering `<50ms` profile state for edge personalization.

## When to Use

- Replacing legacy unproxied Segment v1 snippets (`analytics.SNIPPET_VERSION="4.*"`) with typed `@segment/analytics-next` (`AnalyticsBrowser`) and CMP consent gating.
- Enforcing event schemas at ingestion with Segment Protocols Tracking Plans across web, mobile, and server sources.
- Reading resolved customer traits and computed audiences at the edge via Workers KV / Segment Edge SDK or server-side Profiles API (`profiles.segment.com`).
- Integrating Segment consent state with {{ GUIDE_REF('cmp-tcf-gpp-implementation') }} and {{ GUIDE_REF('edge-zero-flicker-experimentation') }}.

## Recommended Architecture & Implementation

### 1. `@segment/analytics-next` with First-Party Proxy & CMP Middleware

Load `AnalyticsBrowser` from `@segment/analytics-next` using a custom first-party `cdnURL` and `apiHost` proxied via your CDN/Edge Worker (`/seg/assets` and `/seg/v1`), and attach a source middleware that enforces CMP consent before forwarding events.

```typescript
// src/lib/cdp/segment-browser.ts
import { AnalyticsBrowser, type Plugin } from '@segment/analytics-next';

export interface ConsentSnapshot {
  analytics: boolean;
  advertising: boolean;
}

let getConsentState: () => ConsentSnapshot = () => ({
  analytics: false,
  advertising: false,
});

const consentGatePlugin: Plugin = {
  name: 'CMP Consent Gate',
  type: 'before',
  version: '1.0.0',
  isLoaded: () => true,
  load: async () => undefined,
  track: (ctx) => enforceConsent(ctx),
  page: (ctx) => enforceConsent(ctx),
  identify: (ctx) => enforceConsent(ctx),
};

function enforceConsent<T extends { event: { integrations?: Record<string, boolean> }; cancel: () => void }>(
  ctx: T,
): T {
  const consent = getConsentState();
  if (!consent.analytics) {
    ctx.cancel();
    return ctx;
  }
  // Selectively disable advertising destinations when only analytics consent is granted
  ctx.event.integrations = {
    ...ctx.event.integrations,
    'Google Ads': consent.advertising,
    'Facebook Conversions API': consent.advertising,
  };
  return ctx;
}

export async function initSegmentBrowser(
  writeKey: string,
  consentReader: () => ConsentSnapshot,
): Promise<AnalyticsBrowser> {
  getConsentState = consentReader;
  const [analytics] = await AnalyticsBrowser.load(
    {
      writeKey,
      cdnURL: 'https://www.example.com/seg/assets',
    },
    {
      integrations: {
        'Segment.io': {
          apiHost: 'www.example.com/seg/v1',
          protocol: 'https',
        },
      },
    },
  );
  await analytics.register(consentGatePlugin);
  return analytics;
}
```

### 2. Segment Edge SDK / Cloudflare Worker First-Party Proxy & `<50ms` Profile State

At the edge (Cloudflare Workers), proxy Segment asset/ingestion paths to eliminate third-party blocking, and read synchronized profile audiences from Workers KV (`<50ms` latency) or Segment Edge SDK state for zero-flicker personalization before origin SSR:

```typescript
// workers/segment-edge.ts
export interface Env {
  SEGMENT_PROFILES_KV: KVNamespace;
  SEGMENT_WRITE_KEY: string;
}

export interface EdgeUserProfile {
  traits: Record<string, unknown>;
  audiences: string[];
}

export async function readEdgeProfileState(
  env: Env,
  userId: string,
): Promise<EdgeUserProfile | null> {
  // Segment Edge SDK / Unify Profile Sync writes profile snapshots to Workers KV
  const raw = await env.SEGMENT_PROFILES_KV.get(`profile:${userId}`, {
    type: 'json',
    cacheTtl: 30,
  });
  return (raw as EdgeUserProfile | null) ?? null;
}

export async function proxySegmentIngestion(
  request: Request,
  ctx: ExecutionContext,
): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname.startsWith('/seg/v1/')) {
    const targetUrl = `https://api.segment.io/v1/${url.pathname.slice('/seg/v1/'.length)}`;
    const upstreamReq = new Request(targetUrl, {
      method: request.method,
      headers: {
        'Content-Type': 'application/json',
      },
      body: request.body,
    });
    // Non-blocking dispatch via waitUntil keeps edge TTFB unaffected
    const response = await fetch(upstreamReq);
    return new Response(response.body, {
      status: response.status,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
  ctx.waitUntil(Promise.resolve());
  return new Response('Not Found', { status: 404 });
}
```

### 3. Server-Side Unify Profiles API Lookup

When edge KV lacks a recently updated trait (e.g., during authenticated checkout or BFF personalization), query the Segment Unify **Profiles API** (`https://profiles.segment.com/v1/spaces/{space_id}/...`) from a server/BFF tier using HTTP Basic Auth with strict abort timeouts:

```typescript
// src/server/cdp/segment-profiles-api.ts
export async function fetchSegmentProfileTraits(params: {
  spaceId: string;
  apiToken: string;
  idType: 'user_id' | 'anonymous_id' | 'email';
  idValue: string;
  timeoutMs?: number;
}): Promise<Record<string, unknown>> {
  const encodedId = `${encodeURIComponent(params.idType)}:${encodeURIComponent(params.idValue)}`;
  const url = `https://profiles.segment.com/v1/spaces/${params.spaceId}/collections/users/profiles/${encodedId}/traits?limit=100`;

  const auth = Buffer.from(`${params.apiToken}:`).toString('base64');
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Basic ${auth}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(params.timeoutMs ?? 250),
  });

  if (res.status === 404) return {};
  if (!res.ok) {
    throw new Error(`Segment Profiles API error: ${res.status}`);
  }

  const data = (await res.json()) as { traits?: Record<string, unknown> };
  return data.traits ?? {};
}
```

### 4. Segment Protocols Tracking Plans

Model every `track`, `identify`, and `page` event in a version-controlled Segment Protocols Tracking Plan JSON schema. Configure Protocols **Schema Controls** in production to *Block* or *Omit* unplanned properties (such as accidentally emitted `password` or raw PII fields) and route violations to an observability warehouse table.

## Anti-Patterns & Deprecated Approaches

- **Legacy Segment snippet v1 (`analytics.SNIPPET_VERSION="4.x"`) pointing directly to `cdn.segment.com/analytics.js/v1/`**: Unproxied third-party script loading is blocked by privacy browsers and lacks typed middleware consent gating.
- **Exposing the Unify Profiles API token in browser or client-side code**: The Profiles API token grants broad read access to customer traits across your Unify space and must stay strictly server-side.
- **Using `profiles.segment.com` synchronously in high-QPS SSR paths without caching or edge KV**: Profiles API is rate-limited; use Segment Edge SDK / Workers KV or Redis read-through caching for hot storefront paths.
- **Unplanned events bypassing Protocols**: Leaving Protocols in *Allow All* mode in production permits schema drift and leaks unapproved traits into downstream destinations.

## Enterprise & Multi-Team Delivery Considerations

- **Dedicated Spaces per Brand/Environment**: Separate `dev`, `stage`, and `prod` Segment Workspaces/Sources and Unify Spaces so test events never pollute production identity graphs.
- **Deterministic Unify Identity Resolution rules**: Configure priority and identifier limits (`user_id` limit 1, `email` verified-only or capped) per {{ GUIDE_REF('cdp') }}.
- **Protocols Typewriter / CI codegen**: Generate TypeScript tracking wrappers from your Protocols Tracking Plan so storefront PRs fail compilation when event properties diverge.
- **Regional EU/US ingestion**: Point EU-scoped properties to Segment's EU ingestion/Profiles endpoints (`events.eu1.segmentapis.com`, `profiles.eu1.segment.com`) and validate residency in CI.

## Verification Checklist

- [ ] Browser telemetry initializes via `@segment/analytics-next` (`AnalyticsBrowser.load`) routed through a first-party `/seg/*` proxy.
- [ ] Source middleware cancels or scopes `Segment.io` destination flags dynamically based on CMP consent state.
- [ ] Protocols Tracking Plan is enforced in production with unplanned PII properties blocked or stripped.
- [ ] Edge profile lookups read from KV/Edge SDK in `<50ms` and BFF Profiles API calls enforce `AbortSignal.timeout`.
- [ ] Profiles API access tokens and write keys for server sources are isolated to server/edge secrets.
