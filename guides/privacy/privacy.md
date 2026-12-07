---
name: privacy
description: Implement default-deny tag gating, server-side consent propagation, cross-subdomain persistence, and DSAR deletion orchestration across DXP, CDP, and CRM stacks.
category: privacy
guide-type: discipline
platforms:
  - onetrust
  - cookiebot
  - usercentrics
  - sgtm
standards:
  - gdpr
  - ccpa-cpra
  - google-consent-mode-v2
  - iab-tcf-v2-2
  - iab-gpp
  - gpc
previewFeature: false
last-verified: "2026-12"
---

# Privacy Engineering & Consent Enforcement Architecture

Privacy engineering in modern composable digital experience stacks requires deterministic technical enforcement at every boundary—browser, edge middleware, server-side tag container, CDP, and CRM—rather than relying solely on UI banners. Default-deny initialization, immutable consent receipts, and automated deletion workflows ensure legal compliance without degrading Core Web Vitals or breaking downstream telemetry.

## When to Use

- Architecting consent and privacy controls across a multi-brand, multi-locale composable DXP and commerce storefront.
- Enforcing regional defaults (opt-in for EEA/UK under GDPR; opt-out and `Sec-GPC` handling for California and US states under CCPA/CPRA).
- Propagating user consent state consistently from a Consent Management Platform (CMP) to client-side tags, server-side GTM, CDPs, and CRM webhooks.
- Designing end-to-end Data Subject Access Request (DSAR) deletion pipelines across integrated Martech systems.

## Recommended Architecture & Implementation

### 1. Layered Consent Enforcement Topology

Treat the CMP as the **authoritative preference source**, while the edge layer, client runtime, and server-side BFF enforce those preferences before any non-essential storage or network dispatch occurs:

1. **Edge Middleware (`Sec-GPC` & Geo-Jurisdiction)**: Inspect incoming `Sec-GPC: 1` headers and geo-IP country/region headers to resolve the initial jurisdictional policy (`opt-in` vs `opt-out`) before HTML is rendered.
2. **Head Bootstrap (Default-Deny)**: Initialize `gtag('consent', 'default', ...)` and tag/SDK queues in a default-denied state synchronously in `<head>` before loading third-party scripts or CMP bundles.
3. **Normalized Consent Bus**: Translate vendor-specific CMP callbacks (OneTrust, Cookiebot, Usercentrics, TCF v2.2, GPP) into a single strongly typed `ConsentState` contract consumed by analytics, CDP, and personalization SDKs.
4. **Server-Side Gate (BFF & sGTM)**: Validate consent flags inside server-side APIs before forwarding events to GA4 Measurement Protocol, CDP ingestion APIs, or CRM lead endpoints.

### 2. Normalized Consent Contract & Cross-Subdomain Persistence

Persist the normalized consent state in a first-party cookie scoped to the apex domain (for example, `Domain=.example.com; Path=/; SameSite=Lax; Secure`) so preferences survive transitions between `www.example.com`, `shop.example.com`, and `checkout.example.com` without re-prompting.

```typescript
// lib/privacy/consent-contract.ts
export type ConsentDecision = 'granted' | 'denied';

export interface NormalizedConsentState {
  version: number;
  updatedAt: string;
  jurisdiction: 'EEA_UK' | 'US_OPT_OUT' | 'GLOBAL';
  gpcActive: boolean;
  purposes: {
    essential: true;
    analytics: ConsentDecision;
    advertising: ConsentDecision;
    adUserData: ConsentDecision;
    adPersonalization: ConsentDecision;
    personalization: ConsentDecision;
  };
  rawSignals: {
    tcfString?: string;
    gppString?: string;
    cmpConsentId?: string;
  };
}

export function canDispatchServerEvent(
  consent: NormalizedConsentState,
  channel: 'analytics' | 'cdp_advertising' | 'personalization'
): boolean {
  if (channel === 'analytics') {
    return consent.purposes.analytics === 'granted';
  }
  if (channel === 'personalization') {
    return consent.purposes.personalization === 'granted';
  }
  // Advertising/sharing destinations must be blocked when GPC is active or consent is denied
  if (consent.gpcActive) {
    return false;
  }
  return (
    consent.purposes.advertising === 'granted' &&
    consent.purposes.adUserData === 'granted'
  );
}
```

### 3. DSAR Deletion & Suppression Webhook Pipeline

When a user submits a deletion request, route it through a durable workflow that emits idempotent deletion calls across every downstream store—first-party database, CDP, and CRM—and records an audit receipt without retaining raw PII.

