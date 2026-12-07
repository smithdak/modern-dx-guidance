# Delivery Operations, Release Management & Managed Services

Once an SOW is signed, consulting delivery succeeds or fails on operational rigor: predictable multi-squad governance, disciplined change control, automated QA and cutover gates, structured client enablement, and SLA-backed managed services. This playbook details internal and client-facing roles from Day-1 kickoff through steady-state operations.

## 1. Internal Role Responsibilities

Behind-the-scenes delivery specialists maintain velocity, code quality, commercial health, and production reliability:

- **Delivery Manager / Program Operations Lead**: Runs sprint/program cadence, tracks burn rate vs. Earned Value and gross margin, maintains the RAID (Risks, Assumptions, Issues, Dependencies) log, authors Change Requests (CRs), and flags utilization or scope drift early.
- **Tech Lead / Engineering Lead**: Enforces repository contracts (`CODEOWNERS`, Zod/OpenAPI schemas, `.mdgrc` delivery profiles), unblocks cross-squad integration dependencies (DXP, commerce, Martech, ERP), and signs off on architectural PRs.
- **QA & Test Automation Lead**: Designs the multi-squad test pyramid (unit, contract, Playwright/Cypress E2E, consent-gating assertions, WCAG 2.2 AA accessibility scans, load tests), manages defect triage SLAs, and coordinates UAT readiness.
- **Release / DevOps Engineer**: Owns CI/CD pipelines, preview-to-production artifact promotion, environment secret isolation, Infrastructure-as-Code (Terraform/Vercel/Cloudflare), production cutover runbooks, DNS/CDN TTL lowering, and rollback automation.
- **Managed Services Lead (L1/L2/L3 Ops)**: Governs post-hypercare retainers, runs on-call incident rotations, monitors OpenTelemetry SLOs/error budgets, schedules dependency/CVE patching, and manages quarterly platform health and optimization backlogs.

## 2. Client-Facing Role Responsibilities

Client-facing delivery leads keep client stakeholders informed, accountable for client-owned dependencies, and confident through launch and operations:

| Agency Client-Facing Role | Primary Responsibilities | Paired Client-Side Counterpart |
| :--- | :--- | :--- |
| **Engagement Lead / Scrum-of-Scrums Lead** | Facilitates weekly status & steering committees, drives client dependency resolution, presents burn/forecast reports, and negotiates Change Requests | **Client Product Owner / Program Manager** |
| **Client-Facing Lead Architect** | Leads bi-weekly architecture syncs, aligns client security/enterprise teams on integration contracts, and chairs Go/No-Go technical readiness reviews | **Client Enterprise Architect / IT Director** |
| **Training & Enablement Lead** | Designs and delivers CMS editorial, commerce catalog/merchandising admin, and analytics dashboard training plus recorded runbooks | **Client Content Ops Lead / Commerce Operations Manager** |
| **Technical Account Manager (TAM — Managed Services)** | Owns SLA reporting, monthly service reviews, incident post-mortem readouts, and quarterly continuous-improvement roadmap prioritization | **Client IT Operations Owner / Digital Product Lead** |

## 3. Stage Handoffs & Escalation Paths

Enforce measurable stage transitions across delivery, launch, and steady-state support:

1. **Sales-to-Delivery -> Sprint 0 / Foundation Ready**:
   - *Entry*: Signed SOW, ARB conditions, initial staffing plan.
   - *Exit*: Repo scaffolding, CI/CD release gates, `.mdgrc` policy, sandbox credentials, and initial RAID log validated by Tech Lead + Delivery Manager + Client PO.
2. **Feature Sprints -> Code Freeze & UAT Entry**:
   - *Entry*: All P0/P1 epics merged, automated contract/consent/accessibility gates green in staging.
   - *Exit*: Staging release candidate signed off by QA Lead; UAT test scripts and defect-triage SLAs active with Client UAT Lead.
3. **UAT Sign-Off -> Production Cutover & Hypercare**:
   - *Entry*: Zero open `Sev-1`/`Sev-2` defects, client UAT sign-off certificate, Go/No-Go checklist passed by Release Engineer + Client IT Owner.
   - *Exit*: Production DNS/CDN cutover verified, synthetic checkout/consent/preview smoke tests green, 2–4 week Hypercare war-room active.
4. **Hypercare Exit -> Managed Services Steady State**:
   - *Entry*: 14+ consecutive days within error-budget SLOs, zero open launch blockers, client enablement workshops completed.
   - *Exit*: Signed **Operational Handover & KT Acceptance**, L1/L2/L3 runbooks, alerting routes, and SLA retainer schedule active under Managed Services Lead + TAM.

