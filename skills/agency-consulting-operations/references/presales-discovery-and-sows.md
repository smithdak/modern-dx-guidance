# Pre-Sales, Technical Discovery & SOW Estimation

Digital consulting agencies win profitable, deliverable programs by bridging executive client alignment with rigorous behind-the-scenes engineering validation before a Statement of Work (SOW) is signed. This playbook covers opportunity qualification, RFP/RFI responses, technical discovery and platform audits, bottom-up SOW estimation, and Solution Architecture Review Board (ARB) governance.

## 1. Internal Role Responsibilities

Behind-the-scenes pursuit contributors protect delivery margin, technical feasibility, and scope clarity prior to contracting:

- **Bid / Pursuit Lead (Deal Desk Coordinator)**: Owns pursuit schedule, bid/no-bid scoring gate, compliance checklist tracking, pricing-model assembly, and internal executive deal-desk approval.
- **Practice Director / Practice Lead**: Validates alignment with practice capabilities, approves non-standard margin or fixed-fee risk profiles, and confirms bench/pipeline staffing feasibility with Resource Management.
- **Lead Solution Architect (Internal Pursuit SA)**: Decomposes RFP technical requirements, designs the target-state composable architecture (DXP, commerce, CDP, privacy, CRM), drafts technical assumptions/exclusions, and presents the solution package to the ARB.
- **Principal / Staff Specialist Engineers (SMEs)**: Run targeted codebase and platform audits (including `legacy-scan` diagnostics), size complex integration surfaces (ERP, OMS, PIM, identity, sGTM), and validate third-party API limits and SDK versions.
- **Architecture Review Board (ARB) Reviewers**: Independent senior architects (not incentivized on sales commission) who review estimation buffers, NFR feasibility (LCP/INP, PCI scope, consent gating, multi-brand scale), and operational readiness before SOW sign-off.
- **Commercial / Legal Counsel**: Translates technical assumptions, acceptance criteria, and background/foreground IP clauses into enforceable SOW schedules and MSA exhibits.

## 2. Client-Facing Role Responsibilities

Client-facing pursuit leads shape stakeholder trust, uncover hidden constraints, and align expectations with client decision-makers:

| Agency Client-Facing Role | Primary Responsibilities | Paired Client-Side Counterpart |
| :--- | :--- | :--- |
| **Client Partner / Engagement Partner** | Owns executive relationship, commercial narrative, budget framing, and executive sponsor alignment | **Client Executive Sponsor (VP Digital / CIO / CMO)** |
| **Technical Account Director (TAD)** | Bridges client business outcomes with composable technical roadmap, facilitates executive architecture readouts, and manages multi-vendor expectations | **Client Product Owner / VP Engineering** |
| **Client-Facing Solution Architect** | Leads technical discovery workshops, validates NFRs (traffic peaks, SLAs, compliance regions), and delivers oral RFP defense & PoC demos | **Client Enterprise Architect / Platform Lead** |
| **Security & Privacy Liaison (SME)** | Reviews data residency, PII boundaries, Consent Mode v2 / GDPR / CCPA posture, and SSO/SOC-2 questionnaires | **Client CISO / Privacy Officer** |

## 3. Stage Handoffs & Escalation Paths

Enforce explicit entry/exit gates across every pre-sales transition:

1. **Qualification -> Pursuit Kickoff (Bid/No-Bid Gate)**:
   - *Entry*: Qualified RFP/RFI or inbound discovery request with target budget band and timeline.
   - *Exit*: Bid/No-Bid scorecard signed by Client Partner + Practice Director (`>= 70/100` threshold or documented executive override); Pursuit Lead and Internal SA assigned.
2. **Pursuit Kickoff -> Technical Discovery & Audit**:
   - *Entry*: NDA executed, read-only repo/sandbox/analytics access provisioned, client SMEs scheduled.
   - *Exit*: Technical Discovery Brief, `legacy-scan` debt inventory, integration topology map, and Risk/Assumption Register ratified by Client-Facing SA and Principal Engineers.
3. **Discovery -> Estimation & ARB Gate**:
   - *Entry*: Validated WBS scope, three-point estimates (`O`, `M`, `P`), and target pod composition.
   - *Exit*: **ARB Sign-Off Record** approving architecture, NFRs, contingency reserve, and explicit SOW exclusions. *No fixed-fee or capped-T&M SOW may be issued without ARB approval.*
4. **SOW Execution -> Sales-to-Delivery Handoff**:
   - *Entry*: Countersigned SOW, PO/billing milestone setup, and confirmed Delivery Manager + Engagement Lead.
   - *Exit*: Formal **Sales-to-Delivery Handoff Meeting** transferring RFP compliance matrix, ARB conditions, Risk Register, and client stakeholder map to the Delivery Manager within 5 business days of signature.

