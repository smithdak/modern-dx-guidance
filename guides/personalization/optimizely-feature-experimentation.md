---
name: optimizely-feature-experimentation
description: Implement Optimizely Feature Experimentation Node/Edge SDK v6+ with modular config managers, .decide(), userContext.trackEvent(), Local Holdouts, and ODP audiences.
category: personalization
guide-type: platform
platforms:
  - optimizely-fx
  - optimizely-odp
standards:
  - feature-experimentation
  - datafile-caching
  - holdouts
previewFeature: false
last-verified: "2026-12"
---

# Optimizely Feature Experimentation SDK v6+ Architecture

Optimizely Feature Experimentation (`@optimizely/optimizely-sdk` v6+) provides full-stack feature flags, A/B experiments, targeted rollouts, Local Holdouts, and real-time ODP audience qualification. Version 6+ replaces legacy monolithic `createInstance` options with modular managers (`createPollingProjectConfigManager`, `createBatchEventProcessor`, `createOdpManager`) and moves conversion tracking onto `userContext.trackEvent()`.

## When to Use

- Running server-side or edge A/B experiments and multi-variable feature flags in Node.js (`>= 18`), Next.js BFFs, or edge workers.
- Evaluating Optimizely Data Platform (ODP) Real-Time Audiences inside feature flag targeting rules via `fetchQualifiedSegments()`.
- Enforcing Local Holdouts and mutual exclusion groups across multi-squad commerce experiments—paired with {{ GUIDE_REF('personalization') }} and {{ GUIDE_REF('optimizely-odp-identity') }}.

## Recommended Architecture & Implementation

### 1. Modular SDK v6+ Initialization & Datafile Caching

Instantiate the Optimizely client once as a module singleton in long-lived Node servers, or initialize it with a pre-fetched/KV-cached `datafile` JSON object in serverless/edge runtimes to avoid cold-start HTTP polling delays.

```typescript
// src/server/experimentation/optimizely-client.ts
import {
  createInstance,
  createPollingProjectConfigManager,
  createBatchEventProcessor,
  createOdpManager,
  type OptimizelyClient,
} from '@optimizely/optimizely-sdk';

let clientPromise: Promise<OptimizelyClient> | null = null;

export function getOptimizelyClient(): Promise<OptimizelyClient> {
  if (!clientPromise) {
    clientPromise = (async () => {
      const configManager = createPollingProjectConfigManager({
        sdkKey: process.env.OPTIMIZELY_FX_SDK_KEY!,
        autoUpdate: true,
        updateInterval: 60_000, // 60s datafile poll interval
      });

      const eventProcessor = createBatchEventProcessor({
        batchSize: 20,
        flushInterval: 1000,
      });

      const odpManager = createOdpManager({
        segmentsCacheSize: 10_000,
        segmentsCacheTimeout: 600_000, // 10 min ODP segment cache
      });

      const client = createInstance({
        projectConfigManager: configManager,
        eventProcessor,
        odpManager,
      });

      const ready = await client.onReady({ timeout: 2000 });
      if (!ready.success) {
        console.warn(`Optimizely client degraded: ${ready.reason}`);
      }
      return client;
    })();
  }
  return clientPromise;
}
```

For serverless/edge functions where background polling cannot persist across invocations, subscribe to Optimizely **Project Datafile Webhooks** (`POST /api/webhooks/optimizely-datafile`) to push the latest datafile JSON into Redis, Vercel Edge Config, or Cloudflare Workers KV, and pass `datafile` directly into `createPollingProjectConfigManager({ datafile, autoUpdate: false })`.

### 2. User Context, ODP Qualification, `.decide()`, and `.trackEvent()`

Create a per-request `OptimizelyUserContext` via `client.createUserContext(userId, attributes)`, optionally hydrate ODP segments, evaluate flags with `.decide(flagKey)`, and track conversions via `userContext.trackEvent(eventKey, tags)`:

