---
name: gpc-ccpa-gdpr-technical-enforcement
description: Enforce Sec-GPC HTTP headers and navigator.globalPrivacyControl signals at the edge and server-side APIs for CCPA/CPRA opt-out and GDPR opt-in compliance.
category: privacy
guide-type: pattern
platforms:
  - nextjs
  - cloudflare
  - vercel
standards:
  - gpc
  - ccpa-cpra
  - gdpr
previewFeature: false
last-verified: "2026-12"
---

# GPC, CCPA/CPRA & GDPR Technical Enforcement

Global Privacy Control (**GPC**) is a legally binding opt-out signal under CCPA/CPRA and multiple US state privacy statutes, transmitted via both the HTTP request header `Sec-GPC: 1` and the browser DOM property `navigator.globalPrivacyControl === true`. Treating GPC and regional GDPR/CCPA rules as first-class signals in Edge Middleware and server-side APIs prevents non-compliant CDP profile merges, CRM sharing, and Measurement Protocol dispatches.

## When to Use

- Enforcing `Sec-GPC: 1` and `navigator.globalPrivacyControl` across storefronts, landing pages, and API routes.
- Implementing server-side consent verification before forwarding events to CDPs, CRMs, or GA4 Measurement Protocol.
- Honoring legally mandated frictionless opt-outs under CCPA/CPRA without forcing users to re-click a cookie banner.
- Publishing the W3C GPC support resource (`/.well-known/gpc.json`) on enterprise domains.

## Recommended Architecture & Implementation

### 1. Edge Middleware Detection of `Sec-GPC: 1` & Jurisdiction

Inspect `request.headers.get('sec-gpc') === '1'` at the edge on every document and API request. Propagate a request header (`x-privacy-gpc: 1`) to SSR pages and set a non-tracking functional state indicator so both server rendering and client hydration immediately honor the opt-out without a flash of non-compliant tags.

```typescript
// middleware.ts (Edge Middleware pattern)
import { NextRequest, NextResponse } from 'next/server';

const EEA_UK_COUNTRIES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR',
  'HU', 'IS', 'IE', 'IT', 'LV', 'LI', 'LT', 'LU', 'MT', 'NL', 'NO', 'PL',
  'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'GB', 'CH',
]);

export function privacyEdgeMiddleware(req: NextRequest): NextResponse {
  const gpcHeader = req.headers.get('sec-gpc') === '1';
  const country = (req.headers.get('x-vercel-ip-country') ?? req.headers.get('cf-ipcountry') ?? '').toUpperCase();
  const isOptInJurisdiction = country === '' || EEA_UK_COUNTRIES.has(country);

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-privacy-gpc', gpcHeader ? '1' : '0');
  requestHeaders.set('x-privacy-regime', isOptInJurisdiction ? 'opt-in' : 'opt-out');

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  // Expose GPC recognition status to client scripts without setting tracking identifiers
  response.headers.set('Vary', 'Sec-GPC');
  return response;
}
```

### 2. Client-Side `navigator.globalPrivacyControl` & CMP Precedence

In client code, combine the edge-detected `Sec-GPC` flag with `navigator.globalPrivacyControl === true`. Under CCPA/CPRA, an active GPC signal **overrides any prior or default "allowed" sharing state** unless the user explicitly opts back in through a dedicated preference action logged by the CMP.

```typescript
// lib/privacy/gpc-client.ts
declare global {
  interface Navigator {
    globalPrivacyControl?: boolean;
  }
}

export interface EffectivePrivacyPolicy {
  gpcDetected: boolean;
  allowSaleOrSharing: boolean;
  allowTargetedAdvertising: boolean;
  allowAnalytics: boolean;
}

export function resolveEffectivePrivacyPolicy(options: {
  edgeGpcHeader: boolean;
  regime: 'opt-in' | 'opt-out';
  cmpAnalyticsGranted: boolean;
  cmpAdvertisingGranted: boolean;
  explicitOverrideAfterGpc?: boolean;
}): EffectivePrivacyPolicy {
  const domGpc = typeof navigator !== 'undefined' && navigator.globalPrivacyControl === true;
  const gpcDetected = options.edgeGpcHeader || domGpc;

  if (options.regime === 'opt-in') {
    // GDPR / EEA / UK: explicit opt-in required regardless of GPC
    return {
      gpcDetected,
      allowSaleOrSharing: options.cmpAdvertisingGranted && !gpcDetected,
      allowTargetedAdvertising: options.cmpAdvertisingGranted && !gpcDetected,
      allowAnalytics: options.cmpAnalyticsGranted,
    };
  }

  // US opt-out regime (CCPA/CPRA): GPC immediately disables sale/sharing & targeted ads
  const optOutActive = gpcDetected && !options.explicitOverrideAfterGpc;
  return {
    gpcDetected,
    allowSaleOrSharing: !optOutActive && options.cmpAdvertisingGranted,
    allowTargetedAdvertising: !optOutActive && options.cmpAdvertisingGranted,
    allowAnalytics: options.cmpAnalyticsGranted,
  };
}
```

