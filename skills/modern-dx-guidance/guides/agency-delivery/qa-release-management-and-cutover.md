# QA, Release Management, and Production Cutover

Launching or migrating an enterprise composable DXP and commerce platform requires coordinating automated quality gates, client User Acceptance Testing (UAT), content freeze windows, DNS/CDN traffic cutovers, and post-launch hypercare across multiple squads. In production enterprise agency programs, launch failures rarely stem from unit logic alone—they happen when cache revalidation webhooks misfire under load, consent defaults leak tracking scripts, `hreflang` redirects loop, or rollback procedures remain untested. This guide establishes an end-to-end QA, release engineering, and zero-downtime cutover pattern.

## When to Use

- Defining the testing pyramid, staging parity, and UAT defect triage SLAs for a multi-squad DXP or headless commerce program.
- Enforcing automated CI/CD release gates covering functional E2E flows, WCAG 2.2 AA accessibility, Core Web Vitals budgets, and `google-consent-mode-v2` (via `npx -y modern-dx-guidance@latest retrieve "google-consent-mode-v2"`) compliance.
- Planning a production cutover, replatforming DNS/CDN migration, or zero-downtime blue/green edge rollout.
- Establishing the 14-to-30-day post-launch hypercare war room before transitioning to `client-onboarding-enablement-and-managed-services` (via `npx -y modern-dx-guidance@latest retrieve "client-onboarding-enablement-and-managed-services"`).

## Recommended Architecture & Implementation

Treat quality verification and cutover orchestration as version-controlled engineering artifacts tied directly to release candidates and observable production SLOs.

### Internal Role Responsibilities

- **QA Lead / Test Architect:** Owns the multi-squad test strategy (unit, contract, Playwright E2E, visual regression, WCAG 2.2 AA `axe-core` sweeps, and k6 load tests), staging test-data seeding, and daily defect burndown metrics during UAT.
- **Release Manager / DevOps Lead:** Owns release branch/tag promotion, immutable artifact builds (`preview` → `staging` → `production`), secrets rotation verification, DNS/TLS cutover execution, and automated rollback triggers.
- **Performance & Accessibility Engineer:** Enforces Lighthouse/Web Vitals CI budgets (`LCP <= 2.5s`, `INP <= 200ms`, `CLS <= 0.1`), third-party script weight caps, and assistive-technology validation across key templates (PDP, cart, checkout, search, editorial landing pages).
- **Squad Tech Leads (CMS, Commerce, Martech):** Triage incoming P1/P2 defects within SLA, author hotfix PRs with regression tests, verify cache-tag revalidation (`dxp-preview-and-revalidation` (via `npx -y modern-dx-guidance@latest retrieve "dxp-preview-and-revalidation"`)), and certify webhook idempotency under synthetic load.
- **Observability / On-Call Lead:** Configures OpenTelemetry dashboards, synthetic uptime probes, 5xx/latency burn-rate alerts, and log PII redaction checks prior to launch readiness sign-off.

### Client-Facing Role Responsibilities

- **Agency Engagement Lead / Cutover Commander ↔ Client Product Owner & Launch Director:** Facilitates daily UAT triage calls, chairs the Go/No-Go Readiness Review 48 hours before launch, owns the minute-by-minute cutover bridge, and authorizes hypercare exit.
- **Agency QA Lead ↔ Client UAT Lead:** Onboards client business testers into Jira/TestRail, enforces reproducible defect-reporting standards (URL, locale, tenant, correlation ID, screenshot), and tracks UAT sign-off by business journey.
- **Agency Release Engineer ↔ Client IT / Network / DNS Administrator:** Coordinates TTL lowering (`60s`) 48 hours ahead of launch, validates CDN/WAF rules, verifies SPF/DKIM/DMARC transactional email records, and executes production DNS CNAME/ALIAS updates.
- **Agency Privacy/Martech Engineer ↔ Client Privacy & Compliance Officer:** Demonstrates pre-consent network audits confirming `privacy` (via `npx -y modern-dx-guidance@latest retrieve "privacy"`) and `cmp-tcf-gpp-implementation` (via `npx -y modern-dx-guidance@latest retrieve "cmp-tcf-gpp-implementation"`) enforcement prior to Go/No-Go approval.

