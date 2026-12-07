# SOW Estimation & Solution Architecture Reviews

Even an insightful technical discovery fails if it translates into an arbitrary top-down price or an ambiguous Statement of Work (SOW). Enterprise agencies protect client trust and delivery margin by pairing deterministic bottom-up Work Breakdown Structures (WBS) and PERT three-point estimation with an independent Solution Architecture Review Board (ARB) gate before any SOW reaches client procurement. This pattern codifies estimation math, contractual boundary clauses, and ARB sign-off controls.

## When to Use

- Converting RFP compliance matrices or Phase 0 Discovery findings into a fixed-fee, milestone-hybrid, or capped T&M Statement of Work.
- Running a formal pre-contract Solution Architecture Review Board (ARB) to stress-test non-functional requirements, integration risks, and delivery capacity.
- Authoring crisp SOW Assumptions, Exclusions, Client Responsibilities, and RACI tables for multi-brand DXP, commerce, and Martech builds.
- Auditing whether an aggressive client target launch date is achievable without compromising QA, accessibility, or privacy gates.

## Recommended Architecture & Implementation

### Internal Role Responsibilities

- **WBS Estimation Lead (Senior Delivery Manager / Principal Architect):** Decomposes scope into granular Level-3 engineering tasks (`<= 40h` per leaf task), applies PERT three-point estimates (`Optimistic`, `Most Likely`, `Pessimistic`), and avoids arbitrary percentage guesswork.
- **Discipline Estimators (DXP, Commerce, Martech/Privacy, QA, DevOps/Cloud):** Estimate their respective workstreams independently, incorporating environment setup, contract testing, accessibility/WCAG 2.2 checks, and cutover runbooks rather than coding hours alone.
- **Solution Architecture Review Board (ARB Chair + 2 Uninvolved Principal Architects):** Performs an adversarial peer review of the target architecture, NFR budgets, circuit-breaker patterns (`composable-architecture-boundaries` (via `npx -y modern-dx-guidance@latest retrieve "composable-architecture-boundaries"`)), and security/privacy compliance (`privacy` (via `npx -y modern-dx-guidance@latest retrieve "privacy"`)) prior to pricing lock.
- **Finance / Deal Desk Controller:** Validates blended rate cards, onshore/nearshore mix, contingency reserves, payment milestones, and change-order mechanisms against practice margin floors.
- **Contract / Legal Counsel:** Reviews SOW liability caps, acceptance criteria definitions, Background IP vs. Foreground IP clauses (`reusable-accelerators-and-ip-governance` (via `npx -y modern-dx-guidance@latest retrieve "reusable-accelerators-and-ip-governance"`)), and termination/delay remedies.

### Client-Facing Role Responsibilities

- **Client Partner / Engagement Director** ↔ **Client Executive Sponsor & Procurement Lead:** Walks through the WBS investment drivers, explains how risk buffers protect both parties from surprise change orders, and negotiates milestone payment schedules and acceptance windows.
- **Client-Facing Lead Architect** ↔ **Client Enterprise Architect & Security Lead:** Reviews ARB-approved architecture diagrams, NFR targets (LCP/INP, uptime, RTO/RPO), and shared responsibility boundaries for cloud hosting and SaaS vendor configuration.
- **Delivery Partner** ↔ **Client Product Owner & PMO:** Aligns on Client Dependencies (timely content entry, UAT sign-off SLAs, third-party API credentials) documented directly in the SOW RACI table.

### Stage Handoffs & Escalation Paths

