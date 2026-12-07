---
name: agency-consulting-operations
description: Agency consulting lifecycle skill for digital experience and commerce practices covering behind-the-scenes internal and client-facing roles across pre-sales, RFPs, technical discovery/audits, SOW estimation, and Solution Architecture Review Board (ARB) gates; delivery operations, engagement governance, QA/release management, cutover, client onboarding/enablement, and managed services; and internal practice operations including staffing/utilization, reusable accelerators/IP governance, knowledge management, and partner co-sell/certifications. Trigger when structuring consulting pursuits, delivery governance, release gates, or practice operations. DO NOT trigger for paid media buying, campaign calendars, email creative/copywriting, or social media tooling.
---

# Agency Consulting Operations

Use this skill when structuring, auditing, or executing behind-the-scenes and client-facing consulting operations across composable DXP, enterprise commerce, and engineering-facing Martech engagements.

## Core Consulting Lifecycle Principles

1. **Explicit internal vs. client-facing role separation**: Pair every client-facing role (Engagement Partner, Technical Account Director, Engagement Lead, Client-Facing Architect, Training Lead, Technical Account Manager) with accountable behind-the-scenes internal roles (Bid/Pursuit Lead, Solution Architect, Principal Engineer, Delivery Manager, QA Lead, Release Engineer, Resource Manager, Accelerator Maintainer, Partner Alliance Manager) and client-side counterparts.
2. **Stage-gate handoffs with verifiable entry/exit criteria**: Never transition an opportunity from pre-sales to delivery, from development to production cutover, or from hypercare to managed services on verbal assurances alone. Require signed Architecture Review Board (ARB) decisions, baseline WBS/SOW assumptions, RAID/change-request controls, and automated release gates.
3. **Artifact-backed governance & traceability**: Anchor every lifecycle stage to concrete systems of record—RFP compliance matrices, `legacy-scan` audit findings, three-point WBS estimation sheets, RACI matrices, runbooks, SLA/SLO dashboards, and sanitized engagement retrospectives.
4. **Productized IP & practice feedback loops**: Feed field learnings back into reusable starters, CI/CD blueprints, and `modern-dx-guidance` rule/guide extensions while enforcing strict SOW boundaries between agency background IP and client-owned foreground IP.

## Reference Guides

Read the relevant reference playbook in full before structuring an agency pursuit, delivery program, or practice operation:

- [Pre-Sales, Technical Discovery & SOW Estimation](references/presales-discovery-and-sows.md) — Opportunity qualification (bid/no-bid), RFP/RFI requirement decomposition & traceability matrices, structured technical discovery & `legacy-scan` platform audits, bottom-up WBS/three-point SOW estimation, and internal Solution Architecture Review Board (ARB) sign-off.
- [Delivery Operations, Release Management & Managed Services](references/delivery-ops-release-and-managed-services.md) — Multi-squad delivery cadence, RAID & change-request (CR) scope control, burn-rate/margin telemetry, QA pyramid & UAT triage SLAs, production cutover & hypercare runbooks, client onboarding/enablement, and L1/L2/L3 managed services retainers.
- [Practice Operations, Accelerators & Partner Co-Sell](references/practice-ops-accelerators-and-partners.md) — Weighted-pipeline capacity & utilization planning, onshore/nearshore pod composition, inner-source accelerator maintenance, background vs. foreground IP licensing clauses, knowledge management retrospectives, and vendor partner co-sell & certification governance.

## Companion Full-Corpus CLI

If `modern-dx-guidance` is installed, browse and retrieve the full consulting-lifecycle corpus via:

```sh
npx -y modern-dx-guidance@latest list -c agency-presales
npx -y modern-dx-guidance@latest list -c agency-delivery
npx -y modern-dx-guidance@latest list -c agency-practice
npx -y modern-dx-guidance@latest retrieve "agency-presales,delivery-operations-and-engagement-governance,agency-practice"
```

On Windows PowerShell use `npx.cmd`; in pnpm workspaces use `pnpx`; in air-gapped environments use `npx --offline` or run `node <installed-skill-dir>/modern-dx.mjs ...` (for example, `node <installed-skill-dir>/modern-dx.mjs search "sow estimation architecture review"`).

## Scope Exclusions

**DO NOT trigger / Out of scope**: Non-coding Marketing Operations (paid media buying, campaign calendars, email creative/copywriting, or social media scheduling/tooling).
