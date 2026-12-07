---
name: technical-discovery-and-platform-audits
description: Execute structured technical discovery workshops, codebase and Martech/DXP/commerce audits using legacy-scan, integration inventories, risk registers, and modernization roadmaps.
category: agency-presales
guide-type: pattern
platforms:
  - nextjs
  - sitecore-xm-cloud
  - shopify
  - adobe-commerce
  - sgtm
  - segment
standards:
  - raci
  - openapi-3-1
  - opentelemetry
  - consent-mode-v2
previewFeature: false
last-verified: "2026-12"
---

# Technical Discovery & Platform Audits

When inheriting an existing enterprise DXP, commerce storefront, or Martech stack—or transitioning from a monolith to composable architecture—estimating implementation work without inspecting live codebases, API contracts, and telemetry flows introduces unacceptable delivery risk. A structured, time-boxed Technical Discovery & Platform Audit converts opaque legacy environments into an empirical inventory of integrations, deprecated SDKs, consent gaps, and prioritized remediation workstreams before committing to build-phase SOWs.

## When to Use

- Executing a paid 2–6 week Phase 0 Technical Discovery engagement prior to a large composable DXP or commerce implementation SOW.
- Auditing an underperforming client storefront suffering from Core Web Vitals degradation, broken preview workflows, checkout errors, or privacy/consent compliance exposure.
- Assessing technical debt and SDK migration scope across legacy Sitecore JSS/XP, Universal Analytics, un-gated `gtag`, legacy HubSpot `hapikey`, or deprecated Shopify Checkout APIs.
- Building an evidence-backed modernization roadmap and target-state architecture for client executive approval.

## Recommended Architecture & Implementation

### Internal Role Responsibilities

- **Discovery Lead / Principal Solution Architect:** Designs the workshop schedule, owns the Target-State Modernization Roadmap, facilitates cross-system dependency mapping, and chairs the Technical Risk Register scoring.
- **Application & Codebase Auditor (Staff Frontend / BFF Engineer):** Clones client repositories in a secure sandbox, executes automated static scans (`npx -y modern-dx-guidance@latest legacy-scan`), inspects bundle composition, SSR/ISR caching headers, and identifies tightly coupled vendor SDK leakage.
- **Martech, Privacy & Telemetry Auditor:** Inspects browser network waterfalls, CMP initialization order, Google Consent Mode v2 signals, sGTM/CDP schemas, and CRM webhook security using {{ GUIDE_REF('privacy') }} and {{ GUIDE_REF('analytics') }} baselines.
- **Integration & Data Architect:** Catalogs every upstream/downstream connector (ERP, OMS, PIM, WMS, Identity/SSO, Search, Payment Gateways), evaluates auth models, rate limits, and error-handling resilience, and defines anti-corruption boundaries per {{ GUIDE_REF('composable-architecture-boundaries') }}.
- **Delivery Estimator / Engagement Lead:** Translates audit findings and remediation workstreams into phased WBS estimates for {{ GUIDE_REF('sow-estimation-and-architecture-reviews') }}.

### Client-Facing Role Responsibilities

- **Client-Facing Discovery Lead** ↔ **Client Technical Sponsor / Enterprise Architect:** Secures timely read-only access to Git repositories, cloud consoles, tag managers, and staging tenants, and aligns remediation priorities with business KPIs.
- **Client-Facing Domain Architects** ↔ **Client System Owners (CMS, Commerce, ERP, InfoSec, Privacy):** Co-host focused 90-minute domain deep-dive workshops (never all-hands marathons), validate undocumented edge cases (e.g., B2B contract pricing overrides, regional tax exceptions), and confirm data retention/compliance constraints.
- **Engagement Partner** ↔ **Client Executive Sponsor:** Reviews weekly discovery checkpoints and leads the final Executive Readout & Roadmap sign-off session.

### Stage Handoffs & Escalation Paths

1. **Access & Telemetry Readiness Gate (`Pre-Week 1`):** Discovery Lead verifies NDA execution, read-only Git/Cloud/CMP/GTM access, and sample API payloads. *Escalation:* If client repository or sandbox access slips `> 3 business days`, Client Partner notifies the Client Sponsor immediately and shifts affected workstream dates rather than absorbing idle discovery burn.
2. **Automated Codebase & Stack Baseline (`Week 1`):** Codebase Auditor runs `legacy-scan` across all client repositories and records baseline Lighthouse/Core Web Vitals and consent-default behavior.
3. **Domain Workshops & Integration Inventory (`Weeks 1–3`):** Architects complete structured interviews and populate the Integration Inventory and Technical Risk Register. *Escalation:* Discovery of critical security vulnerabilities (exposed admin keys, unauthenticated PII webhooks, active PCI scope violations) triggers an immediate out-of-band security advisory to Client InfoSec within `24 hours`.
4. **Target-State Roadmap & SOW Handoff (`Final Week`):** Discovery Lead presents the Audit Readout and transitions validated WBS inputs to the ARB and Estimation team via {{ GUIDE_REF('sow-estimation-and-architecture-reviews') }}.

### Concrete Deliverables & Artifacts

| Artifact | Producing Role | Receiving Role / Audience | System of Record / Format | Acceptance Gate |
| :--- | :--- | :--- | :--- | :--- |
| **Automated `legacy-scan` Audit Report** | Application & Martech Auditors | Client VP Engineering, Internal Build Lead | JSON + Triaged Markdown | Every finding classified via `keepWhen`/`dropWhen` |
| **System & Integration Inventory** | Integration & Data Architect | Client Enterprise Architect, Internal BFF Lead | YAML / JSON Catalog | 100% integrations specify protocol, auth, SLA, owner |
| **Weighted Technical Risk Register** | Discovery Lead & Domain Auditors | Client Executive Sponsor, Internal ARB | Risk Matrix (Likelihood × Impact) | Every Critical/High risk has a phased mitigation |
| **Target-State Modernization Roadmap** | Discovery Lead & Engagement Partner | Client Steering Committee & SOW Estimator | Architecture Deck + Phased WBS | Client sign-off on Phase 1 MVP scope & sequencing |

