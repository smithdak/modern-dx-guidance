# Agency Pre-Sales & Pursuit Governance

Enterprise digital consulting agencies win or lose delivery margin before a single line of storefront or integration code is written. Unqualified RFPs, informal verbal architecture promises, unverified vendor API assumptions, and abrupt sales-to-delivery handoffs produce under-scoped fixed-fee contracts, emergency staffing scrambles, and tense executive escalations during Sprint 1. This discipline establishes an engineering-backed pre-sales operating model across composable DXP, enterprise commerce, and Martech engagements.

## When to Use

- Qualifying incoming enterprise RFPs, RFIs, or direct sole-source DXP/commerce modernization opportunities before committing senior architect hours.
- Structuring pursuit teams, deal-desk approvals, and vendor partner alignment for multi-brand or multi-region platform transformations.
- Defining stage-gate criteria between opportunity qualification, technical discovery, architecture review, and Statement of Work (SOW) execution.
- Handing off signed contracts from the pursuit team to the assigned Delivery Manager and Lead Architect without losing scope context or risk history.

## Recommended Architecture & Implementation

### Internal Role Responsibilities

Behind-the-scenes pre-sales execution depends on clear separation between commercial deal-making, technical validation, and delivery feasibility sign-off:

- **Pursuit / Bid Lead (Deal Desk Operations):** Owns the pursuit schedule, Opportunity Qualification Scorecard, CRM pipeline hygiene, internal review cadences, and compliance with master services agreement (MSA) commercial guardrails.
- **Practice Director (DXP / Commerce / Martech):** Approves pursuit staffing investments (non-billable pre-sales hours), validates capability fit against current practice bench capacity, and co-signs margin targets (`>= 38%` blended gross margin baseline).
- **Pre-Sales Solution Architect (Principal Engineer):** Leads technical feasibility analysis, decomposes RFP functional/NFR requirements into composable building blocks, identifies integration unknowns (ERP, PIM, OMS, Identity, CDP), and drafts the high-level reference topology aligned with `composable-architecture-boundaries` (via `npx -y modern-dx-guidance@latest retrieve "composable-architecture-boundaries"`).
- **Estimation & Risk Reviewer (Delivery Operations / Finance):** Challenges optimistic engineering hours, enforces historical velocity benchmarks from past engagements, verifies contingency buffers, and audits third-party SaaS licensing vs. agency labor boundaries.
- **Partner Alliance Lead:** Coordinates vendor Solution Engineers (Sitecore, Optimizely, Shopify, commercetools, Adobe, Vercel) for product roadmap checks, sandbox access, and co-sell deal registration as detailed in `knowledge-management-and-partner-cosell` (via `npx -y modern-dx-guidance@latest retrieve "knowledge-management-and-partner-cosell"`).

### Client-Facing Role Responsibilities

Every client-facing pursuit role maps to a counterpart on the buyer's evaluation and executive team to avoid uncoordinated back-channel commitments:

- **Client Partner / Account Executive** ↔ **Client Executive Sponsor / VP of Digital or Procurement Lead:** Owns commercial relationship, executive value framing, budget envelope validation, MSA/SOW redline negotiation, and partner co-sell alignment.
- **Client-Facing Solution Architect** ↔ **Client Enterprise Architect / VP of Engineering:** Facilitates architecture deep-dives, validates hosting/security/compliance constraints (SOC 2, GDPR/CCPA, PCI scope), and leads oral defense demos.
- **Technical Discovery Lead** ↔ **Client Product Owner & Platform Owners (CMS, Commerce, IT/Ops):** Runs technical discovery workshops, inventories legacy integrations and data contracts, and clarifies non-coding MarOps boundaries per `non-coding-marops-boundary` (via `npx -y modern-dx-guidance@latest retrieve "non-coding-marops-boundary"`).
- **Engagement / Delivery Partner** ↔ **Client Program Manager / PMO:** Previews the delivery governance cadence, staffing model, UAT ownership expectations, and executive steering rhythm prior to signature so delivery expectations match the commercial model.

### Stage Handoffs & Escalation Paths

Pre-sales pursuits move through four deterministic gates; no opportunity advances without documented sign-off in the CRM/deal-desk workspace:

