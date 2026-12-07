# Delivery Operations and Engagement Governance

Enterprise composable DXP and headless commerce programs delivered by enterprise digital consultancies routinely span 6 to 18 months, multiple parallel engineering squads, third-party system integrators, and fixed-fee or time-and-materials (T&M) commercial milestones. Without disciplined delivery operations, scope creep erodes margin, unlogged vendor blockers derail critical-path dependencies, and executive sponsors lose visibility into schedule and budget health until a launch date slips. This pattern defines the operational cadence, role boundaries, escalation governance, and telemetry schemas that keep multi-squad agency engagements predictable from kickoff to steady state.

## When to Use

- Transitioning a signed Statement of Work (SOW) from `sow-estimation-and-architecture-reviews` (via `npx -y modern-dx-guidance@latest retrieve "sow-estimation-and-architecture-reviews"`) into Sprint 0 mobilization and multi-squad execution.
- Governing parallel DXP, commerce, design-system, and integration workstreams across agency engineers, client product owners, and external SaaS vendors.
- Implementing formal Change Request (CR) triage, Estimate-to-Complete (ETC) forecasting, and RAID (Risks, Assumptions, Issues, Dependencies) escalation protocols.
- Recovering an in-flight enterprise program suffering from unpriced scope expansion, missed sprint commitments, or misaligned client-agency decision authority.

## Recommended Architecture & Implementation

Align commercial governance, Jira/GitHub program telemetry, and executive steering around explicit role ownership and machine-validated operational schemas, building on the technical baseline in `agency-delivery` (via `npx -y modern-dx-guidance@latest retrieve "agency-delivery"`).

### Internal Role Responsibilities

Behind-the-scenes agency delivery governance separates commercial stewardship, day-to-day execution orchestration, and architectural integrity so no single lead silently absorbs unapproved scope:

- **Delivery Manager (DM) / Scrum Master:** Owns sprint and PI cadence, Jira board hygiene, velocity and cycle-time tracking, weekly status reporting, burn-rate vs. Estimate-at-Completion (EAC) reconciliation, and RAID register triage. Flags budget variance exceeding `+/- 5%` of baseline burn to the Engagement Partner before sprint planning locks.
- **Principal Engineer / Tech Lead:** Owns cross-squad technical dependency resolution, `CODEOWNERS` enforcement, CI/CD release-train readiness, DORA metrics (deployment frequency, lead time, change failure rate), and technical debt budget (`15–20%` capacity allocation per sprint).
- **Solution Architect (SA):** Validates that incoming sprint stories and proposed client enhancements remain within the approved Architecture Review Board (ARB) boundary from `composable-architecture-boundaries` (via `npx -y modern-dx-guidance@latest retrieve "composable-architecture-boundaries"`) and authors technical impact assessments for Change Requests.
- **Engagement Controller / Project Financial Analyst:** Reconciles weekly timesheets, subcontractor invoices, milestone acceptance certificates, and margin variance inside the agency PSA (Professional Services Automation) system before biweekly client billing runs.
- **Practice Director (Internal Escalation):** Reviews monthly portfolio health across accounts, authorizes contingency drawdowns or senior bench augmentation from `staffing-utilization-and-capacity-planning` (via `npx -y modern-dx-guidance@latest retrieve "staffing-utilization-and-capacity-planning"`), and intervenes on Amber/Red delivery recovery plans.

### Client-Facing Role Responsibilities

Client-facing agency leads partner directly with designated client counterparts under a signed RACI to keep decisions timely and auditable:

- **Engagement Partner / Client Partner (Agency) ↔ Client Executive Sponsor:** Chairs the monthly Executive Steering Committee, owns commercial SOW amendments, resolves cross-departmental client prioritization deadlocks, and ratifies Red-status recovery actions or milestone acceptance disputes.
- **Engagement Lead / Technical Account Director (Agency) ↔ Client Product Owner (PO):** Runs weekly backlog refinement and sprint reviews, owns scope boundary enforcement against SOW deliverables, triages Change Requests (`CR-xxx`), and signs off on sprint acceptance demos.
- **Client-Facing Solution Architect (Agency) ↔ Client Enterprise Architect (EA):** Co-chairs biweekly Technical Architecture Syncs, secures client security/IAM/network approvals, and coordinates upstream ERP, identity provider (IdP), and payment gateway sandbox access.
- **QA & Release Lead (Agency) ↔ Client UAT Lead / IT Operations Owner:** Coordinates User Acceptance Testing readiness, defect severity classification, maintenance-window scheduling, and Go/No-Go sign-off with `qa-release-management-and-cutover` (via `npx -y modern-dx-guidance@latest retrieve "qa-release-management-and-cutover"`).

### Stage Handoffs & Escalation Paths

Enforce gated transitions across delivery stages with explicit SLA escalation timers when client dependencies or scope conflicts stall progress:

1. **Pre-Sales to Delivery Mobilization (`T-10` to `T-0` days before Kickoff):** Pursuit Lead and Solution Architect transfer the signed SOW, WBS baseline, ARB decision log, and discovery risk register from `agency-presales` (via `npx -y modern-dx-guidance@latest retrieve "agency-presales"`) and `technical-discovery-and-platform-audits` (via `npx -y modern-dx-guidance@latest retrieve "technical-discovery-and-platform-audits"`) to the Delivery Manager via a formal Internal Mobilization Review. **Exit Gate:** Named squad staffed, PSA project codes active, and client onboarding prerequisites sent.
2. **Sprint-to-Sprint Execution & Scope Gate:** Any net-new requirement or architectural deviation identified during refinement is tagged `scope-review` by the Engagement Lead. Stories without an approved SOW line item or signed `CR` cannot enter an active sprint.
3. **RAID Escalation Ladder:**
   - **Level 1 (0–48h, Amber Risk):** Squad Tech Lead / Delivery Manager logs blocker in RAID register and assigns an owner with a target mitigation date; raised in Weekly Core Team Sync.
   - **Level 2 (48–96h, Unresolved Critical-Path Dependency):** Engagement Lead escalates formally in writing to the Client Product Owner and Client Enterprise Architect with quantified schedule-slip impact (`daysDelayed`, `burnImpactHours`).
   - **Level 3 (>96h or >10% EAC/Margin Variance, Red Status):** Engagement Partner and Practice Director convene an out-of-band Executive Steering escalation with the Client Executive Sponsor to invoke SOW dependency relief, reprioritize scope, or execute a funded Change Request.
4. **Build-to-Cutover & Managed Services Handoff:** At UAT Feature Freeze, Delivery Manager transitions operational ownership metrics into `qa-release-management-and-cutover` (via `npx -y modern-dx-guidance@latest retrieve "qa-release-management-and-cutover"`) and prepares steady-state runbooks for `client-onboarding-enablement-and-managed-services` (via `npx -y modern-dx-guidance@latest retrieve "client-onboarding-enablement-and-managed-services"`).

### Concrete Deliverables & Artifacts

| Artifact Name | Producing Role | Receiving Role / Audience | System of Record / Format | Acceptance Gate |
| :--- | :--- | :--- | :--- | :--- |
| **Engagement Charter & RACI Matrix** | Delivery Manager & Engagement Lead | Client PO, Client EA, All Squad Leads | Confluence / Markdown in repo (`docs/governance/raci.md`) | Signed at Kickoff before Sprint 1 |
| **Program RAID Log** | Delivery Manager & Tech Lead | Weekly Core Sync & Steering Committee | Jira / Structured JSON + Dashboard | Updated 24h before every Weekly Sync |
| **Weekly Status & Burn Report** | Delivery Manager & Project Controller | Engagement Partner & Client PO | PSA Export + Executive Summary | RAG status, ETC/EAC, and 2-week lookahead |
| **Change Request (CR) Impact Pack** | Solution Architect & Engagement Lead | Client PO & Client Executive Sponsor | Signed SOW Addendum / Markdown CR | WBS hours, timeline delta, and price approved |
| **Milestone Acceptance Certificate** | Engagement Lead | Client PO & Agency Billing | DocuSign / PSA Milestone Record | UAT exit criteria met and signed within 5 business days |

Model governance telemetry and Change Request impact assessments with strict TypeScript schemas so automated weekly reporting and CI policy checks stay deterministic:

```typescript
// src/governance/engagement-telemetry.ts
import { z } from "zod";

export const RagStatusSchema = z.enum(["GREEN", "AMBER", "RED"]);

export const RaidItemSchema = z.object({
  id: z.string().regex(/^(RISK|ASSUMP|ISSUE|DEP)-\d{3,4}$/),
  type: z.enum(["RISK", "ASSUMPTION", "ISSUE", "DEPENDENCY"]),
  title: z.string().min(8).max(140),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  ownerSide: z.enum(["AGENCY", "CLIENT", "THIRD_PARTY_VENDOR"]),
  ownerRole: z.string().min(3),
  dueDateIso: z.string().date(),
  escalationLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  scheduleImpactDays: z.number().int().min(0),
  status: z.enum(["OPEN", "MITIGATING", "ESCALATED", "CLOSED"]),
});

export const ChangeRequestImpactSchema = z.object({
  crId: z.string().regex(/^CR-\d{3,4}$/),
  sowClauseRef: z.string().min(3),
  summary: z.string().min(15),
  requiresArbReview: z.boolean(),
  estimatedHoursByRole: z.record(z.string(), z.number().positive()),
  scheduleDeltaDays: z.number().int(),
  marginProtectedPct: z.number().min(0).max(100),
  approvalState: z.enum(["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"]),
});

export const WeeklyGovernanceSnapshotSchema = z.object({
  engagementCode: z.string().min(4),
  reportingWeekIso: z.string().date(),
  overallRag: RagStatusSchema,
  budgetRag: RagStatusSchema,
  scheduleRag: RagStatusSchema,
  scopeRag: RagStatusSchema,
  sowBaselineHours: z.number().positive(),
  actualHoursToDate: z.number().nonnegative(),
  estimateToCompleteHours: z.number().nonnegative(),
  openCriticalDependencies: z.number().int().nonnegative(),
  raidItems: z.array(RaidItemSchema),
  pendingChangeRequests: z.array(ChangeRequestImpactSchema),
});

export type WeeklyGovernanceSnapshot = z.infer<typeof WeeklyGovernanceSnapshotSchema>;

export function evaluateGovernanceRag(snapshot: WeeklyGovernanceSnapshot): {
  computedRag: z.infer<typeof RagStatusSchema>;
  reasons: string[];
} {
  const reasons: string[] = [];
  const projectedTotal = snapshot.actualHoursToDate + snapshot.estimateToCompleteHours;
  const variancePct = ((projectedTotal - snapshot.sowBaselineHours) / snapshot.sowBaselineHours) * 100;

  if (variancePct > 10) {
    reasons.push(`Projected EAC exceeds SOW baseline by ${variancePct.toFixed(1)}% (>10% RED threshold).`);
  } else if (variancePct > 5) {
    reasons.push(`Projected EAC exceeds SOW baseline by ${variancePct.toFixed(1)}% (>5% AMBER threshold).`);
  }

  const overdueClientBlockers = snapshot.raidItems.filter(
    (item) =>
      item.status !== "CLOSED" &&
      item.severity === "CRITICAL" &&
      item.ownerSide !== "AGENCY" &&
      item.scheduleImpactDays > 0,
  );
  if (overdueClientBlockers.length > 0) {
    reasons.push(`${overdueClientBlockers.length} critical external/client blocker(s) impacting critical path.`);
  }

  const hasLevel3 = snapshot.raidItems.some((i) => i.status !== "CLOSED" && i.escalationLevel === 3);
  if (variancePct > 10 || hasLevel3) {
    return { computedRag: "RED", reasons };
  }
  if (variancePct > 5 || overdueClientBlockers.length > 0) {
    return { computedRag: "AMBER", reasons };
  }
  return { computedRag: "GREEN", reasons };
}
```

## Anti-Patterns & Deprecated Approaches

- **Verbal "Quick Favors" Outside Change Control:** Accepting unpriced scope additions during Slack calls or sprint demos without logging a `CR` silently erodes fixed-fee margins and trains stakeholders to bypass backlog prioritization.
- **Green-Washing Executive Status Reports:** Reporting `GREEN` until two weeks before launch when critical client ERP credentials, legal privacy copy, or UAT resources are weeks overdue eliminates time for scope or schedule trade-offs.
- **Mixing Internal PSA Financials with Raw Client Jira Boards:** Sharing unredacted internal margin or utilization telemetry with clients creates commercial friction, while failing to reconcile Jira story burn against PSA hours hides cost overruns.
- **Single-Threaded Hero Escalations:** Bypassing the RACI so individual engineers negotiate scope directly with client marketers or business stakeholders fragments architectural coherence (see `non-coding-marops-boundary` (via `npx -y modern-dx-guidance@latest retrieve "non-coding-marops-boundary"`)).

## Enterprise & Multi-Team Delivery Considerations

- **Multi-Vendor Prime/Sub Governance:** When an agency operates alongside a client's ERP integrator or internal security team, maintain a shared dependency contract table with explicit interface freeze dates and sandbox SLA expectations across vendors.
- **Multi-Brand Portfolio Synchronization:** On global programs governed by `multi-brand-multi-locale-governance` (via `npx -y modern-dx-guidance@latest retrieve "multi-brand-multi-locale-governance"`), distinguish core platform epics (shared across all regions) from regional rollout stories so local market delays do not block core releases.
- **Fixed-Fee vs. T&M Governance Tuning:** Fixed-fee milestones require stricter Sprint-level Definition of Done (DoD) and formal 5-day Milestone Acceptance windows (`deemed accepted` clauses), whereas T&M retainers emphasize velocity predictability, rolling 4-week burn forecasts, and backlog value delivery.
- **Auditability & Regulated Industries:** For healthcare, financial services, or public-sector clients (such as federal and regulated enterprise engagements), preserve immutable decision logs linking Jira tickets, GitHub PRs, ARB approvals, and CR authorizations for SOC 2 or contractual audit trails.

## Verification Checklist

- [ ] A signed RACI matrix clearly separates internal agency delivery roles, client-facing leads, and client-side decision owners before Sprint 1 begins.
- [ ] Weekly governance reports compute EAC variance (`(Actual + ETC - Baseline) / Baseline`) deterministically and trigger Amber (`>5%`) and Red (`>10%`) escalation paths automatically.
- [ ] All critical external dependencies (ERP sandboxes, SSO/IdP tenants, CMP IDs, payment keys) are tracked in the RAID log with assigned client owners and escalation dates.
- [ ] Every net-new requirement or ARB exception is linked to an approved `CR-xxx` record before entering a sprint backlog.
- [ ] Milestone Acceptance Certificates include objective exit criteria tied to `qa-release-management-and-cutover` (via `npx -y modern-dx-guidance@latest retrieve "qa-release-management-and-cutover"`) and a contractual review SLA.