1. **Bottom-Up WBS Assembly (`Pre-ARB`):** Discipline Estimators submit task-level PERT estimates plus explicit dependency and complexity ratings; WBS Lead rolls up non-coding engineering tasks (CI/CD, QA automation, security hardening, PM/scrum ceremony overhead).
2. **ARB Technical Gate (`Mandatory Before Commercial Lock`):** Pre-Sales Architect presents the architecture brief, Integration Inventory (`technical-discovery-and-platform-audits` (via `npx -y modern-dx-guidance@latest retrieve "technical-discovery-and-platform-audits"`)), and WBS to the ARB. *Escalation:* If the ARB issues a `REJECTED` or `CONDITIONAL` verdict (e.g., missing checkout idempotency strategy, unverified ERP latency, or zero QA automation hours), pricing cannot be released to the client until remediated.
3. **Deal Desk & Margin Reconciliation:** Finance reconciles PERT expected hours + risk contingency against client budget envelope. *Escalation:* Any request to discount below practice margin floor or strip QA/DevOps buffers to hit a client price target escalates to Practice VP + COO; cutting QA/security gates is prohibited.
4. **Contractual Redline & Delivery Lock:** Legal and Client Partner finalize SOW redlines; any scope adjustments during procurement redlines require re-approval by the ARB Chair and WBS Lead before signature, triggering handoff to `delivery-operations-and-engagement-governance` (via `npx -y modern-dx-guidance@latest retrieve "delivery-operations-and-engagement-governance"`).

### Concrete Deliverables & Artifacts

| Artifact | Producing Role | Receiving Role / Audience | System of Record / Format | Acceptance Gate |
| :--- | :--- | :--- | :--- | :--- |
| **Bottom-Up PERT WBS Workbook** | WBS Lead & Discipline Estimators | Deal Desk, ARB, Delivery Manager | Structured Spreadsheet / JSON | All tasks `<= 40h`; includes DevOps, QA, PM ratios |
| **ARB Decision & Conditions Record** | ARB Chair | Pre-Sales Architect, Practice Director | Git / Markdown ADR | Status `APPROVED` or all conditions closed |
| **SOW Scope, Assumptions & Exclusions** | Engagement Lead & Legal | Client Procurement, Delivery Manager | SOW Document / Clauses | Explicit exclusions for MarOps & unverified APIs |
| **Engagement RACI & Acceptance Schedule** | Delivery Partner & Client PMO | Client Product Owner, Internal Leads | SOW Exhibit B | UAT sign-off SLA (`<= 5 business days`) agreed |

Use deterministic PERT three-point estimation and explicit risk-weighted contingency math rather than single-number gut estimates:

```typescript
// src/presales/wbs-pert-estimator.ts
export type TaskComplexity = "LOW" | "MEDIUM" | "HIGH" | "NOVEL_INTEGRATION";

export interface WbsTaskEstimate {
  taskId: string;
  workstream: "DXP" | "COMMERCE" | "MARTECH_PRIVACY" | "DEVOPS_CICD" | "QA_UAT" | "PM_GOVERNANCE";
  title: string;
  optimisticHours: number;
  mostLikelyHours: number;
  pessimisticHours: number;
  complexity: TaskComplexity;
}

export interface WbsSummary {
  expectedEngineeringHours: number;
  standardDeviationHours: number;
  recommendedContingencyHours: number;
  totalEstimatedHours: number;
  violations: string[];
}

const COMPLEXITY_MULTIPLIER: Record<TaskComplexity, number> = {
  LOW: 0.05,
  MEDIUM: 0.1,
  HIGH: 0.2,
  NOVEL_INTEGRATION: 0.3,
};

export function calculatePertWbs(tasks: readonly WbsTaskEstimate[]): WbsSummary {
  let expectedSum = 0;
  let varianceSum = 0;
  let contingencySum = 0;
  const violations: string[] = [];

  for (const t of tasks) {
    if (t.optimisticHours > t.mostLikelyHours || t.mostLikelyHours > t.pessimisticHours) {
      violations.push(`Invalid PERT ordering on ${t.taskId}: must satisfy O <= M <= P.`);
    }
    const expected = (t.optimisticHours + 4 * t.mostLikelyHours + t.pessimisticHours) / 6;
    if (expected > 40) {
      violations.push(`Task ${t.taskId} exceeds 40h granularity cap (${expected.toFixed(1)}h); decompose further.`);
    }
    const sd = (t.pessimisticHours - t.optimisticHours) / 6;
    expectedSum += expected;
    varianceSum += sd * sd;
    contingencySum += expected * COMPLEXITY_MULTIPLIER[t.complexity];
  }

  return {
    expectedEngineeringHours: Number(expectedSum.toFixed(1)),
    standardDeviationHours: Number(Math.sqrt(varianceSum).toFixed(1)),
    recommendedContingencyHours: Number(contingencySum.toFixed(1)),
    totalEstimatedHours: Number((expectedSum + contingencySum).toFixed(1)),
    violations,
  };
}
```