**Escalation Paths**:
- *Client dependency delay (missing API keys, delayed UAT sign-off)*: Delivery Manager logs RAID blocker -> Engagement Lead issues 48-hour warning to Client PO -> Client Partner escalates schedule/burn impact to Client Executive Sponsor with formal CR options.
- *Production Sev-1 incident (checkout failure, PII leak, outage)*: Automated alert pages On-Call Release/L3 Engineer (`<= 15 min` ack) -> Managed Services Lead opens incident bridge -> TAM notifies Client IT Ops Owner within SLA (`<= 30 min`) and delivers blameless RCA within 48 hours.

## 4. Concrete Deliverables & Artifacts

| Artifact Name | Producing Role | Receiving Role / Audience | System of Record / Format | Acceptance Gate |
| :--- | :--- | :--- | :--- | :--- |
| **RAID Log & Weekly Status / Burn Report** | Delivery Manager | Engagement Lead, Client PO, Practice Director | Jira/Linear + Status Deck | Updated weekly with EAC (Estimate at Completion) variance `< 5%` unexplained |
| **Change Request (CR) Impact Package** | Delivery Manager & Tech Lead | Engagement Lead, Client Sponsor | Signed CR Addendum | Includes WBS delta, timeline impact, and revised milestone schedule |
| **QA Test Strategy & UAT Sign-Off Certificate** | QA Lead | Client UAT Lead, Release Engineer | Test management / Markdown | 100% P0 journeys passing; zero open `Sev-1`/`Sev-2` bugs |
| **Production Cutover & Rollback Runbook** | Release Engineer | Tech Lead, Client IT Ops, On-Call Squad | Versioned Git Runbook | Timed dry-run executed in staging; rollback tested `< 15 min` |
| **Client Enablement Kit & KT Sign-Off** | Training & Enablement Lead | Client Content/Commerce Ops, Managed Services | Video + Markdown Playbooks | Authoring, preview, revalidation, and order-ops drills completed |
| **Managed Services SLA / SLO Monthly Pack** | Managed Services Lead & TAM | Client IT Ops Owner, Executive Sponsor | Observability Dashboard + PDF | Incident MTTR, uptime, CVE patch status, and retainer hours reconciled |

### Actionable Release Gate & Cutover Checklist

```yaml
# release-cutover-gate.yml (Operational Template)
stage: production-cutover
approversRequired:
  internal: [tech-lead, qa-lead, release-engineer, delivery-manager]
  client: [client-product-owner, client-it-ops-owner]
automatedPreChecks:
  - name: contracts-and-typecheck
    command: "npm run typecheck && npm run contracts:verify"
  - name: legacy-pattern-audit
    command: "npx -y modern-dx-guidance@latest legacy-scan ./src --json"
  - name: consent-and-cwv-budget
    thresholds:
      lcpMs: 2500
      inpMs: 200
      defaultConsentState: denied
cutoverSequence:
  - step: Lower edge DNS TTL to 60s (T-24h)
  - step: Freeze CMS schema & production content migrations (T-2h)
  - step: Promote immutable staging build artifact & verify healthchecks (T-30m)
  - step: Flip CDN/DNS origin & purge surrogate keys (T-0)
  - step: Run synthetic checkout, preview handshake, sGTM & Sec-GPC smoke suite (T+10m)
rollbackTrigger: "5xx rate > 1% for 3 consecutive minutes OR checkout/preview smoke failure"
```

### Managed Services Tiering Matrix

| Tier | Scope & Response Target | Owning Role | Typical Trigger |
| :--- | :--- | :--- | :--- |
| **L1 Service Desk** | Incident intake, CMS/commerce admin how-to, alert triage (`<= 15m` Sev-1) | Service Desk / TAM | Client authoring questions, monitoring alerts |
| **L2 Application Ops** | Environment config, webhook replay, cache purge, dependency minor updates | Managed Services Engineers | Stuck CRM/order queues, CDN cache anomalies |
| **L3 Core Engineering** | Code hotfixes, SDK upgrades, security CVE patches, root-cause remediation | Principal / Core Squad | Application regressions, breaking vendor API changes |

## Anti-Patterns to Avoid

- **Informal scope absorption**: Accepting "small" client requests via Slack without Delivery Manager CR logging erodes margin and pushes critical QA/cutover work into crunch.
- **Skipping dry-run cutovers**: Executing DNS flips, redirect rules, or data migrations for the first time on launch night leads to prolonged outages.
- **Throwing code over the wall to Managed Services**: Transitioning from project delivery to support without 2+ weeks of shadowing, runbooks, and client KT produces high L3 escalations and SLA breaches.