### Stage Handoffs & Escalation Paths

1. **System Integration Testing (SIT) to UAT Entry Gate:** All automated CI checks pass on the release candidate; zero open Severity 1 (`P1`) or Severity 2 (`P2`) defects exist; UAT test accounts, payment sandbox cards, and seeded CMS/catalog content are verified. **Handoff:** QA Lead signs UAT Readiness Checklist and releases staging build to Client UAT Lead.
2. **UAT Defect Triage & SLA Escalation:**
   - **P1 (Blocker — checkout down, auth broken, PII leak, site crash):** `15-minute` acknowledgment, `4-hour` fix/mitigation target, continuous engineering bridge; immediately escalates to Engagement Lead + Tech Lead.
   - **P2 (Critical — major feature degraded without workaround):** `2-hour` triage, `24-hour` fix in next staging deployment; escalates to Delivery Manager if unresolved at `24h`.
   - **P3/P4 (Minor / Cosmetic):** Triaged into pre-launch polish or deferred by mutual agreement with Client PO into a documented post-launch backlog item (`Post-Launch Day-2`) so launch dates are protected.
3. **UAT Exit to Go/No-Go Production Cutover Gate:** Client PO signs UAT Acceptance across all Tier-1 journeys; Client IT confirms DNS TTL reduction and WAF allowlists; Rollback dry-run validated. **Escalation:** Any unresolved P1 or unmitigated P2 triggers automatic `NO-GO` escalation to Client Executive Sponsor and Agency Engagement Partner.
4. **Cutover to Hypercare to Steady State:** Following DNS flip and smoke verification (`T+0` to `T+4h`), the program enters a 14-day Hypercare window with twice-daily telemetry reviews before formal exit handoff to Managed Services (`client-onboarding-enablement-and-managed-services` (via `npx -y modern-dx-guidance@latest retrieve "client-onboarding-enablement-and-managed-services"`)).

### Concrete Deliverables & Artifacts

| Artifact Name | Producing Role | Receiving Role / Audience | System of Record / Format | Acceptance Gate |
| :--- | :--- | :--- | :--- | :--- |
| **Master QA Strategy & Traceability Matrix** | QA Lead | Tech Leads & Client UAT Lead | Repo (`docs/qa/test-strategy.md`) + TestRail | Maps every SOW journey to automated + UAT checks |
| **Automated Release Gate Pipeline** | Release Manager | All Engineering Squads | `.github/workflows/release-candidate.yml` | Zero P1/P2 failures, CWV & `axe-core` budgets green |
| **UAT Sign-Off & Deferred Defect Ledger** | Agency QA Lead & Client UAT Lead | Engagement Lead & Client PO | Jira Filter + Signed Sign-Off Doc | 0 open P1s, 0 unwaived P2s, Day-2 backlog agreed |
| **Production Cutover & Rollback Runbook** | Release Manager & Cutover Commander | Client IT/DNS Team & On-Call Engineers | Timestamped Markdown/Runbook Table | Dry-run rehearsed in staging; rollback `< 15 min` |
| **Hypercare Exit Report** | On-Call Lead & Delivery Manager | Client PO & Managed Services Lead | Telemetry Summary + Incident Log | 72h zero P1 incidents; SLOs met continuously |

Enforce automated pre-release quality gates in CI before any candidate tag can promote to production:

