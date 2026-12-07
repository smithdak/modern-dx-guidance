---
name: mcp-and-agentic-tool-boundaries
description: Design Model Context Protocol (MCP) agentic tool-calling boundaries, server credential isolation, canonical plan-hash human approval gates, and prompt-injection defenses for DXP and commerce.
category: agency-delivery
guide-type: pattern
platforms:
  - nextjs
  - vercel
  - cloudflare-workers
  - mcp
standards:
  - model-context-protocol
  - rfc-8785
  - oauth-2-1
previewFeature: false
last-verified: "2026-12"
---

# Model Context Protocol (MCP) & Agentic Tool Boundaries

Enterprise DXP and headless commerce teams increasingly expose catalog search, content workflows, order lookup, and cache revalidation to AI assistants and internal coding agents via the Model Context Protocol (MCP). Without strict architectural isolation, connecting an LLM directly to privileged CMS management or commerce admin APIs turns prompt injections inside product reviews or CMS drafts into unauthorized refunds, mass content deletions, or credential exfiltration. This pattern defines zero-secret tool boundaries, Read vs. Mutate lane separation, canonical plan-hash approval gates, and progressive schema disclosure.

## When to Use

- Exposing headless CMS, PIM, ERP, or commerce operations to internal engineering agents or customer-facing AI assistants over HTTP-based MCP servers.
- Separating low-risk read/discovery tools from state-changing mutations (price updates, order refunds, CMS publishing, or cache invalidation).
- Preventing OAuth token leakage, confused-deputy attacks, and stale-plan mutations in multi-tenant {{ GUIDE_REF('composable-architecture-boundaries') }} stacks.
- Quarantining untrusted CMS rich text, user-generated product reviews, and support tickets before model reasoning triggers downstream tool calls.

## Recommended Architecture & Implementation

### 1. Server/BFF Credential Isolation & Read vs. Mutate Lanes

Never inject raw DXP management keys, ERP secrets, or commerce admin bearer tokens into an agent sandbox or client runtime. Terminate remote MCP over OAuth 2.1 (`PKCE S256`) with RFC 8707 `resource` audience binding inside a dedicated server/BFF gateway, and route tool calls through distinct **Read** (idempotent, zero side effects) and **Mutate** (explicitly scoped, approval-gated) lanes.

```typescript
// src/mcp/tool-lanes.ts
export type ToolLane = "read" | "mutate";

export interface AuthenticatedActor {
  subjectId: string;
  tenantId: string;
  scopes: ReadonlySet<string>;
  mfaVerifiedAt?: number;
}

export interface McpToolPolicy {
  name: string;
  lane: ToolLane;
  requiredScope: string;
  requiresHumanApproval: boolean;
}

export const COMMERCE_MCP_POLICIES: Record<string, McpToolPolicy> = {
  "catalog.search": {
    name: "catalog.search",
    lane: "read",
    requiredScope: "mcp:catalog:read",
    requiresHumanApproval: false,
  },
  "dxp.entry.draft": {
    name: "dxp.entry.draft",
    lane: "mutate",
    requiredScope: "mcp:dxp:draft",
    requiresHumanApproval: false,
  },
  "commerce.order.refund": {
    name: "commerce.order.refund",
    lane: "mutate",
    requiredScope: "mcp:orders:refund",
    requiresHumanApproval: true,
  },
  "dxp.cache.revalidate": {
    name: "dxp.cache.revalidate",
    lane: "mutate",
    requiredScope: "mcp:dxp:revalidate",
    requiresHumanApproval: true,
  },
};

export function authorizeMcpToolCall(
  toolName: string,
  actor: AuthenticatedActor
): McpToolPolicy {
  const policy = COMMERCE_MCP_POLICIES[toolName];
  if (!policy) {
    throw new Error(`Unknown MCP tool rejected by default-deny policy: ${toolName}`);
  }
  if (!actor.scopes.has(policy.requiredScope)) {
    throw new Error(`Actor ${actor.subjectId} lacks required scope ${policy.requiredScope}`);
  }
  // Downstream BFF resolves tenant-scoped vendor tokens from server vault here;
  // raw vendor secrets are never returned to the MCP client or model context.
  return policy;
}
```

### 2. Canonical Plan-Hash Verification (`plan_sha256`) & Human Approval Gates

When an agent proposes a high-impact mutation (such as issuing a refund, altering promotion rules, or publishing a global navigation change via {{ GUIDE_REF('dxp-preview-and-revalidation') }}), bind the human approval to a deterministic canonical JSON digest (`plan_sha256`) inspired by RFC 8785 JSON Canonicalization Scheme (JCS). Before execution, recompute the digest from the exact normalized payload and reject stale or tampered plans.

```typescript
// src/mcp/plan-hash.ts
import { createHash, timingSafeEqual } from "node:crypto";

type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export function canonicalizeJson(value: JsonValue): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeJson(item)).join(",")}]`;
  }
  const sortedKeys = Object.keys(value).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const entries = sortedKeys
    .filter((key) => value[key] !== undefined)
    .map((key) => `${JSON.stringify(key)}:${canonicalizeJson(value[key])}`);
  return `{${entries.join(",")}}`;
}

