---
name: google-consent-mode-v2
description: Configure Google Consent Mode v2 with ad_storage, analytics_storage, ad_user_data, ad_personalization, wait_for_update, Basic vs Advanced modes, and sGTM signal forwarding.
category: privacy
guide-type: platform
platforms:
  - google-tag-manager
  - sgtm
  - ga4
standards:
  - google-consent-mode-v2
  - gdpr
previewFeature: false
last-verified: "2026-12"
---

# Google Consent Mode v2 Implementation

Google Consent Mode v2 communicates user consent choices for storage and data processing to Google tags (`gtag.js`, GTM, and server-side GTM) using four core signals: `ad_storage`, `analytics_storage`, `ad_user_data`, and `ad_personalization`. Proper initialization requires synchronous default-deny setup before any Google tag loads, paired with explicit Basic vs. Advanced mode selection approved by legal counsel.

## When to Use

- Deploying GA4, Google Tag Manager (GTM), or server-side GTM (`sGTM`) on sites serving users in the EEA, UK, or global jurisdictions requiring granular consent gating.
- Upgrading legacy Google Consent Mode v1 implementations that lack `ad_user_data` and `ad_personalization`.
- Eliminating race conditions between asynchronous CMP initialization and early `gtag('config', ...)` or pageview triggers.

## Recommended Architecture & Implementation

### 1. Basic vs. Advanced Consent Mode Selection

Choose the operating mode based on legal and architectural requirements before writing initialization code. Note that since **June 15, 2026**, Google Signals no longer controls or blocks data sharing with linked Google Ads accounts—Consent Mode (`ad_storage`, `ad_user_data`, `ad_personalization`) is the sole control plane. Starting **February 1, 2027**, IP addresses collected automatically by GA4 web tags and the Firebase SDK for EEA, UK, and Switzerland traffic are encrypted and flow automatically to linked Google Ads accounts for ad measurement and personalization (with no GA4 Admin UI opt-out toggle). See {{ GUIDE_REF('google-analytics-ads-ip-consent-governance') }} for the full 2026–2027 IP governance playbook, edge IP masking, and Firebase `setConsent` patterns.

| Aspect | Basic Consent Mode | Advanced Consent Mode |
| :--- | :--- | :--- |
| **Tag Execution Before Consent** | Google tags are **blocked completely** by the CMP until the user grants consent. | Google tags load immediately after `gtag('consent', 'default', ...)` with all four signals set to `'denied'`. |
| **Cookieless Pings** | **None.** Zero network requests are sent to Google while consent is denied. | Sends cookieless pings (`gcs`/`gcd` parameters) without reading or writing cookies for behavioral/conversion modeling. |
| **When to Choose** | Strict zero-beacon legal posture or jurisdictions prohibiting any pre-consent network hits. | Approved legal basis for cookieless modeling while respecting strict storage and PII denial. |

### 2. Synchronous Head Bootstrap (Advanced Mode / Default-Deny)

Execute the `gtag('consent', 'default', ...)` snippet **inline in `<head>` prior to loading `gtm.js` or `gtag/js`**. Never defer this script or load it after GTM.

```typescript
// app/components/ConsentModeBootstrap.tsx (Next.js App Router / SSR Head)
export function getConsentModeInitScript(regionDefaultDenied: string[]): string {
  const eeaRegions = JSON.stringify(regionDefaultDenied);

  return `
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}

    // 1. Default-deny for EEA/UK and regulated regions
    gtag('consent', 'default', {
      'ad_storage': 'denied',
      'analytics_storage': 'denied',
      'ad_user_data': 'denied',
      'ad_personalization': 'denied',
      'functionality_storage': 'denied',
      'personalization_storage': 'denied',
      'security_storage': 'granted',
      'region': ${eeaRegions},
      'wait_for_update': 500
    });

    // 2. Fallback global default (set to 'denied' if applying strict global opt-in)
    gtag('consent', 'default', {
      'ad_storage': 'denied',
      'analytics_storage': 'denied',
      'ad_user_data': 'denied',
      'ad_personalization': 'denied',
      'wait_for_update': 500
    });

    // 3. Redact click identifiers (gclid, dclid) when ad_storage is denied
    gtag('set', 'ads_data_redaction', true);
    // Optional: set url_passthrough true only when explicitly approved for cookieless link decoration
    gtag('set', 'url_passthrough', false);
  `.trim();
}
```

### 3. CMP Update Bridge & Dynamic Consent Updates

When the CMP finishes initializing or when the user updates preferences, invoke `gtag('consent', 'update', ...)` with all four v2 parameters and push a custom `dataLayer` event (`consent_state_updated`) so GTM triggers that depend on explicit consent fire cleanly.