Include a standardized ARB Gate Manifest in the pursuit repository so every pre-contract architecture review leaves an auditable record:

```yaml
# docs/arb/arb-review-record.yaml
arb_review_id: ARB-2026-042
opportunity_id: OPP-8841
review_date: "2026-12-03"
arb_chair: "principal-arch-1"
reviewers:
  - "principal-commerce-arch"
  - "staff-privacy-martech-eng"
status: APPROVED_WITH_CONDITIONS
target_architecture_checks:
  bff_isolation_verified: true
  circuit_breakers_on_erp_oms: true
  consent_mode_v2_default_deny_scoped: true
  multi_brand_cache_partitioning: true
  qa_automation_ratio_percent: 22
  devops_cicd_ratio_percent: 12
mandatory_sow_conditions:
  - "Exclude live ERP pricing fallback from instant checkout submission unless client signs risk waiver."
  - "Cap client UAT defect acceptance turnaround at 5 business days to protect cutover window."
  - "Explicitly exclude client content entry, catalog merchandising, and non-coding MarOps workflows."
```

## Anti-Patterns & Deprecated Approaches

- **Top-down "price-to-win" back-solving:** Picking a target dollar figure first and compressing WBS engineering hours until the spreadsheet matches guarantees burnout, skipped testing, and toxic change-order battles.
- **Omitting non-feature engineering ratios in SOWs:** Estimating only UI components and API endpoints while leaving out CI/CD pipelines, schema codegen, accessibility testing, UAT triage, and cutover runbooks leaves 25–35% of real delivery effort unfunded.
- **Rubber-stamp Architecture Reviews by the proposal author:** Having the same architect who wrote the solution approve their own ARB gate eliminates independent scrutiny; require at least two uninvolved senior reviewers.
- **Vague SOW acceptance language ("to client's reasonable satisfaction"):** Open-ended subjective acceptance criteria allow indefinite scope creep; bind milestone sign-off to verifiable functional test cases, Core Web Vitals budgets, and time-boxed review SLAs.

## Enterprise & Multi-Team Delivery Considerations

- **Parallel Workstream Overhead:** When multiple squads (DXP, Commerce, Martech, ERP Integration) build concurrently, include explicit integration-ceremony, contract-testing, and release-coordination overhead (`10–15%` PM/Architecture governance ratio) in the WBS.
- **Fixed-Fee vs. Hybrid Commercial Structuring:** Use fixed-fee milestones only for well-defined, audited workstreams where API contracts and designs are locked; place novel third-party integrations, data migrations, and post-launch optimization under T&M or capped discovery-to-build gates.
- **Procurement Redline Discipline:** Maintain a pre-approved library of fallback SOW clauses (e.g., dependency delay extensions, Deemed Acceptance after `N` business days, third-party SaaS outage exclusions) so commercial redlines never silently erase technical protections.
- **Linking SOW Controls to Delivery Telemetry:** Ensure every WBS workstream ID maps cleanly into Jira/Linear epics and time-tracking codes upon kickoff in `delivery-operations-and-engagement-governance` (via `npx -y modern-dx-guidance@latest retrieve "delivery-operations-and-engagement-governance"`) and `staffing-utilization-and-capacity-planning` (via `npx -y modern-dx-guidance@latest retrieve "staffing-utilization-and-capacity-planning"`).

## Verification Checklist

- [ ] WBS is decomposed into leaf tasks `<= 40h` using three-point PERT estimation (`O <= M <= P`) with explicit complexity contingency buffers.
- [ ] Non-feature engineering workstreams (DevOps/CI/CD, automated QA, UAT support, cutover/hypercare, PM/Architecture governance) are explicitly funded in the WBS.
- [ ] An independent Solution Architecture Review Board (ARB) has reviewed and recorded `APPROVED` (or closed all conditions) prior to final commercial submission.
- [ ] SOW explicitly documents client dependencies, UAT acceptance SLAs, Background/Foreground IP boundaries, and exclusions for non-coding MarOps work.
- [ ] Any redlines made during final client procurement negotiation are re-validated by the WBS Lead and ARB Chair before signature.