### 3. Server-Side Verification Before CDP, CRM & Measurement Protocol Dispatch

Never rely solely on client-side script suppression. Before a BFF route or server action forwards conversion, identity, or lead data to a CDP ({{ GUIDE_REF('cdp') }}), CRM ({{ GUIDE_REF('crm-integrations') }}), or GA4 Measurement Protocol ({{ GUIDE_REF('ga4-datalayer-measurement-protocol') }}), verify both `Sec-GPC` and the signed/verified consent state on the server.

```typescript
// lib/privacy/server-dispatch-gate.ts
import { NextRequest } from 'next/server';

export interface ServerConsentVerification {
  gpcActive: boolean;
  analyticsPermitted: boolean;
  thirdPartySharingPermitted: boolean;
}

export function verifyServerSideConsent(req: NextRequest): ServerConsentVerification {
  const gpcActive = req.headers.get('sec-gpc') === '1';
  const consentCookie = req.cookies.get('dxp_consent')?.value;

  if (!consentCookie) {
    // Default-deny when no verifiable consent state exists on server
    return {
      gpcActive,
      analyticsPermitted: false,
      thirdPartySharingPermitted: false,
    };
  }

  try {
    const parsed = JSON.parse(consentCookie) as {
      analytics?: 'granted' | 'denied';
      advertising?: 'granted' | 'denied';
    };

    return {
      gpcActive,
      analyticsPermitted: parsed.analytics === 'granted',
      thirdPartySharingPermitted: !gpcActive && parsed.advertising === 'granted',
    };
  } catch {
    return {
      gpcActive,
      analyticsPermitted: false,
      thirdPartySharingPermitted: false,
    };
  }
}
```

### 4. W3C `/.well-known/gpc.json` Endpoint

Serve `/.well-known/gpc.json` with `Content-Type: application/json` to declare support for the W3C Global Privacy Control specification:

```json
{
  "gpc": true,
  "lastUpdate": "2026-12-01"
}
```

## Anti-Patterns & Deprecated Approaches

- **Ignoring `Sec-GPC: 1` When No CMP Banner Has Been Interacted With**: Failing to check `Sec-GPC` on first page load allows initial third-party pixels or CDP calls to fire illegally in California and other GPC-enforcing states.
- **Showing a Modal Asking GPC Users to "Confirm" Opt-Out**: Under CCPA/CPRA regulations, GPC must be honored automatically without friction or dark-pattern confirmation prompts.
- **Caching Personalized or Consent-Dependent HTML Without `Vary: Sec-GPC` or Edge Normalization**: Serving a cached page configured with advertising tags to a `Sec-GPC: 1` user causes CDN cache poisoning of privacy state.
- **Bypassing Consent Checks in Server-Side Routes**: Dispatching Segment `identify`, CRM lead enrichment, or Meta/Google server conversions when `Sec-GPC: 1` is present on the API request.

## Enterprise & Multi-Team Delivery Considerations

- **CDN Cache Key & `Vary` Strategy**: Avoid fragmenting full-page HTML CDN cache keys by `Sec-GPC` where possible; instead, keep edge-cached HTML free of user-specific tracking scripts and inject or gate client SDK initialization dynamically based on the `x-privacy-gpc` header or client `navigator.globalPrivacyControl` check.
- **CMP Synchronization**: Configure OneTrust, Cookiebot, or Usercentrics GPC detection rules so the CMP UI visually reflects `"Opted out via Global Privacy Control"` when `gpcDetected` is true, preventing user confusion.
- **CRM & CDP Suppression Flags**: When `Sec-GPC: 1` is active during a first-party form submission (e.g., transactional inquiry), store the explicit `do_not_sell_or_share: true` flag on the CRM/CDP record so downstream batch exports exclude that profile.

## Verification Checklist

- [ ] Sending `Sec-GPC: 1` on any page or API request sets `gpcActive: true`, suppresses all third-party advertising/sharing tags, and disables Google `ad_storage`, `ad_user_data`, and `ad_personalization`.
- [ ] `navigator.globalPrivacyControl === true` is checked on client hydration and overrides any default opt-out consent state without requiring banner interaction.
- [ ] `GET /.well-known/gpc.json` returns HTTP `200` with `{ "gpc": true, "lastUpdate": "..." }`.
- [ ] Server-side BFF endpoints check `Sec-GPC` and parsed consent cookies before dispatching events to GA4 Measurement Protocol, CDPs, or CRM integration queues.
- [ ] When geo-IP indicates EEA/UK (or unknown country), strict opt-in defaults (`denied`) are enforced prior to any user consent.