**Escalation Paths**:
- *Unresolved client scope ambiguity or unverified third-party APIs*: Escalate from Internal SA -> Technical Account Director -> Client Product Owner as an explicit **Discovery Phase-0 SOW** rather than guessing inside a fixed implementation bid.
- *Margin/contingency below practice floor or unmitigated ARB high-severity risk*: Escalate from ARB Chair + Bid Lead -> Practice Director + Client Partner for commercial repricing or scope reduction prior to proposal submission.

## 4. Concrete Deliverables & Artifacts

| Artifact Name | Producing Role | Receiving Role / Audience | System of Record / Format | Acceptance Gate |
| :--- | :--- | :--- | :--- | :--- |
| **Bid / No-Bid Scorecard** | Bid / Pursuit Lead | Practice Director, Client Partner | CRM / Deal Desk JSON or Sheet | Score meets threshold & staffing availability verified |
| **RFP Compliance & Traceability Matrix** | Bid Lead & Internal SA | Client Procurement, Delivery Lead | Spreadsheet / Markdown table | 100% of mandatory functional & NFR clauses mapped (`Compliant` / `Partial` / `Assumption`) |
| **Technical Discovery & Audit Report** | Principal Engineers & SA | Client Enterprise Architect, Delivery Squad | Markdown / PDF + `legacy-scan --json` | All deprecated SDKs, PII/consent gaps, and integration bottlenecks documented with severity |
| **Three-Point WBS & SOW Assumptions Schedule** | Internal SA & SMEs | ARB, Commercial Counsel, Client Sponsor | Estimation workbook + SOW Exhibit | Explicit `In-Scope`, `Out-of-Scope`, and `Client Dependencies` clauses attached |
| **ARB Decision Record** | ARB Reviewers | Delivery Manager, Practice Director | ADR / Governance Log | Zero unresolved `CRITICAL` findings; conditions logged into delivery RAID |

### Actionable SOW Estimation & ARB Gate Schema

```json
{
  "opportunityId": "OPP-2026-0418",
  "client": "Enterprise Retail Corp",
  "commercialModel": "capped-time-and-materials",
  "arbStatus": "approved-with-conditions",
  "workPackages": [
    {
      "id": "WBS-101",
      "domain": "dxp",
      "title": "Sitecore XM Cloud Content SDK & Preview BFF",
      "optimisticHours": 160,
      "mostLikelyHours": 220,
      "pessimisticHours": 320,
      "pertExpectedHours": 227,
      "riskBufferPct": 15,
      "keyAssumptions": [
        "Client provides XM Cloud environment & GraphQL Edge keys by Sprint 0 Day 3",
        "Legacy JSS components flagged by legacy-scan are rewritten rather than shimmed"
      ]
    }
  ],
  "explicitExclusions": [
    "Non-coding Marketing Operations workflows outside engineering scope (per non-coding-marops-boundary)",
    "Client-side ERP schema refactoring outside documented REST/GraphQL contract"
  ]
}
```

### Discovery Audit Checklist (Engineering Pre-Sales)

- [ ] Run `npx -y modern-dx-guidance@latest legacy-scan <repo> --json` against existing client repositories and triage findings with `keepWhen` / `dropWhen` rules.
- [ ] Inventory all DXP, commerce, CDP, CMP, analytics, and CRM integrations including auth flows, rate limits, and webhook signing mechanisms.
- [ ] Document Core Web Vitals baselines (LCP, INP, CLS), Consent Mode v2 / `Sec-GPC` compliance posture, and PCI DSS checkout boundaries.
- [ ] Separate **Phase 0 Discovery** dependencies from **Phase 1 Build** deliverables when client APIs or content models are undefined.
- [ ] Obtain independent ARB sign-off and transfer all conditions into the Delivery RAID log before Sprint 1.

## Anti-Patterns to Avoid

- **Estimating without code or sandbox inspection**: Bidding fixed-price modernization solely from an RFP PDF without running `legacy-scan` or inspecting current CMS/commerce schemas causes 2x–4x effort overruns.
- **Letting sales commitments bypass the ARB**: Promising custom SLAs, multi-region active-active failover, or unvetted vendor integrations before Solution Architecture Review creates unpriceable delivery liabilities.
- **Ambiguous SOW exclusions**: Leaving third-party data migration, content authoring, UAT test-data creation, or non-coding MarOps tasks unaddressed invites continuous scope creep.