```yaml
# .github/workflows/release-candidate.yml
name: Production Release Candidate Gates
on:
  push:
    tags: ["rc-*"]

jobs:
  qa-and-compliance-gates:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: "npm"
      - run: npm ci
      - run: npm run typecheck && npm run build
      # 1. Functional E2E & Consent Default Enforcement (EEA/US-CA)
      - run: npx playwright test tests/e2e/checkout.spec.ts tests/e2e/consent-defaults.spec.ts
      # 2. WCAG 2.2 AA Automated Accessibility Sweep
      - run: npx playwright test tests/a11y/wcag-sweep.spec.ts
      # 3. Core Web Vitals & JS Bundle Budget Gate (LCP <= 2.5s, INP <= 200ms, CLS <= 0.1)
      - run: npx lhci autorun --config=./lighthouserc.json
```

Pair automated CI gates with a machine-readable Go/No-Go Cutover Runbook schema and timed rollback triggers:

```typescript
// src/release/cutover-checklist.ts
export interface CutoverStep {
  sequence: number;
  windowOffsetMinutes: number; // relative to T-0 DNS flip
  phase: "FREEZE" | "PRE_FLIGHT" | "CUTOVER" | "SMOKE_VERIFY" | "ROLLBACK_TRIGGER";
  ownerRole: "RELEASE_ENGINEER" | "CLIENT_IT_DNS" | "QA_LEAD" | "CMS_AUTHOR_LEAD" | "ON_CALL_LEAD";
  action: string;
  verificationCommandOrCheck: string;
  rollbackTriggerCondition?: string;
}

export const ENTERPRISE_CUTOVER_SEQUENCE: readonly CutoverStep[] = [
  {
    sequence: 1,
    windowOffsetMinutes: -2880, // T-48h
    phase: "FREEZE",
    ownerRole: "CLIENT_IT_DNS",
    action: "Lower production DNS TTL for apex and www records to 60 seconds.",
    verificationCommandOrCheck: "dig +nocmd www.example.com A +noall +answer",
  },
  {
    sequence: 2,
    windowOffsetMinutes: -240, // T-4h
    phase: "FREEZE",
    ownerRole: "CMS_AUTHOR_LEAD",
    action: "Enforce CMS content freeze and trigger final incremental publish + sitemap regeneration.",
    verificationCommandOrCheck: "Verify /sitemap.xml 200 OK and latest publish webhook ACK in logs.",
  },
  {
    sequence: 3,
    windowOffsetMinutes: -60, // T-1h
    phase: "PRE_FLIGHT",
    ownerRole: "RELEASE_ENGINEER",
    action: "Confirm production env secrets, revalidation tokens, and edge middleware tenant registry.",
    verificationCommandOrCheck: "curl -sI https://preview-prod.example.com/api/healthz -> 200 OK",
  },
  {
    sequence: 4,
    windowOffsetMinutes: 0, // T-0
    phase: "CUTOVER",
    ownerRole: "CLIENT_IT_DNS",
    action: "Switch production CNAME/ALIAS to target Vercel/Cloudflare production edge endpoint.",
    verificationCommandOrCheck: "Verify TLS certificate chain and X-Vercel-Id / CF-Ray headers.",
    rollbackTriggerCondition: "TLS handshake failure or >2% 5xx rate persisting >5 minutes.",
  },
  {
    sequence: 5,
    windowOffsetMinutes: 15, // T+15m
    phase: "SMOKE_VERIFY",
    ownerRole: "QA_LEAD",
    action: "Execute read-only + canary checkout, consent-default, and canonical/hreflang smoke suite.",
    verificationCommandOrCheck: "Playwright @prod-smoke passes 100%; zero unauthorized pre-consent cookies.",
    rollbackTriggerCondition: "Any P1 checkout, auth, or consent-leak failure unmitigated at T+30m.",
  },
  {
    sequence: 6,
    windowOffsetMinutes: 30, // T+30m
    phase: "ROLLBACK_TRIGGER",
    ownerRole: "ON_CALL_LEAD",
    action: "Evaluate 5xx error budget, BFF circuit-breaker state, and order webhook delivery rate.",
    verificationCommandOrCheck: "Error rate < 0.5%, p95 SSR latency < 600ms, order queue lag = 0.",
    rollbackTriggerCondition: "Invoke DNS revert to legacy origin or LaunchDarkly feature kill switch.",
  },
];
```

