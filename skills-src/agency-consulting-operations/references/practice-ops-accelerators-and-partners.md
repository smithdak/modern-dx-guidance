# Practice Operations, Accelerators & Partner Co-Sell

Behind every successful client engagement is an internal consulting practice engine managing talent utilization, reusable engineering accelerators, intellectual property boundaries, institutional knowledge, and technology partner alliances. This playbook defines the internal and client-facing roles that scale a multi-vendor DXP and commerce practice sustainably.

## 1. Internal Role Responsibilities

Practice operations roles ensure the agency has the right certified talent, battle-tested accelerators, and vendor alignment before pursuits ever kick off:

- **Practice Director / VP of Delivery**: Balances aggregate billable utilization targets (typically 75%–82% for delivery roles) against non-billable R&D, accelerator engineering, and certification investments; approves practice OKRs and hiring triggers.
- **Resource & Capacity Manager**: Maintains the skills/certification matrix across squads, forecasts weighted-pipeline demand 60–90 days ahead, constructs balanced onshore/nearshore delivery pods, and orchestrates controlled roll-on/roll-off transitions.
- **Accelerator & Platform IP Maintainer**: Owns inner-source starter kits (Next.js DXP/commerce scaffolds, Terraform/CI templates, `modern-dx-guidance` rule/guide extensions), reviews PRs from field teams, enforces semantic versioning (`semver`), and patches security vulnerabilities across starters.
- **Knowledge Management (KM) Steward / Capability Guild Lead**: Curates sanitized post-engagement retrospectives, reference architectures, and architecture decision records (ADRs); removes client PII/secrets before publishing internal playbooks.
- **Partner Alliance Manager**: Manages strategic vendor relationships (Sitecore, Optimizely, Shopify, commercetools, Adobe, Vercel), tracks partner tier certification quotas, registers co-sell opportunities in partner portals, and secures Market Development Funds (MDF) for PoCs and joint enablement.

## 2. Client-Facing Role Responsibilities

While practice operations run internally, several practice-backed capabilities surface directly to clients during pursuits, onboarding, and executive business reviews:

| Agency Client-Facing Role | Primary Responsibilities | Paired Client-Side Counterpart |
| :--- | :--- | :--- |
| **Client Partner / Account Executive** | Positions agency accelerators transparently (reducing time-to-value while clarifying background IP licensing) and coordinates joint vendor-agency executive briefings | **Client Procurement / Vendor Management & Executive Sponsor** |
| **Principal Architect (Guild Representative)** | Presents reference architectures and sanitized case studies, adapts accelerator templates to client standards, and guides client platform vendor selection | **Client Enterprise Architecture Board / CTO** |
| **Partner Co-Sell Executive / Alliance Lead** | Aligns vendor account executives, solution engineers, and MDF-funded Proof-of-Value workshops with client licensing renewals or platform migrations | **Client Procurement / Vendor Account Liaison** |
| **Delivery Lead (Enablement & KT)** | Transitions client engineering teams onto accelerator-derived codebases with full documentation and zero proprietary vendor lock-in on foreground deliverables | **Client Internal Engineering Lead** |

## 3. Stage Handoffs & Escalation Paths

Connect pipeline demand, active delivery learnings, and partner programs in a closed operational loop:

1. **Weighted Pipeline -> Capacity Allocation & Bench Enablement**:
   - *Entry*: Opportunity reaches `>= 50%` win probability in CRM with target pod roles from Pre-Sales WBS.
   - *Exit*: Resource Manager soft-books named Principal/Tech Lead + core pod or schedules bench upskilling/certifications; hiring requisitions triggered if gap `> 30` days.
2. **Active Delivery -> Accelerator Harvest & Inner-Source Contribution**:
   - *Entry*: Engagement solves a repeatable platform pattern (e.g., Sitecore XM Cloud Content SDK middleware, commercetools Checkout BFF, Consent Mode v2 test harness).
   - *Exit*: Tech Lead strips all client-specific branding/logic, submits PR to internal accelerator repo; Accelerator Maintainer reviews tests/licenses and cuts a `semver` release.
3. **Engagement Closeout -> Sanitized Knowledge Capture**:
   - *Entry*: Launch + Hypercare complete; delivery team conducts internal retrospective.
   - *Exit*: KM Steward verifies zero client PII/secrets/proprietary metrics, publishes sanitized Architecture Case Study & Estimation Calibration (planned vs. actual WBS hours) to practice repository.
