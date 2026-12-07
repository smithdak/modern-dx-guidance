---
name: launchdarkly-feature-flags
description: Implement LaunchDarkly @launchdarkly/node-server-sdk and edge store adapters with multi-kind LDContext evaluation, flag prerequisites, and metric tracking with flush.
category: personalization
guide-type: platform
platforms:
  - launchdarkly
  - vercel-edge-config
  - cloudflare-workers
standards:
  - evaluation-context
  - feature-flags
  - edge-kv
previewFeature: false
last-verified: "2026-12"
---

# LaunchDarkly Feature Flags, Multi-Contexts, and Edge Stores

LaunchDarkly (`@launchdarkly/node-server-sdk` v9+ and edge SDKs `@launchdarkly/vercel-server-sdk` / `@launchdarkly/cloudflare-server-sdk`) enables trunk-based progressive delivery, multi-tenant targeting, prerequisites, and experimentation metric tracking. Modern implementations replace legacy single-user objects with **Multi-Contexts (`LDContext`)**, connect serverless/edge runtimes to **Edge Store Adapters** (Vercel Edge Config or Cloudflare Workers KV), and explicitly flush events before short-lived workers terminate.

## When to Use

- Implementing server-side or edge feature flags, kill switches, and progressive percentage rollouts in Node.js, Next.js, or Cloudflare Workers.
- Targeting across multiple entity dimensions simultaneously (e.g., `user` + `organization` + `tenant` + `device`) via LaunchDarkly Multi-Contexts.
- Modeling **Flag Prerequisites** (requiring parent infrastructure flags to be enabled before child UI flags evaluate) and **Migration Flags** (`createMigration`).
- Evaluating flags in zero-flicker edge middleware via {{ GUIDE_REF('edge-zero-flicker-experimentation') }} and `@flags-sdk/launchdarkly`.

## Recommended Architecture & Implementation

### 1. Node.js Server SDK (`@launchdarkly/node-server-sdk`) with Multi-Contexts

Initialize the Node server client once as a process singleton, wait for initialization with a bounded timeout, and evaluate flags using structured `LDContext` multi-contexts. Mark sensitive attributes (`email`, `ip`) in `privateAttributes` so LaunchDarkly never stores them in analytics events.

```typescript
// src/server/flags/launchdarkly-node.ts
import * as ld from '@launchdarkly/node-server-sdk';

let ldClient: ld.LDClient | null = null;

export async function getLaunchDarklyClient(): Promise<ld.LDClient> {
  if (!ldClient) {
    ldClient = ld.init(process.env.LAUNCHDARKLY_SDK_KEY!, {
      sendEvents: true,
      privateAttributes: ['email', 'ip'],
    });
    await ldClient.waitForInitialization({ timeout: 3 });
  }
  return ldClient;
}

export function buildMultiContext(input: {
  userId: string;
  email?: string;
  tenantId: string;
  planTier: string;
  locale: string;
}): ld.LDContext {
  return {
    kind: 'multi',
    user: {
      key: input.userId,
      ...(input.email ? { email: input.email } : {}),
    },
    organization: {
      key: input.tenantId,
      planTier: input.planTier,
    },
    locale: {
      key: input.locale,
    },
  };
}

export async function evaluateCheckoutFlag(
  context: ld.LDContext,
  defaultValue = false,
): Promise<boolean> {
  const client = await getLaunchDarklyClient();
  return client.variation('enable-composable-checkout', context, defaultValue);
}
```

### 2. Edge Store Adapters (Vercel Edge Config & Cloudflare Workers KV)

In serverless edge environments where long-lived streaming connections (`SSE`) are unsupported or add cold-start latency, configure LaunchDarkly's Relay/Platform Edge Integrations to synchronize flag configurations into **Vercel Edge Config** (`@launchdarkly/vercel-server-sdk`) or **Cloudflare Workers KV** (`@launchdarkly/cloudflare-server-sdk`). Always call `await client.flush()` (or `ctx.waitUntil(client.flush())`) before returning an HTTP response so `track()` and evaluation events are not dropped when the worker exits:

```typescript
// workers/launchdarkly-edge.ts (Cloudflare Worker with Workers KV adapter)
import { init as initEdgeLD } from '@launchdarkly/cloudflare-server-sdk';

export interface Env {
  LD_KV: KVNamespace;
  LD_CLIENT_SIDE_ID: string;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const client = initEdgeLD(env.LD_CLIENT_SIDE_ID, env.LD_KV);
    await client.waitForInitialization();

    const context = {
      kind: 'multi' as const,
      user: { key: request.headers.get('x-bucket-id') ?? 'anon', anonymous: true },
      site: { key: new URL(request.url).hostname },
    };

    const enabled = await client.variation('new-search-ranking', context, false);

    // Track metric event tied to the multi-context evaluation
    client.track('search_page_viewed', context);

    // Flush telemetry asynchronously without blocking response TTFB
    ctx.waitUntil(client.flush().then(() => client.close()));

    return Response.json({ newSearchRanking: enabled });
  },
};
```

### 3. Flag Prerequisites & Experimentation Metric Tracking

Use **Flag Prerequisites** in LaunchDarkly to express dependencies explicitly (for example, `express-wallet-ui` requires `composable-checkout-api` to serve `true`). If the prerequisite fails, LaunchDarkly returns the child flag's off-variation deterministically without executing child targeting rules. When tracking numeric conversion metrics (e.g., order total or latency), pass the numeric `metricValue` as the 4th argument to `client.track(eventKey, context, data, metricValue)`:

```typescript
// src/server/flags/track-conversion.ts
import type { LDContext } from '@launchdarkly/node-server-sdk';
import { getLaunchDarklyClient } from './launchdarkly-node';

export async function trackCheckoutConversion(
  context: LDContext,
  orderId: string,
  orderTotalUsd: number,
): Promise<void> {
  const client = await getLaunchDarklyClient();
  client.track(
    'checkout_completed',
    context,
    { orderId },
    orderTotalUsd,
  );
}
```

## Anti-Patterns & Deprecated Approaches

- **Using legacy single-kind `LDUser` objects (`{ key, custom: { ... } }`)**: Deprecated in `@launchdarkly/node-server-sdk` v9+; migrate to typed `LDContext` (`kind: 'user'` or `kind: 'multi'`).
- **Calling `ld.init()` on every HTTP request in Node.js servers**: Opens duplicate streaming connections, triggers rate limits, and degrades latency; reuse a singleton client or edge KV adapter.
- **Omitting `await client.flush()` in edge/serverless handlers**: Terminating an edge worker before flushing discards `track()` and experiment evaluation events.
- **Using LaunchDarkly `client-side` browser SDK for sensitive unreleased features or admin gates**: Browser bootstrap payloads expose flag keys and targeting values; evaluate sensitive flags strictly on the server or edge.
- **Leaving stale permanent flags unarchived**: Accumulates branching tech debt across components and causes prerequisite chains to drift.

## Enterprise & Multi-Team Delivery Considerations

- **Relay Proxy for air-gapped or high-QPS origins**: Deploy the LaunchDarkly Relay Proxy inside your VPC/cluster when thousands of microservices or pods share flag state, reducing outbound streaming connections and isolating LaunchDarkly SaaS availability.
- **PII & context hygiene**: Configure `privateAttributes` globally on SDK initialization (`['email', 'name', 'ip']`) and use opaque surrogate keys (`user.key`, `organization.key`) rather than raw emails as context keys.
- **Code References & automated stale-flag detection**: Integrate `launchdarkly/find-code-references` in CI so teams see exact file/line usages in the LaunchDarkly UI before archiving or removing a flag.
- **Consent gating for experimentation tracking**: Gate `client.track()` behavioral metrics on CMP analytics consent and `Sec-GPC: 1` per {{ GUIDE_REF('privacy') }}, while keeping operational kill-switch flags active for system reliability.

## Verification Checklist

- [ ] Server code uses `@launchdarkly/node-server-sdk` v9+ `LDContext` / `kind: 'multi'` contexts (zero legacy `LDUser` payloads).
- [ ] Edge runtimes use `@launchdarkly/vercel-server-sdk` or `@launchdarkly/cloudflare-server-sdk` backed by Edge Config / Workers KV.
- [ ] Every edge/serverless handler flushes events (`ctx.waitUntil(client.flush())`) prior to exit.
- [ ] `privateAttributes` prevents raw PII (`email`, `ip`) from leaving the server in LaunchDarkly analytics payloads.
- [ ] Dependent feature flags enforce LaunchDarkly Flag Prerequisites rather than fragile nested client conditionals.