## Anti-Patterns & Deprecated Approaches

- **Testing Only in Local Mocks Until Week Before Launch:** Deferring end-to-end integration tests with real ERP, payment, tax, and CMS webhook sandboxes until late UAT surfaces blocking vendor defects when schedule buffer is exhausted.
- **Unscoped "Open Season" UAT Without Triage Rules:** Letting dozens of client reviewers log subjective design tweaks or new feature requests as `P1` blockers stalls engineering teams and turns launch week into uncontrolled rework.
- **High DNS TTLs During Replatforming Cutover:** Forgetting to lower `24-hour` or `1-hour` DNS TTLs 48 hours prior to cutover strands split-brain traffic across legacy and new platforms for hours if a rollback becomes necessary.
- **Skipping SEO Redirect & Consent Regression Sweeps:** Failing to validate legacy 301 redirect maps (`sitemaps-robots-hreflang-canonicals` (via `npx -y modern-dx-guidance@latest retrieve "sitemaps-robots-hreflang-canonicals"`)) and pre-consent network blocking before DNS flip causes immediate organic traffic drops and GDPR/CCPA exposure.

## Enterprise & Multi-Team Delivery Considerations

- **Feature-Flagged Dark Launches:** Decouple deployment from commercial launch using `launchdarkly-feature-flags` (via `npx -y modern-dx-guidance@latest retrieve "launchdarkly-feature-flags"`) or `edge-zero-flicker-experimentation` (via `npx -y modern-dx-guidance@latest retrieve "edge-zero-flicker-experimentation"`) so high-risk checkout or personalization modules can be validated in production by internal allowlisted users before 100% traffic exposure.
- **Synthetic Canary & Multi-Region Smoke Suites:** On multi-locale storefronts, run synthetic Playwright checks per region/currency (e.g., `en-us`, `de-de`, `fr-ca`) verifying tax calculation, payment methods, and locale cookie behavior immediately after cutover.
- **Load & Failover Chaos Rehearsals:** Execute k6 traffic tests at `2–3x` expected peak concurrency (e.g., seasonal promotions) and verify that BFF circuit breakers degrade gracefully when downstream ERP pricing or inventory APIs throttle.
- **Rollback Boundary for Irreversible Data Migrations:** When cutover involves schema migrations or customer/order data synchronization, enforce expand-and-contract database migrations and dual-write or replayable event queues so application rollback never corrupts persisted order state.
- **AI-Assisted Delivery & Eval Gates:** When squads ship coding-agent-assisted changes or automated skill packs, enforce deterministic eval calibration, SARIF static checks, and read-only challenger verification via `agent-evals-and-multi-agent-guardrails` (via `npx -y modern-dx-guidance@latest retrieve "agent-evals-and-multi-agent-guardrails"`).

## Verification Checklist

- [ ] CI enforces Playwright E2E, `axe-core` WCAG 2.2 AA, Core Web Vitals (`LCP <= 2.5s`, `INP <= 200ms`, `CLS <= 0.1`), and consent-default tests on every release candidate tag.
- [ ] Staging mirrors production topology, WAF rules, and CDN cache-key partitioning with isolated sandbox credentials.
- [ ] UAT defect SLAs (`P1` 15m/4h, `P2` 2h/24h) and explicit Go/No-Go criteria are agreed in writing with the Client UAT Lead and Product Owner.
- [ ] Cutover runbook includes DNS TTL reduction (`T-48h`), CMS freeze window, legacy 301 redirect verification, and a rehearsed `< 15 minute` rollback procedure.
- [ ] Hypercare war room dashboards monitor 5xx error rate, BFF circuit-breaker trips, checkout conversion telemetry, and revalidation webhook lag continuously for 14 days post-launch.