4. **Opportunity Qualification -> Partner Co-Sell Registration**:
   - *Entry*: Qualified net-new license or migration pursuit involving strategic vendor.
   - *Exit*: Partner Alliance Manager logs deal registration before deadline, pairs agency SA with vendor SE, and records certification/specialization credits upon close.

**Escalation Paths**:
- *Critical skill bottleneck or overlapping roll-offs threatening launch*: Resource Manager + Delivery Manager escalate to Practice Director within 48 hours to authorize cross-practice borrowing, vetted contractor augmentation, or staggered milestone sequencing.
- *Dispute over Background IP vs. Client Foreground IP*: Tech Lead + Accelerator Maintainer escalate to Practice Director + Commercial Counsel prior to SOW signature or code delivery so license grants are explicitly documented.

## 4. Concrete Deliverables & Artifacts

| Artifact Name | Producing Role | Receiving Role / Audience | System of Record / Format | Acceptance Gate |
| :--- | :--- | :--- | :--- | :--- |
| **60/90-Day Capacity & Utilization Forecast** | Resource Manager | Practice Director, Bid Leads | PSA / Resource Planning Tool | Every `>= 50%` pipeline pursuit mapped to named or planned roles |
| **Role & Certification Matrix** | Resource & Partner Alliance Managers | Practice Leadership, Vendor Portals | Skills Registry | Partner specialization quotas audited quarterly with renewal dates |
| **Versioned Accelerator Starter Kit** | Accelerator Maintainer | Delivery Squads, Pre-Sales SAs | Internal Git (`semver` + CI) | Passes automated tests, license audit, and `legacy-scan` clean baseline |
| **Background vs. Foreground IP Schedule** | Commercial Counsel & Accelerator Maintainer | Client Procurement, Delivery Tech Lead | SOW IP Exhibit | Clear boundary between pre-existing agency IP (licensed) and custom client code (assigned) |
| **Sanitized Retrospective & Estimation Calibration** | Delivery Manager & KM Steward | Practice Guilds, Bid Leads | Internal Knowledge Base | Actual vs. estimated WBS hours recorded; zero client confidential data |

### Actionable Accelerator & IP Governance Policy Template

```json
{
  "acceleratorId": "acc-dxp-nextjs-starter",
  "version": "2.4.0",
  "ownerRole": "Accelerator Maintainer",
  "ipClassification": {
    "backgroundIp": {
      "scope": "Generic CI/CD workflows, OTel logger helpers, Consent Mode v2 baseline harness",
      "clientLicense": "Perpetual, non-exclusive, worldwide license for client internal & storefront use"
    },
    "foregroundIp": {
      "scope": "Client design system, custom domain models, ERP/OMS mappers, client-specific integrations",
      "ownership": "Assigned to Client upon milestone payment per MSA"
    }
  },
  "innerSourceGates": [
    "Zero client names, hostnames, API keys, or proprietary business rules in commit history",
    "Passes TypeScript strict mode, unit tests, and modern-dx-guidance legacy-scan",
    "Includes upgrade CHANGELOG.md and verified platform SDK version matrix"
  ]
}
```

### Practice Operations Verification Checklist

- [ ] Weighted pipeline (`>= 50%`) is reconciled weekly with Resource Management capacity and bench certification plans.
- [ ] Every SOW leveraging internal starters explicitly distinguishes **Background IP** (agency-owned, licensed to client) from **Foreground IP** (custom client deliverables).
- [ ] Inner-source contributions from client projects undergo automated secret scanning and manual sanitization before merging into shared accelerators.
- [ ] Partner deal registrations and vendor certification expirations are tracked on a shared calendar with 60-day renewal alerts.
- [ ] Closed engagements feed actual vs. estimated WBS hours back to Pre-Sales calibration baselines.

## Anti-Patterns to Avoid

- **Over-optimizing utilization above 90%**: Running every senior architect and delivery engineer at >90% billable leaves zero capacity for pre-sales discovery, ARB reviews, certification renewals, or accelerator maintenance—causing burnout and quality erosion.
- **Copy-pasting client repos as "accelerators"**: Forking a previous client's repository directly into a new client project leaks confidential schemas, brittle workarounds, and unclear IP ownership.
- **Ignoring partner deal-registration windows**: Failing to register co-sell pursuits early forfeits vendor SE support, MDF funding, and partner tier specialization credits.