```typescript
// lib/privacy/consent-mode-updater.ts
export interface ConsentModeV2Flags {
  adStorage: 'granted' | 'denied';
  analyticsStorage: 'granted' | 'denied';
  adUserData: 'granted' | 'denied';
  adPersonalization: 'granted' | 'denied';
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export function updateGoogleConsentModeV2(flags: ConsentModeV2Flags): void {
  window.dataLayer = window.dataLayer || [];
  const gtag =
    window.gtag ??
    function pushGtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };

  gtag('consent', 'update', {
    ad_storage: flags.adStorage,
    analytics_storage: flags.analyticsStorage,
    ad_user_data: flags.adUserData,
    ad_personalization: flags.adPersonalization,
  });

  window.dataLayer.push({
    event: 'consent_state_updated',
    consent_v2: flags,
  });
}
```

### 4. Server-Side GTM (`sGTM`) & Measurement Protocol Propagation

When routing telemetry through first-party `sGTM` (`metrics.<domain>`), ensure the GA4 Client preserves `gcs` (Consent Status) and `gcd` (Consent Default/Update details) parameters. For server-only Measurement Protocol v2 conversions, check consent server-side before dispatching as described in {{ GUIDE_REF('ga4-datalayer-measurement-protocol') }} and {{ GUIDE_REF('server-side-gtm-architecture') }}.

```typescript
// Example: Attaching explicit consent metadata when forwarding server events to sGTM
export interface ServerEventConsentContext {
  ad_user_data: 'GRANTED' | 'DENIED';
  ad_personalization: 'GRANTED' | 'DENIED';
}

export function buildGa4MpConsentField(
  analyticsGranted: boolean,
  adsGranted: boolean
): ServerEventConsentContext | null {
  // Never emit Measurement Protocol hits if analytics consent is denied
  if (!analyticsGranted) return null;

  return {
    ad_user_data: adsGranted ? 'GRANTED' : 'DENIED',
    ad_personalization: adsGranted ? 'GRANTED' : 'DENIED',
  };
}
```

## Anti-Patterns & Deprecated Approaches

- **Relying on Google Signals Disabled to Block Google Ads Data Sharing**: Since June 15, 2026, disabling Google Signals only restricts GA4-internal cross-device and demographics reporting; it does not block GA4 or Firebase IP and conversion data from flowing to linked Google Ads accounts under the February 1, 2027 update.
- **Consent Mode v1 Without `ad_user_data` and `ad_personalization`**: Calling `gtag('consent', 'default', { ad_storage: 'denied', analytics_storage: 'denied' })` without the v2 parameters breaks EEA compliance and disables Google attribution/audience features.
- **Loading GTM Before `gtag('consent', 'default', ...)`**: Triggers race conditions where `gtm.js` fires initial pageviews before the default-deny state is registered.
- **Omitting `wait_for_update`**: Causes returning consented users to emit initial cookieless pings before an asynchronous CMP can call `gtag('consent', 'update', ...)`.
- **Enabling `ads_data_redaction: false` While Denying `ad_storage`**: Leaks `gclid`/`dclid` click identifiers in outgoing hits when advertising consent is denied.
- **Calling `gtag('consent', 'default', ...)` Inside a React `useEffect`**: Runs after hydration and after early `<head>` scripts, missing initial tag initialization.

## Enterprise & Multi-Team Delivery Considerations

- **CMP Template Alignment**: If your CMP (OneTrust, Cookiebot, Usercentrics) uses a GTM Community Template Gallery tag for Consent Mode, disable duplicate inline `gtag('consent', 'default', ...)` calls or coordinate exact initialization order so defaults are never overwritten unintentionally.
- **SPA Route Transitions**: On Next.js App Router or SPA soft navigations, never re-invoke `gtag('consent', 'default', ...)`; only call `gtag('consent', 'update', ...)` when preferences actually change.
- **Testing & Inspection**: Verify `gcs` (`G100` denied, `G111` granted, `G101`/`G110` partial) and `gcd` query parameters in Chrome DevTools Network requests to `/g/collect` or your `sGTM` endpoint.

## Verification Checklist

- [ ] `gtag('consent', 'default', ...)` runs synchronously in `<head>` before `gtm.js` or `gtag/js` and includes all four v2 signals (`ad_storage`, `analytics_storage`, `ad_user_data`, `ad_personalization`) plus `wait_for_update`.
- [ ] `gtag('set', 'ads_data_redaction', true)` is configured alongside default-deny initialization.
- [ ] Initial `/g/collect` requests in a denied state show `gcs=G100` (Advanced Mode) or zero `/g/collect` requests (Basic Mode).
- [ ] Accepting consent triggers `gtag('consent', 'update', ...)` with all four v2 keys and updates subsequent `gcs` parameters to `G111`.
- [ ] Automated CI/Playwright checks verify no `useEffect`-only consent initialization and zero pre-consent cookie writes.
- [ ] Linked GA4/Firebase-to-Google Ads properties are audited against the June 15, 2026 Google Signals uncoupling and February 1, 2027 IP flow controls documented in {{ GUIDE_REF('google-analytics-ads-ip-consent-governance') }}.