export function computePlanSha256(plan: {
  tenantId: string;
  toolName: string;
  arguments: Record<string, JsonValue>;
  resourceVersion: string;
}): string {
  const canonical = canonicalizeJson(plan as unknown as JsonValue);
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

export function assertApprovedPlanMatches(params: {
  approvedHashHex: string;
  approvedAtMs: number;
  maxAgeMs: number;
  candidatePlan: Parameters<typeof computePlanSha256>[0];
}): void {
  if (Date.now() - params.approvedAtMs > params.maxAgeMs) {
    throw new Error("Approval expired: re-compute diff and request fresh human sign-off");
  }
  const actualHashHex = computePlanSha256(params.candidatePlan);
  const expected = Buffer.from(params.approvedHashHex, "hex");
  const actual = Buffer.from(actualHashHex, "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    throw new Error("Stale plan mismatch: target state or tool arguments changed after approval");
  }
}
```

### 3. Progressive Tool Schema Disclosure (`discover` / `inspect` / `run`)

Loading 80+ commerce, CMS, and analytics JSON schemas upfront inflates model token usage and increases tool-selection hallucinations. Expose a compact three-step progressive disclosure surface—`discover` (lightweight tool catalog search), `inspect` (full JSON schema for one selected tool), and `run` (schema-validated execution)—so agents fetch only the exact schemas required for the active task.

```typescript
// src/mcp/progressive-broker.ts
export interface ToolCatalogEntry {
  name: string;
  lane: "read" | "mutate";
  summary: string;
  schema: Record<string, unknown>;
}

export function createProgressiveToolBroker(entries: readonly ToolCatalogEntry[]) {
  const byName = new Map(entries.map((entry) => [entry.name, entry]));

  return {
    discover(query: string): Array<{ name: string; lane: string; summary: string }> {
      const needle = query.trim().toLowerCase();
      return entries
        .filter(
          (entry) =>
            entry.name.toLowerCase().includes(needle) ||
            entry.summary.toLowerCase().includes(needle)
        )
        .slice(0, 10)
        .map(({ name, lane, summary }) => ({ name, lane, summary }));
    },

    inspect(toolName: string): ToolCatalogEntry {
      const match = byName.get(toolName);
      if (!match) {
        throw new Error(`Tool not registered: ${toolName}`);
      }
      return match;
    },
  };
}
```

### 4. Untrusted CMS & UGC Prompt-Injection Quarantine

User-generated product reviews, order notes, and third-party CMS webhook payloads can contain adversarial instructions aimed at hijacking agent tool calls. Wrap all external text in explicit untrusted-data envelopes, strip control instructions before tool planning, and forbid untrusted content from directly triggering `mutate` lane tools without deterministic policy checks and human approval.

```typescript
// src/mcp/untrusted-envelope.ts
export interface QuarantinedExternalText {
  trustLevel: "untrusted_external_data";
  source: "ugc_review" | "cms_entry" | "support_ticket";
  tenantId: string;
  sanitizedText: string;
}

export function quarantineExternalContent(
  source: QuarantinedExternalText["source"],
  tenantId: string,
  rawText: string
): QuarantinedExternalText {
  // Strip ASCII control characters and limit payload length before LLM inspection
  const cleaned = rawText
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .slice(0, 4000);

  return {
    trustLevel: "untrusted_external_data",
    source,
    tenantId,
    sanitizedText: cleaned,
  };
}
```

Coordinate MCP gateway telemetry, correlation headers, and CI eval checks with {{ GUIDE_REF('agency-delivery') }} and {{ GUIDE_REF('agent-evals-and-multi-agent-guardrails') }}.

## Anti-Patterns & Deprecated Approaches

- **Passing Admin API Keys or Raw OAuth Tokens Inside MCP Tool Arguments or Env Vars Exposed to Model Sandboxes:** An indirect prompt injection can instruct an agent to print environment variables or call an external URL with the token.
- **Unbounded Wildcard Mutation Tools (`commerce.admin.graphql` / `cms.raw.sql`):** Exposing raw GraphQL mutation or SQL endpoints lets a single model hallucination drop collections, alter pricing across all locales, or bypass business invariants.
- **Approving Only a Human-Readable Summary Without `plan_sha256` Binding:** If the underlying cart, inventory, or CMS entry version changes between preview and execution, approving text alone executes a stale mutation against altered state.
- **Dumping Every SaaS Endpoint Schema into the Initial System Prompt:** Loading dozens of overlapping tools upfront degrades reasoning precision and wastes context budget on irrelevant schemas.

## Enterprise & Multi-Team Delivery Considerations

- **Tenant & Environment Isolation:** Bind every MCP session to a single `tenantId` and `environment` (`local`, `preview`, `staging`, `production`) validated server-side; never trust a `tenantId` supplied solely by model arguments.
- **Audit Logging & Receipt Trail:** Emit immutable structured logs (`actorId`, `toolName`, `lane`, `planSha256`, `approvedBy`, `correlationId`, `outcome`) without recording customer PII or secret payloads.
- **Enterprise-Managed Authorization (EMA):** Standardize workforce MCP server access through the organization's corporate IdP with OAuth 2.1 `S256` PKCE, short-lived audience-bound tokens (`RFC 8707`), and immediate group-revocation propagation.
- **Rate Limiting & Circuit Breakers:** Enforce per-actor tool call quotas and downstream timeouts in the BFF so runaway agent loops cannot exhaust commerce or CMS API rate limits.

## Verification Checklist

- [ ] Remote HTTP MCP servers enforce OAuth 2.1 (`PKCE S256`), RFC 8707 audience checks, and default-deny tool allowlists.
- [ ] Agent sandboxes and browser clients contain zero raw CMS, commerce, ERP, or payment secret credentials.
- [ ] Every `mutate`-lane tool with financial, publishing, or security impact validates an unexpired `plan_sha256` digest signed/approved by an authorized human actor.
- [ ] Large tool suites use progressive `discover`/`inspect`/`run` disclosure rather than injecting all tool schemas upfront.
- [ ] External CMS/UGC payloads are tagged as untrusted data and regression-tested against prompt-injection attempts that try to invoke `mutate` tools.