Integrate the CLI's deterministic `legacy-scan` engine during Week 1 codebase audits to surface deprecated DXP, commerce, and Martech patterns with explicit context filtering:

```bash
# Run deterministic codebase audit across cloned client storefront and BFF repos
npx -y modern-dx-guidance@latest legacy-scan ./client-repos/storefront ./client-repos/bff --format json > audit-legacy-scan.json

# Inspect detected rule IDs (e.g., sitecore-legacy-jss, universal-analytics-ua, gtag-missing-consent-v2,
# adobe-legacy-analytics, shopify-deprecated-checkout-api, hubspot-legacy-hapikey,
# segment-legacy-v1-snippet, google-content-api-shopping, sitecore-engage-with-xmcloud-cloudsdk, sync-ab-antiflicker-snippet)
# and retrieve authoritative remediation guides for each finding:
npx -y modern-dx-guidance@latest retrieve sitecore-xm-cloud-content-sdk google-consent-mode-v2
```

Pair automated findings with a machine-readable Integration Inventory contract so no undocumented connector slips past SOW estimation:

```typescript
// src/presales/integration-inventory.ts
export type IntegrationCriticality = "TIER_1_REVENUE_BLOCKING" | "TIER_2_DEGRADABLE" | "TIER_3_ASYNC_BATCH";

export interface DiscoveredIntegration {
  integrationId: string;
  sourceSystem: string;
  targetSystem: string;
  protocol: "REST" | "GraphQL" | "gRPC" | "Webhook" | "SFTP_Batch" | "Queue";
  authMechanism: "OAuth2_ClientCredentials" | "HMAC_Signed" | "mTLS" | "Static_API_Key" | "Legacy_Query_Param";
  criticality: IntegrationCriticality;
  peakRpsObserved: number | null;
  p95LatencyMs: number | null;
  containsPii: boolean;
  sandboxAvailable: boolean;
  hasOpenApiOrSdlContract: boolean;
  auditFindings: string[];
}

export function flagHighRiskIntegrations(items: readonly DiscoveredIntegration[]): string[] {
  return items
    .filter(
      (item) =>
        item.authMechanism === "Legacy_Query_Param" ||
        !item.hasOpenApiOrSdlContract ||
        !item.sandboxAvailable ||
        (item.criticality === "TIER_1_REVENUE_BLOCKING" && (item.p95LatencyMs ?? 0) > 1200),
    )
    .map(
      (item) =>
        `${item.integrationId} (${item.sourceSystem} -> ${item.targetSystem}): requires explicit discovery spike or circuit-breaker buffer in SOW.`,
    );
}
```

## Anti-Patterns & Deprecated Approaches

- **Conducting "slides-only" discovery without reading source code or live network traffic:** Relying purely on stakeholder interviews misses hardcoded `UA-*` tags, un-gated third-party pixels, legacy `hapikey` calls, and brittle client-side ERP fetches.
- **Dumping raw static-scanner output onto a client without `keepWhen`/`dropWhen` triage:** Presenting unverified false positives (such as legacy test fixtures or intentional migration shims) undermines agency engineering credibility.
- **Unbounded discovery workshops with 25-person invite lists:** Packing procurement, executive sponsors, and unrelated business analysts into deep technical API reviews wastes discovery budget and fails to surface real schema constraints.
- **Skipping sandbox and test-credential verification:** Assuming a client's ERP, OMS, or payment gateway provides an isolated staging sandbox—only to discover in Sprint 2 that testing hits production—derails QA and release timelines.

## Enterprise & Multi-Team Delivery Considerations

- **Clean-Room Access & Data Handling:** Operate client codebase audits inside encrypted, access-controlled sandboxes; never upload proprietary client code, customer PII exports, or credentials into unapproved third-party tools or shared practice templates.
- **Multi-Brand & Multi-Region Discovery Sampling:** For global brand portfolios ({{ GUIDE_REF('multi-brand-multi-locale-governance') }}), audit at least one flagship market and one edge-case regional tenant (e.g., strict GDPR/EEA consent region or B2B price-list locale) to uncover localized legal and taxonomy divergences.
- **Separating Immediate Tactical Fixes from Strategic Replatforming:** Deliver quick-win stabilization items (e.g., Consent Mode v2 default-deny remediation, removing synchronous anti-flicker snippets, tightening CSP headers) in Wave 0 so the client sees measurable value while Phase 1 architecture proceeds.
- **Audit-to-Delivery Traceability:** Store the finalized Integration Inventory and Risk Register directly inside the future delivery repository's `docs/architecture/` folder so build squads inherit ground-truth context on Day 1.

## Verification Checklist

- [ ] Read-only access to client codebases, staging storefronts, tag managers, and API documentation is verified prior to Week 1 kickoff.
- [ ] `npx -y modern-dx-guidance@latest legacy-scan` has been executed across target repositories and every finding triaged against `keepWhen`/`dropWhen` criteria.
- [ ] 100% of upstream/downstream integrations (ERP, OMS, PIM, CRM, CDP, Identity, Payment) are captured in the Integration Inventory with auth, PII, latency, and sandbox status.
- [ ] Technical Risk Register ranks all security, privacy, performance, and vendor-lock-in risks with concrete mitigations and SOW buffer recommendations.
- [ ] Executive Modernization Roadmap separates Wave 0 tactical hardening from phased target-state composable delivery and is signed off by client stakeholders.