```typescript
// src/server/experimentation/evaluate-flag.ts
import { OptimizelyDecideOption } from '@optimizely/optimizely-sdk';
import { getOptimizelyClient } from './optimizely-client';

export interface ExperimentDecision<T extends Record<string, unknown>> {
  variationKey: string;
  enabled: boolean;
  variables: T;
  ruleKey: string | null;
}

export async function decideFeatureFlag<T extends Record<string, unknown>>(params: {
  flagKey: string;
  userId: string;
  attributes: Record<string, string | number | boolean>;
  fallbackVariables: T;
  useOdpSegments?: boolean;
  disableDecisionEvent?: boolean;
}): Promise<ExperimentDecision<T>> {
  const client = await getOptimizelyClient();
  const userContext = client.createUserContext(params.userId, params.attributes);

  if (!userContext) {
    return {
      variationKey: 'off',
      enabled: false,
      variables: params.fallbackVariables,
      ruleKey: null,
    };
  }

  if (params.useOdpSegments) {
    try {
      await Promise.race([
        userContext.fetchQualifiedSegments(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('ODP timeout')), 120)),
      ]);
    } catch {
      // Degrade gracefully without ODP segments; rule evaluation continues locally
    }
  }

  const options = params.disableDecisionEvent
    ? [OptimizelyDecideOption.DISABLE_DECISION_EVENT]
    : [];

  const decision = userContext.decide(params.flagKey, options);

  return {
    variationKey: decision.variationKey ?? 'off',
    enabled: decision.enabled,
    variables: {
      ...params.fallbackVariables,
      ...(decision.variables as Partial<T>),
    },
    ruleKey: decision.ruleKey,
  };
}

export async function trackOptimizelyConversion(params: {
  userId: string;
  attributes: Record<string, string | number | boolean>;
  eventKey: string;
  revenueCents?: number;
  tags?: Record<string, string | number | boolean>;
}): Promise<void> {
  const client = await getOptimizelyClient();
  const userContext = client.createUserContext(params.userId, params.attributes);
  if (!userContext) return;

  const eventTags: Record<string, string | number | boolean> = {
    ...(params.tags ?? {}),
    ...(params.revenueCents !== undefined ? { revenue: params.revenueCents } : {}),
  };

  userContext.trackEvent(params.eventKey, eventTags);
}
```

### 3. Local Holdouts & Webhook Datafile Sync

Configure **Local Holdouts** inside Optimizely Feature Experimentation projects to measure global program impact across multiple flags without manual bucketing math. Verify incoming Datafile Update webhook requests using Optimizely's `X-Hub-Signature` HMAC-SHA1/256 header before updating your edge KV datafile snapshot.

## Anti-Patterns & Deprecated Approaches

- **Using legacy Optimizely Full Stack v3/v4 APIs (`client.activate()`, `client.isFeatureEnabled()`, `client.track()`)**: Replaced in v5/v6+ by `userContext.decide()`, `userContext.decideAll()`, and `userContext.trackEvent()`.
- **Passing flat v5 options (`datafileOptions`, `odpOptions`) into `createInstance` in SDK v6+**: v6 requires modular factory instances (`createPollingProjectConfigManager`, `createBatchEventProcessor`, `createOdpManager`).
- **Passing dollar floats instead of integer cents in Optimizely `revenue` event tags**: Optimizely's `revenue` reserved tag expects integer cents (`2500` for `$25.00`); passing `25.00` under-reports revenue by 100x.
- **Discharging `decide()` on every route while ignoring `DISABLE_DECISION_EVENT` for non-exposed flags**: Emits premature impression events for flags whose UI branch was never rendered, causing SRM or diluted statistical power.
- **Calling `createInstance` per HTTP request with remote SDK key polling**: Downloads the full datafile over HTTP on every request and leaks timers; share a singleton client or inject a KV-cached datafile.

## Enterprise & Multi-Team Delivery Considerations

- **Edge flushing on serverless teardown**: In short-lived serverless handlers, configure `createBatchEventProcessor({ batchSize: 1 })` or call `await client.close()` / flush before returning responses when tracking critical server conversions.
- **Environment separation**: Bind `dev`, `stage`, and `prod` Optimizely Environments to distinct SDK keys so local developer overrides never contaminate production experiment metrics.
- **Typed flag variable wrappers**: Generate or maintain strict TypeScript interfaces per flag key (`fallbackVariables`) so deleted/renamed variables in the Optimizely UI cannot cause `undefined` runtime crashes.
- **Consent enforcement**: Gate `userContext.decide()` decision-event dispatch (`DISABLE_DECISION_EVENT`) and `userContext.trackEvent()` on CMP analytics consent per {{ GUIDE_REF('privacy') }}.

## Verification Checklist

- [ ] SDK v6+ initialization uses modular `createPollingProjectConfigManager`, `createBatchEventProcessor`, and `createOdpManager` factories.
- [ ] All flag evaluations and conversions invoke `userContext.decide()` and `userContext.trackEvent()` (no deprecated `activate` or `isFeatureEnabled` calls).
- [ ] Serverless/edge runtimes read cached datafiles updated via HMAC-verified webhooks rather than polling per request.
- [ ] `revenue` tags are transmitted as integer cents and ODP `fetchQualifiedSegments()` enforces a strict timeout fallback.
- [ ] Consent-denied sessions suppress Optimizely decision/conversion event tracking while keeping functional feature flags operational.
