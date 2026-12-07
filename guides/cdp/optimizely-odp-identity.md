---
name: optimizely-odp-identity
description: Implement Optimizely Data Platform (ODP) Web SDK, regional REST v3 and GraphQL endpoints, and Feature Experimentation sendOdpEvent identity stitching.
category: cdp
guide-type: platform
platforms:
  - optimizely-odp
  - optimizely-fx
standards:
  - real-time-audiences
  - identity-stitching
  - regional-endpoints
previewFeature: false
last-verified: "2026-12"
---

# Optimizely Data Platform (ODP) Identity and Real-Time Audiences

Optimizely Data Platform (ODP) serves as Optimizely's real-time CDP and audience engine, unifying behavioral web events, backend commerce orders, and Optimizely Feature Experimentation (`@optimizely/optimizely-sdk`) user identifiers. Production implementations must target the correct regional ODP API host (`us1`, `eu1`, or `au1`), move purchase events off the browser onto the ODP REST v3 API, and stitch `fs_user_id` experimentation keys via `sendOdpEvent`.

## When to Use

- Instrumenting client-side behavioral browsing events with the ODP Web SDK (`zaius.event`) under CMP consent gating.
- Sending reliable server-side conversion, order, and customer-profile updates to ODP REST API v3 (`/v3/events`, `/v3/profiles`).
- Querying Real-Time Audiences and customer attributes via ODP GraphQL (`/v3/graphql`).
- Stitching `fs_user_id` identities from Optimizely Feature Experimentation (`sendOdpEvent`)—see {{ GUIDE_REF('optimizely-feature-experimentation') }}.

## Recommended Architecture & Implementation

### 1. Regional Endpoint Selection

ODP enforces strict tenant data residency across three regional API hosts. Resolve the host from environment configuration rather than hardcoding US endpoints:

| Region | REST & GraphQL Base Host |
| :--- | :--- |
| United States (`us1`) | `https://api.us1.odp.optimizely.com` |
| Europe (`eu1`) | `https://api.eu1.odp.optimizely.com` |
| Asia-Pacific (`au1`) | `https://api.au1.odp.optimizely.com` |

### 2. Consent-Gated Browser Web SDK & Identity Stitching

Load the ODP Web SDK only after analytics consent is granted, and call `zaius.customer()` / `zaius.event()` exclusively with non-sensitive behavioral fields or verified customer IDs:

```typescript
// src/lib/cdp/optimizely-odp-browser.ts
declare global {
  interface Window {
    zaius?: {
      event: (type: string, data: Record<string, unknown>) => void;
      customer: (identifiers: Record<string, string>, attributes?: Record<string, unknown>) => void;
    };
  }
}

export function trackOdpProductView(productId: string, category?: string): void {
  if (typeof window === 'undefined' || !window.zaius) return;
  window.zaius.event('product', {
    action: 'detail',
    product_id: productId,
    ...(category ? { category } : {}),
  });
}

export function identifyOdpCustomer(params: {
  customerId: string;
  email?: string;
}): void {
  if (typeof window === 'undefined' || !window.zaius) return;
  window.zaius.customer({
    customer_id: params.customerId,
    ...(params.email ? { email: params.email } : {}),
  });
}
```

### 3. Stitching Feature Experimentation Users with `sendOdpEvent`

When pairing ODP with Optimizely Feature Experimentation Node/Edge SDK v6+, use `optimizelyClient.sendOdpEvent()` (or `userContext.fetchQualifiedSegments()`) so Feature Experimentation `fs_user_id` identifiers stitch cleanly into ODP customer profiles for Real-Time Audience evaluation:

```typescript
// src/server/cdp/optimizely-odp-fx-stitch.ts
import {
  createInstance,
  createPollingProjectConfigManager,
  createOdpManager,
} from '@optimizely/optimizely-sdk';

const optimizelyClient = createInstance({
  projectConfigManager: createPollingProjectConfigManager({
    sdkKey: process.env.OPTIMIZELY_FX_SDK_KEY!,
  }),
  odpManager: createOdpManager(),
});

export async function stitchUserAndFetchSegments(params: {
  fsUserId: string;
  verifiedCustomerId?: string;
  email?: string;
}): Promise<string[]> {
  await optimizelyClient.onReady();

  const identifiers = new Map<string, string>([['fs_user_id', params.fsUserId]]);
  if (params.verifiedCustomerId) {
    identifiers.set('customer_id', params.verifiedCustomerId);
  }
  if (params.email) {
    identifiers.set('email', params.email);
  }

  // Stitch identifiers in ODP via sendOdpEvent(action, type, identifiers, data)
  optimizelyClient.sendOdpEvent(
    'identity_stitched',
    'custom',
    identifiers,
    new Map<string, unknown>([['source', 'bff_auth']]),
  );

  const userContext = optimizelyClient.createUserContext(params.fsUserId);
  if (!userContext) return [];

  await userContext.fetchQualifiedSegments();
  return userContext.qualifiedSegments ?? [];
}
```

