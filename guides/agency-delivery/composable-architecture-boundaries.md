---
name: composable-architecture-boundaries
description: Enforce clean BFF, API Mesh, edge, origin, and client boundaries with circuit breakers and vendor isolation in composable DXP and commerce stacks.
category: agency-delivery
guide-type: pattern
platforms:
  - nextjs
  - vercel
  - cloudflare-workers
  - adobe-api-mesh
standards:
  - bff-pattern
  - circuit-breaker
  - anti-corruption-layer
previewFeature: false
last-verified: "2026-12"
---

# Composable Architecture Boundaries

In composable DXP and commerce architectures, storefronts aggregate content from a headless CMS, catalog and cart state from a commerce engine, pricing or inventory from an ERP, and personalization decisions from an experimentation service. Calling all of these services directly from browser JavaScript leaks credentials, creates request waterfalls, and couples UI components to vendor payloads. Establishing explicit Edge, Origin/SSR, Backend-for-Frontend (BFF) / API Mesh, and Client boundaries keeps the storefront fast, secure, and resilient when individual SaaS vendors degrade.

## When to Use

- Designing the runtime topology for a multi-vendor stack (e.g., Sitecore XM Cloud or Contentful + commercetools or OrderCloud + ERP + CDP).
- Replacing chatty client-side multi-API fetches with a unified BFF or GraphQL API Mesh layer.
- Isolating UI components from vendor-specific JSON shapes before a phased migration from a legacy monolith.
- Implementing timeout budgets and circuit-breaker fallbacks for non-critical enrichment services (recommendations, loyalty balances, live ERP stock).

## Recommended Architecture & Implementation

### 1. Layer Responsibility Matrix

| Layer | Allowed Responsibilities | Prohibited Responsibilities |
| :--- | :--- | :--- |
| **Edge Middleware** | Hostname/locale normalization, redirect lookup, edge experimentation bucketing, `Sec-GPC` header propagation, WAF/bot checks | Heavy GraphQL orchestration, uncached ERP calls, mutable cart writes, PII persistence |
| **Origin / SSR / RSC** | HTML composition, CMS layout rendering, cache-tagged `fetch`, JSON-LD generation, server-gated Draft Mode | Exposing private admin/delegate tokens, synchronous CRM writes during render |
| **BFF / API Mesh** | Token exchange & OAuth caching, multi-source aggregation, anti-corruption mapping, webhook HMAC verification, checkout session minting | Rendering UI markup, storing unbounded in-memory session state across serverless isolates |
| **Browser Client** | Interactive UI islands, optimistic cart actions to BFF, consent-gated first-party analytics dispatch | Holding private API secrets, direct calls to ERP/CRM/admin APIs, cross-origin raw third-party pixels |

### 2. Anti-Corruption Layer & Circuit Breaker in the BFF

Wrap every downstream vendor client in a domain-typed adapter and bounded timeout/circuit breaker so a slow ERP pricing endpoint degrades gracefully to cached catalog base prices rather than crashing checkout or SSR.

```typescript
// src/bff/resilience/circuit-breaker.ts
export class CircuitOpenError extends Error {
  constructor(serviceName: string) {
    super(`Circuit breaker open for downstream service: ${serviceName}`);
    this.name = "CircuitOpenError";
  }
}

export interface CircuitBreakerOptions {
  serviceName: string;
  failureThreshold: number;
  resetTimeoutMs: number;
  requestTimeoutMs: number;
}

export class DownstreamCircuitBreaker {
  private failures = 0;
  private openedAt: number | null = null;
  private readonly opts: CircuitBreakerOptions;

  constructor(opts: CircuitBreakerOptions) {
    this.opts = opts;
  }

  async execute<T>(fn: (signal: AbortSignal) => Promise<T>, fallback?: () => T | Promise<T>): Promise<T> {
    if (this.openedAt !== null) {
      if (Date.now() - this.openedAt < this.opts.resetTimeoutMs) {
        if (fallback) return fallback();
        throw new CircuitOpenError(this.opts.serviceName);
      }
      // Half-open probe
      this.openedAt = null;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.opts.requestTimeoutMs);

    try {
      const result = await fn(controller.signal);
      this.failures = 0;
      return result;
    } catch (error) {
      this.failures += 1;
      if (this.failures >= this.opts.failureThreshold) {
        this.openedAt = Date.now();
      }
      if (fallback) return fallback();
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}
```

### 3. Domain-Typed Adapter Isolation