```typescript
// app/api/privacy/dsar-delete/route.ts
import { createHash, timingSafeEqual } from 'node:crypto';

interface DsarDeleteRequest {
  requestId: string;
  subjectEmail: string;
  externalIds: string[];
  requestedAt: string;
}

export async function handleDsarDeletion(
  payload: DsarDeleteRequest,
  authHeader: string | null,
  expectedToken: string
): Promise<{ status: number; body: Record<string, unknown> }> {
  const provided = Buffer.from(authHeader ?? '');
  const expected = Buffer.from(`Bearer ${expectedToken}`);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return { status: 401, body: { error: 'Unauthorized DSAR webhook' } };
  }

  // Hash identifier for immutable compliance audit logs (never log raw email)
  const subjectHash = createHash('sha256')
    .update(payload.subjectEmail.trim().toLowerCase())
    .digest('hex');

  // Enqueue asynchronous fan-out jobs to CDP suppression, CRM GDPR delete, and warehouse purge
  await enqueueDeletionFanout({
    idempotencyKey: `dsar:${payload.requestId}`,
    subjectHash,
    email: payload.subjectEmail,
    externalIds: payload.externalIds,
  });

  return {
    status: 202,
    body: { accepted: true, requestId: payload.requestId, subjectHash },
  };
}

declare function enqueueDeletionFanout(job: {
  idempotencyKey: string;
  subjectHash: string;
  email: string;
  externalIds: string[];
}): Promise<void>;
```

### 4. Coordinated Guides

- Implement Google tag consent states with {{ GUIDE_REF('google-consent-mode-v2') }}.
- Integrate CMP script gating, TCF v2.2, and IAB GPP via {{ GUIDE_REF('cmp-tcf-gpp-implementation') }}.
- Enforce `Sec-GPC: 1` and regional legal requirements via {{ GUIDE_REF('gpc-ccpa-gdpr-technical-enforcement') }}.
- Pair server-side enforcement with {{ GUIDE_REF('server-side-gtm-architecture') }} and {{ GUIDE_REF('cdp') }}.

## Anti-Patterns & Deprecated Approaches

- **UI-Only Cookie Banners**: Rendering a consent modal while firing analytics, CDP, or pixel scripts unconditionally in the background violates GDPR prior-consent requirements.
- **Unscoped Host-Only Consent Cookies**: Writing consent cookies without `Domain=.example.com` forces users to re-consent when navigating between marketing, catalog, and checkout subdomains.
- **Trusting Client-Supplied Consent Flags Without Verification**: Allowing client requests to trigger server-side Measurement Protocol or CDP merges without checking server-side consent headers, cookies, or `Sec-GPC` state.
- **Synchronous Render-Blocking CMP Scripts**: Blocking `<head>` rendering with unoptimized third-party CMP bundles degrades Largest Contentful Paint (LCP) and Interaction to Next Paint (INP).
- **Logging Raw PII in Consent or DSAR Audit Trails**: Storing plaintext email addresses or IP addresses inside deletion logs creates secondary compliance liabilities.

## Enterprise & Multi-Team Delivery Considerations

- **Multi-Brand & Multi-Locale Governance**: Resolve CMP domain scripts, privacy policy URLs, and regional default templates per tenant hostname and locale via {{ GUIDE_REF('multi-brand-multi-locale-governance') }}.
- **Cookie & Storage Inventory Automation**: Maintain a machine-readable cookie/localStorage allowlist tested in CI against Playwright browser traces so newly added third-party scripts fail the build if they write unapproved storage before consent.
- **Data Retention & Minimization**: Enforce TTLs on raw edge logs and pseudonymize IP addresses at the CDN/sGTM boundary before forwarding to downstream analytics.
- **Auditability**: Emit structured consent-change receipts (`cmpConsentId`, policy version, timestamp, hashed user/session token) to an append-only compliance store.

## Verification Checklist

- [ ] On initial load in a fresh EEA browser context (no cookies), zero non-essential cookies (`_ga`, `_fbp`, CDP anonymous cookies) or tracking beacons with PII are written or dispatched.
- [ ] `Domain=.example.com; SameSite=Lax; Secure` is set on the first-party consent cookie and persists across all brand subdomains.
- [ ] Consent updates immediately propagate to Google Consent Mode v2, CMP listeners, and server-side BFF/sGTM requests.
- [ ] DSAR deletion webhooks authenticate via constant-time signature/token checks, execute idempotently across CDP and CRM destinations, and log only hashed subject identifiers.