1. **Gate 0 — Opportunity Triage & Bid/No-Bid (`48h` SLA):** Pursuit Lead and Practice Director score strategic fit, budget realism, partner alignment, and delivery capacity. *Escalation:* Any pursuit requiring custom fixed-fee pricing `> $500k` or unvetted vendor platforms escalates to Practice VP + Finance Deal Desk before authoring begins.
2. **Gate 1 — Technical Qualification & Discovery Framing:** Solution Architect maps client requirements to `technical-discovery-and-platform-audits` (via `npx -y modern-dx-guidance@latest retrieve "technical-discovery-and-platform-audits"`) or `rfp-response-and-technical-proposals` (via `npx -y modern-dx-guidance@latest retrieve "rfp-response-and-technical-proposals"`). *Escalation:* Missing ERP/API documentation or tight deadline constraints (`< 6` months for multi-brand commerce replatforming) triggers a mandatory phased-release proposal or paid Discovery SOW recommendation.
3. **Gate 2 — Solution Architecture Review Board (ARB) & Deal Desk Sign-Off:** Prior to pricing submission, the ARB and Finance approve the WBS, assumptions, exclusions, and risk register per `sow-estimation-and-architecture-reviews` (via `npx -y modern-dx-guidance@latest retrieve "sow-estimation-and-architecture-reviews"`). *Escalation:* Unresolved scope ambiguity or margin below threshold requires Executive Sponsor waiver or explicit T&M/Discovery-first contract restructuring.
4. **Gate 3 — Sales-to-Delivery Transition (`5 business days` post-signature):** Pursuit Lead and Pre-Sales Architect conduct a formal structured handoff to the Delivery Manager and Lead Build Architect using the signed SOW, WBS, Risk Register, and Discovery Inventory, transitioning seamlessly into `delivery-operations-and-engagement-governance` (via `npx -y modern-dx-guidance@latest retrieve "delivery-operations-and-engagement-governance"`).

### Concrete Deliverables & Artifacts

| Artifact | Producing Role | Receiving Role / Audience | System of Record / Format | Acceptance Gate |
| :--- | :--- | :--- | :--- | :--- |
| **Opportunity Qualification Scorecard** | Pursuit Lead | Practice Director, Deal Desk | CRM / JSON Schema | Weighted score `>= 70/100` or executive waiver |
| **Technical Feasibility & Boundary Brief** | Pre-Sales Solution Architect | ARB, Client Enterprise Architect | Git / Markdown + Mermaid | Zero unaddressed PCI, PII, or latency blockers |
| **Pre-Sales Risk & Assumption Log** | Solution Architect & Estimator | Delivery Manager, Client Procurement | Deal-Desk Workbook / JSON | Every "High" risk has an SOW exclusion or buffer |
| **Sales-to-Delivery Handoff Dossier** | Pursuit Lead & Pre-Sales Architect | Delivery Manager, Lead Build Architect | Confluence / Repo `docs/handoff/` | Signed SOW + WBS + Discovery notes verified complete |

Enforce machine-validated qualification scoring at Gate 0 before allocating senior architect pursuit hours:

```typescript
// src/presales/qualification-scorecard.ts
export type PursuitDecision = "BID" | "CONDITIONAL_DISCOVERY_FIRST" | "NO_BID";

export interface OpportunityQualificationInput {
  opportunityId: string;
  clientName: string;
  estimatedContractValueUsd: number;
  contractModel: "fixed-fee" | "time-and-materials" | "milestone-hybrid";
  targetPlatforms: readonly string[];
  hasVerifiedBudget: boolean;
  hasAccessToClientTechLead: boolean;
  existingPartnerRelationship: boolean;
  knownLegacyIntegrationsCount: number;
  requiredLaunchMonths: number;
  practiceBenchReadinessScore: number; // 0..100
}

export interface QualificationResult {
  opportunityId: string;
  totalScore: number;
  decision: PursuitDecision;
  mandatoryEscalations: string[];
}

export function evaluateBidNoBid(input: OpportunityQualificationInput): QualificationResult {
  let score = 0;
  const escalations: string[] = [];

  if (input.hasVerifiedBudget) score += 25;
  else escalations.push("Unverified client budget: require executive budget range before architecture design.");

  if (input.hasAccessToClientTechLead) score += 20;
  else escalations.push("No technical stakeholder access: block fixed-fee commitment; propose paid discovery.");

  if (input.existingPartnerRelationship) score += 15;
  score += Math.round(Math.min(100, Math.max(0, input.practiceBenchReadinessScore)) * 0.25);

  const integrationRiskPenalty = input.knownLegacyIntegrationsCount > 6 && input.requiredLaunchMonths < 6;
  if (!integrationRiskPenalty) {
    score += 15;
  } else {
    escalations.push("Timeline compression: >6 legacy integrations under 6 months requires phased MVP scope.");
  }

  if (input.contractModel === "fixed-fee" && input.estimatedContractValueUsd >= 500_000) {
    escalations.push("Deal Desk & ARB Executive Waiver required for fixed-fee engagements >= $500k.");
  }

  let decision: PursuitDecision = "NO_BID";
  if (score >= 70 && !integrationRiskPenalty) {
    decision = "BID";
  } else if (score >= 50) {
    decision = "CONDITIONAL_DISCOVERY_FIRST";
  }

  return {
    opportunityId: input.opportunityId,
    totalScore: score,
    decision,
    mandatoryEscalations: escalations,
  };
}
```