UI components and Next.js/React Router loaders should consume canonical domain interfaces (e.g., `StorefrontProduct`, `EditorialSection`) mapped inside the BFF or server adapter rather than importing raw Sitecore, Contentful, or commercetools SDK types directly into JSX components.

```typescript
// src/bff/adapters/catalog-adapter.ts
import { DownstreamCircuitBreaker } from "../resilience/circuit-breaker.ts";

export interface CanonicalProductCard {
  sku: string;
  title: string;
  slug: string;
  priceCents: number;
  currency: string;
  priceSource: "erp-live" | "catalog-cached";
}

const erpPricingBreaker = new DownstreamCircuitBreaker({
  serviceName: "erp-pricing",
  failureThreshold: 5,
  resetTimeoutMs: 30_000,
  requestTimeoutMs: 900,
});

export async function getProductCardWithLivePrice(
  sku: string,
  catalogLookup: (sku: string) => Promise<{ title: string; slug: string; listPriceCents: number; currency: string }>,
  erpLookup: (sku: string, signal: AbortSignal) => Promise<{ customerPriceCents: number }>
): Promise<CanonicalProductCard> {
  const base = await catalogLookup(sku);

  return erpPricingBreaker.execute(
    async (signal) => {
      const live = await erpLookup(sku, signal);
      return {
        sku,
        title: base.title,
        slug: base.slug,
        priceCents: live.customerPriceCents,
        currency: base.currency,
        priceSource: "erp-live" as const,
      };
    },
    () => ({
      sku,
      title: base.title,
      slug: base.slug,
      priceCents: base.listPriceCents,
      currency: base.currency,
      priceSource: "catalog-cached" as const,
    })
  );
}
```

See {{ GUIDE_REF('adobe-commerce-dropins-mesh') }} for managed GraphQL API Mesh federation, {{ GUIDE_REF('dxp-preview-and-revalidation') }} for cache invalidation across layers, {{ GUIDE_REF('commerce') }} for checkout PCI boundaries, and {{ GUIDE_REF('mcp-and-agentic-tool-boundaries') }} for agentic MCP tool-calling and credential isolation.

## Anti-Patterns & Deprecated Approaches

- **Browser-direct vendor fan-out:** Having React client components call CMS GraphQL, commercetools APIs, ERP REST services, and CDP endpoints directly creates CORS complexity, leaks tokens, and stalls hydration on slow mobile networks.
- **Unbounded `fetch()` without `AbortSignal` timeouts:** A single hung downstream ERP or personalization endpoint will exhaust serverless concurrency or SSR worker threads across the entire site.
- **Leaking vendor schemas into the Design System:** Passing raw CMS field structures (`fields.heroBanner.sys.id` or `rendered.sitecore.route`) into shared UI library components prevents component reuse and locks the UI to a single vendor.
- **Stateful sticky-session BFFs:** Keeping shopping cart or auth state in local Node.js process memory fails under horizontal scaling and edge deployments; persist state in the commerce engine, HTTP-only signed cookies, or distributed stores.

## Enterprise & Multi-Team Delivery Considerations

- **Contract Ownership:** Publish OpenAPI 3.1 or GraphQL SDL schemas from the BFF squad and generate client types for frontend squads via CI so breaking upstream changes are caught before merge.
- **Fallback UX Transparency:** Surface `priceSource: "catalog-cached"` or degraded availability states in telemetry and, where legally required for B2B contract pricing, disable instant checkout submission rather than charging an inaccurate fallback price.
- **Token & Scope Minimization:** Separate read-only public tokens (catalog/published content) from server-only delegate tokens (`Shopify-Storefront-Private-Token`, `manage_sessions:{projectKey}`, CMS preview tokens) and audit bundle outputs to guarantee zero server secrets reach client chunks.
- **Edge vs Origin Cache Coherence:** Ensure personalized or currency-specific responses never pollute shared CDN cache keys; vary explicitly via edge cookies/headers as covered in {{ GUIDE_REF('edge-zero-flicker-experimentation') }}.

## Verification Checklist

- [ ] Browser network inspection confirms zero direct client calls to ERP, CRM, or privileged admin endpoints, and zero server-only API keys in client JS bundles.
- [ ] Every downstream `fetch` in SSR and BFF layers enforces an explicit `AbortController` / `AbortSignal.timeout()` budget.
- [ ] Circuit-breaker fallback paths are unit-tested with simulated timeouts and HTTP 5xx bursts.
- [ ] UI design-system components accept canonical domain props with zero direct imports from vendor CMS or commerce SDK packages.
- [ ] Edge middleware executes under strict latency budgets (`< 10ms` CPU) with no uncached origin or ERP round-trips.
