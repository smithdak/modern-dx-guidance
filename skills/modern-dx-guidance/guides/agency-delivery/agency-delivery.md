# Enterprise Agency Delivery Governance

Large-scale digital experience and commerce engagements routinely span parallel CMS, commerce, design-system, Martech, and ERP integration squads working across shared codebases and staging environments. Without explicit delivery contracts, environment parity, and automated release gates, cross-team drift manifests as broken preview workflows, unverified webhook payloads, PII leaks, and Core Web Vitals regressions right before launch. This discipline establishes the engineering governance baseline for multi-team consulting and delivery practices.

## When to Use

- Onboarding multiple feature squads (CMS, commerce, privacy, analytics, ERP) onto a single composable client program.
- Establishing repository structure, CI/CD promotion gates, and OpenTelemetry observability before sprint 1 feature development.
- Auditing an in-flight enterprise DXP or headless commerce program experiencing preview outages, schema drift, or unpredictable production releases.
- Defining handoff criteria between agency delivery teams and client platform engineering or security operations.

## Recommended Architecture & Implementation

### 1. Contract-First Repository & Environment Parity

Treat cross-squad interfaces—content schemas, BFF OpenAPI/GraphQL contracts, event schemas, and consent state—as versioned, machine-validated artifacts stored alongside application code. Every squad develops against deterministic mocked or sandboxed downstreams locally and promotes identical build artifacts through `preview` → `staging` → `production` with environment-specific bindings injected at runtime.

```typescript
// src/contracts/delivery-manifest.ts
import { z } from "zod";

export const EnvironmentTierSchema = z.enum(["local", "preview", "staging", "production"]);

export const TenantRuntimeConfigSchema = z.object({
  tenantId: z.string().min(2),
  environment: EnvironmentTierSchema,
  dxpGraphEndpoint: z.string().url(),
  commerceBffUrl: z.string().url(),
  sgtmHost: z.string().regex(/^https:\/\/metrics\.[a-z0-9.-]+$/),
  consentDefaultRegion: z.enum(["EEA", "US-CA", "US-OTHER", "ROW"]),
  otelServiceName: z.string().min(3),
  circuitBreakerTimeoutMs: z.number().int().min(250).max(5000).default(1500),
});

export type TenantRuntimeConfig = z.infer<typeof TenantRuntimeConfigSchema>;

export function loadValidatedRuntimeConfig(env: Record<string, string | undefined>): TenantRuntimeConfig {
  return TenantRuntimeConfigSchema.parse({
    tenantId: env.TENANT_ID,
    environment: env.DEPLOY_ENV,
    dxpGraphEndpoint: env.DXP_GRAPH_ENDPOINT,
    commerceBffUrl: env.COMMERCE_BFF_URL,
    sgtmHost: env.SGTM_FIRST_PARTY_ORIGIN,
    consentDefaultRegion: env.CONSENT_DEFAULT_REGION ?? "EEA",
    otelServiceName: env.OTEL_SERVICE_NAME ?? "dxp-storefront",
    circuitBreakerTimeoutMs: env.BFF_TIMEOUT_MS ? Number(env.BFF_TIMEOUT_MS) : 1500,
  });
}
```

### 2. Correlation-First Observability Across Squads

When a checkout submission or lead webhook fails across edge middleware, BFF, commerce API, and CRM queue, teams must trace the exact request end to end without logging raw customer PII. Propagate W3C `traceparent` headers and structured non-PII attributes (`tenant.id`, `commerce.cart_id`, `dxp.route_id`) across every boundary—aligning with `rudderstack-snowplow-otel-events` (via `npx -y modern-dx-guidance@latest retrieve "rudderstack-snowplow-otel-events"`) and `composable-architecture-boundaries` (via `npx -y modern-dx-guidance@latest retrieve "composable-architecture-boundaries"`).

```typescript
// src/observability/correlation.ts
import { randomUUID } from "node:crypto";

export interface DeliveryTraceContext {
  correlationId: string;
  tenantId: string;
  locale: string;
  previewMode: boolean;
}

export function buildDownstreamHeaders(
  incomingHeaders: Headers,
  ctx: DeliveryTraceContext
): Headers {
  const headers = new Headers();
  const existingCorrelation = incomingHeaders.get("x-correlation-id");
  const traceparent = incomingHeaders.get("traceparent");

  headers.set("x-correlation-id", existingCorrelation ?? randomUUID());
  if (traceparent) {
    headers.set("traceparent", traceparent);
  }
  headers.set("x-tenant-id", ctx.tenantId);
  headers.set("x-locale", ctx.locale);
  // Never forward raw Authorization cookies across untrusted third-party boundaries
  return headers;
}
```