## Anti-Patterns & Deprecated Approaches

- **Chasing every inbound RFP without a Gate 0 Bid/No-Bid filter:** Burning 80–150 non-billable principal architect hours on unverified budgets or sole-source wire-wired competitors erodes practice margin and starves active delivery engagements.
- **"Black-box" sales-to-delivery throw-over-the-wall:** Handing a Delivery Manager only a final signed PDF without the underlying WBS, estimation assumptions, technical discovery notes, or verbal commitments made during oral demos causes immediate Sprint 1 scope disputes.
- **Accepting fixed-fee commitments on un-audited legacy ERP/OMS integrations:** Pricing custom SAP, NetSuite, or mainframe inventory/pricing connectors without inspecting API specs, auth flows, and rate limits guarantees uncompensated change orders or margin collapse.
- **Letting sales commitments override engineering boundaries:** Promising real-time synchronous ERP pricing in client-side components or un-gated tracking snippets undermines `agency-delivery` (via `npx -y modern-dx-guidance@latest retrieve "agency-delivery"`) and `privacy` (via `npx -y modern-dx-guidance@latest retrieve "privacy"`) baselines before kickoff.

## Enterprise & Multi-Team Delivery Considerations

- **Multi-Practice Pursuit Coordination:** Large DXP + Commerce + CDP programs span multiple internal guilds (Frontend/DXP, Commerce BFF, Martech Engineering, Cloud/DevOps, QA). Require each guild lead to sign off on their WBS slice rather than letting one generalist architect guess cross-discipline effort.
- **Global & Nearshore Rate-Card Blending:** Structure pre-sales proposals with transparent onshore architectural leadership paired with nearshore engineering pods, documenting timezone overlap windows (`>= 4 hours/day`) and security clearance requirements in the commercial model.
- **Procurement vs. Technical Evaluation Separation:** Enterprise RFPs often weight procurement scoring heavily on compliance matrices, SOC 2 posture, and referenceable case studies while engineering evaluators scrutinize architecture diagrams and code-quality demonstrations; tailor artifacts for both audiences without contradicting technical truth.
- **Contractual Scope Guardrails for Non-Coding Work:** Explicitly separate engineering deliverables (CMS templates, BFF services, typed `dataLayer` contracts, consent enforcement) from client-side operational ownership (content entry, product catalog merchandising, legal copy approval).

## Verification Checklist

- [ ] Every active pursuit has a completed Gate 0 Opportunity Qualification Scorecard with explicit `BID` or `CONDITIONAL_DISCOVERY_FIRST` approval logged before architect allocation.
- [ ] Internal pre-sales roles (Pursuit Lead, Practice Director, Solution Architect, Estimator, Partner Alliance) and client-facing counterparts are explicitly assigned on the pursuit roster.
- [ ] All third-party integration assumptions (ERP, OMS, PIM, CRM, Identity, CDP) are documented in the Pre-Sales Risk & Assumption Log with explicit fallback options.
- [ ] Solution Architecture Review Board (ARB) and Finance Deal Desk have signed off on technical feasibility, timeline, and margin before proposal submission.
- [ ] A scheduled Sales-to-Delivery Handoff meeting and complete Handoff Dossier (SOW, WBS, Risk Log, Architecture Brief) are verified within 5 business days of contract signature.