### 4. Server-Side Order Events via ODP REST API v3 (`/v3/events`)

Optimizely explicitly advises against sending critical purchase conversions exclusively from the browser because ad blockers drop client beacons. Dispatch authoritative purchase and lifecycle events server-side to `/v3/events` (expecting `202 Accepted`), and query real-time segments via `/v3/graphql` when needed outside Feature Experimentation:

```typescript
// src/server/cdp/optimizely-odp-rest.ts
export type OdpRegion = 'us1' | 'eu1' | 'au1';

export async function sendOdpServerEventBatch(params: {
  region: OdpRegion;
  privateApiKey: string;
  events: Array<{
    type: string;
    action: string;
    identifiers: Record<string, string>;
    data: Record<string, unknown>;
  }>;
}): Promise<void> {
  const endpoint = `https://api.${params.region}.odp.optimizely.com/v3/events`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'x-api-key': params.privateApiKey,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify(params.events),
    signal: AbortSignal.timeout(3000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ODP /v3/events failed (${res.status}): ${text}`);
  }
}

export async function queryOdpCustomerSegments(params: {
  region: OdpRegion;
  privateApiKey: string;
  customerId: string;
}): Promise<string[]> {
  const endpoint = `https://api.${params.region}.odp.optimizely.com/v3/graphql`;
  const query = `
    query GetCustomerAudiences($customerId: String!) {
      customer(customer_id: $customerId) {
        audiences {
          edges {
            node {
              name
              in_audience
            }
          }
        }
      }
    }
  `;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'x-api-key': params.privateApiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ query, variables: { customerId: params.customerId } }),
    signal: AbortSignal.timeout(400),
  });

  if (!res.ok) return [];
  const payload = (await res.json()) as {
    data?: {
      customer?: {
        audiences?: { edges?: Array<{ node: { name: string; in_audience: boolean } }> };
      };
    };
  };

  return (
    payload.data?.customer?.audiences?.edges
      ?.filter((e) => e.node.in_audience)
      .map((e) => e.node.name) ?? []
  );
}
```

## Anti-Patterns & Deprecated Approaches

- **Sending authoritative `order` / `purchase` events exclusively from the client `zaius.event` SDK**: Ad blockers and checkout redirects silently drop client purchase calls; always emit purchase records server-side via `/v3/events`.
- **Hardcoding `api.us1.odp.optimizely.com` for EU or APAC tenants**: Cross-region requests fail authentication or violate tenant data residency rules.
- **Calling ODP `/v3/graphql` synchronously inside un-cached SSR page routes without strict timeouts**: Use `fetchQualifiedSegments()` with SDK segment caching or edge KV caching and a tight timeout (`<= 400ms`) so ODP latency never blocks page TTFB.
- **Exposing the ODP Private API Key (`x-api-key`) in browser code**: Only the ODP Public Tracker ID belongs on the client; private REST/GraphQL keys must remain strictly server-side.

## Enterprise & Multi-Team Delivery Considerations

- **Deterministic identifier configuration**: Register custom identifiers (`fs_user_id`, `customer_id`, `loyalty_id`) in ODP schema governance before emitting `sendOdpEvent` payloads so ODP merges profiles deterministically per {{ GUIDE_REF('cdp') }}.
- **Batching & rate-limit resilience**: Batch server-side `/v3/events` payloads (up to ODP's batch limits) from an async queue consumer with exponential backoff on `429`/`5xx` responses.
- **Optimizely ecosystem alignment**: Pair ODP Real-Time Audiences with {{ GUIDE_REF('optimizely-cms-saas-graph') }} and {{ GUIDE_REF('optimizely-feature-experimentation') }} using shared `fs_user_id` cookies generated at the edge.
- **Consent & suppression sync**: Propagate CMP opt-outs and GDPR/CCPA deletion requests to ODP's customer consent/deletion APIs per {{ GUIDE_REF('privacy') }}.

## Verification Checklist

- [ ] Regional ODP host (`us1`, `eu1`, or `au1`) is parameterized via environment configuration and matches the tenant region.
- [ ] Authoritative purchase and order-fulfillment events are posted server-side to `/v3/events` with `x-api-key` and return `202 Accepted`.
- [ ] `sendOdpEvent` stitches `fs_user_id` with authenticated `customer_id` without merging on unverified inputs.
- [ ] ODP browser Web SDK initialization is gated on CMP analytics consent.
- [ ] GraphQL audience queries run server-side with `AbortSignal.timeout` and graceful empty-segment fallback.