### 3. Automated Release Gates in CI/CD

Require every pull request and release candidate to pass five automated gates before production promotion:

```yaml
# .github/workflows/release-gates.yml
name: Enterprise Delivery Gates
on:
  pull_request:
    branches: [main]

jobs:
  contract-and-quality-gates:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: "npm"
      - run: npm ci
      # 1. Typecheck & schema contract validation (GraphQL codegen / Zod / OpenAPI)
      - run: npm run typecheck && npm run contracts:verify
      # 2. Unit & contract tests with mocked DXP/Commerce/CRM sandboxes
      - run: npm test
      # 3. Production build parity check (no unvalidated runtime env fallbacks)
      - run: npm run build
      # 4. Consent, SEO & bundle budget checks (LCP/INP script budget enforcement)
      - run: npm run verify:lighthouse-budget
```

Coordinate governance policies across `multi-brand-multi-locale-governance` (via `npx -y modern-dx-guidance@latest retrieve "multi-brand-multi-locale-governance"`), `dxp-preview-and-revalidation` (via `npx -y modern-dx-guidance@latest retrieve "dxp-preview-and-revalidation"`), `privacy` (via `npx -y modern-dx-guidance@latest retrieve "privacy"`), and `non-coding-marops-boundary` (via `npx -y modern-dx-guidance@latest retrieve "non-coding-marops-boundary"`). For AI-assisted engineering and agentic integrations, enforce `mcp-and-agentic-tool-boundaries` (via `npx -y modern-dx-guidance@latest retrieve "mcp-and-agentic-tool-boundaries"`) and `agent-evals-and-multi-agent-guardrails` (via `npx -y modern-dx-guidance@latest retrieve "agent-evals-and-multi-agent-guardrails"`).

## Anti-Patterns & Deprecated Approaches

- **Environment-specific code branches (`git-flow` staging branches):** Building separate artifacts for staging and production masks bundling bugs and creates release drift; build once and bind configuration at runtime.
- **Shared wildcard admin API keys across frontend and integration squads:** Exposing high-privilege CMS management or commerce admin tokens in storefront `.env` files violates least-privilege boundaries; isolate write tokens inside BFF/worker services.
- **Manual "click-ops" CMS schema and tag-manager changes without code review:** Allowing undocumented schema edits in production CMS or unreviewed third-party scripts in client-side GTM breaks TypeScript builds and degrades Core Web Vitals.
- **Synchronous third-party Martech blocking checkout or SSR:** Calling CRM, CDP, or analytics APIs inline without timeouts or durable outbox queues turns third-party latency spikes into 504 storefront outages.

## Enterprise & Multi-Team Delivery Considerations

- **Ownership Matrix (RACI) per Boundary:** Assign explicit code ownership via `CODEOWNERS`—Design System squad owns UI primitives and tokens, DXP squad owns CMS SDK adapters and revalidation webhooks, Commerce squad owns BFF cart/checkout state machines, and Martech Engineering owns consent gating, sGTM/CDP schemas, and CRM webhooks.
- **PII & Secret Hygiene:** Enforce automated secret scanning and log redaction in CI and runtime loggers so email addresses, phone numbers, tokens, and session cookies never enter telemetry or error trackers.
- **Third-Party Script Budget:** Cap client-side Martech JavaScript impact and route collection server-side via `server-side-gtm-architecture` (via `npx -y modern-dx-guidance@latest retrieve "server-side-gtm-architecture"`) so INP stays `<= 200ms` and LCP `<= 2.5s`.
- **Rollback & Feature-Flag Safety:** Decouple deployment from feature release using `edge-zero-flicker-experimentation` (via `npx -y modern-dx-guidance@latest retrieve "edge-zero-flicker-experimentation"`) or `launchdarkly-feature-flags` (via `npx -y modern-dx-guidance@latest retrieve "launchdarkly-feature-flags"`) kill switches for high-risk checkout or personalization changes.

## Verification Checklist

- [ ] `TenantRuntimeConfigSchema` (or equivalent Zod/runtime validator) fails fast at startup when required environment bindings are missing or malformed.
- [ ] `CODEOWNERS` defines distinct reviewers for `dxp/`, `commerce/`, `privacy/`, `analytics/`, and `infrastructure/` paths.
- [ ] All cross-service HTTP calls propagate `x-correlation-id` and `traceparent` headers with bounded timeouts (`<= 2000ms` on interactive SSR paths).
- [ ] Preview, staging, and production run identical compiled build artifacts with isolated per-environment API credentials and webhook secrets.
- [ ] CI enforces typechecking, contract verification, consent-default tests, and JavaScript bundle budgets on every PR to `main`.
