---
name: cmp-tcf-gpp-implementation
description: Implement OneTrust, Cookiebot, and Usercentrics script gating alongside IAB TCF v2.2 (__tcfapi) and IAB Global Privacy Platform (__gpp) multi-jurisdiction consent APIs.
category: privacy
guide-type: pattern
platforms:
  - onetrust
  - cookiebot
  - usercentrics
standards:
  - iab-tcf-v2-2
  - iab-gpp
  - gdpr
  - ccpa-cpra
previewFeature: false
last-verified: "2026-12"
---

# CMP Script Gating, IAB TCF v2.2 & IAB GPP Implementation

Enterprise digital experience platforms integrate Consent Management Platforms (CMPs) such as OneTrust, Cookiebot, or Usercentrics to govern script execution and broadcast standardized privacy signals via **IAB TCF v2.2 (`__tcfapi`)** for EEA/UK GDPR and **IAB Global Privacy Platform (`__gpp`)** for multi-jurisdiction US state and global frameworks. A clean wrapper isolates vendor-specific CMP callbacks behind standardized listeners and prevents render-blocking script loads.

## When to Use

- Integrating OneTrust, Cookiebot, or Usercentrics into a Next.js, headless DXP, or composable commerce storefront.
- Capturing IAB TCF v2.2 `tcString` and purpose consents via `window.__tcfapi` (`addEventListener`) for downstream tags and server-side processing.
- Reading IAB GPP (`window.__gpp`) `gppString` and `applicableSections` for US multi-state privacy compliance (CA, VA, CO, CT, UT, etc.).
- Gating third-party SDKs (CDP, analytics, chat, personalization) so they never execute or write storage before consent is resolved.

## Recommended Architecture & Implementation

### 1. Non-Blocking CMP Loading & Script Gating

Load the CMP loader script asynchronously in `<head>` (with `async` or `strategy="beforeInteractive"` only for the minimal stub if required by TCF/GPP timing) while keeping application UI content immediately renderable so LCP is unaffected. Gate third-party SDKs programmatically via a **consent-aware script loader** instead of sprinkling raw `<script type="text/plain">` tags across templates.

```typescript
// lib/privacy/consent-gated-loader.ts
type ConsentCategory = 'analytics' | 'advertising' | 'personalization';

interface GatedScriptOptions {
  id: string;
  src: string;
  requiredCategory: ConsentCategory;
  currentConsent: Record<ConsentCategory, boolean>;
}

const loadedScripts = new Set<string>();

export function loadScriptIfConsented(opts: GatedScriptOptions): Promise<void> {
  if (!opts.currentConsent[opts.requiredCategory]) {
    return Promise.resolve();
  }
  if (loadedScripts.has(opts.id) || document.getElementById(opts.id)) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.id = opts.id;
    script.src = opts.src;
    script.async = true;
    script.onload = () => {
      loadedScripts.add(opts.id);
      resolve();
    };
    script.onerror = () => reject(new Error(`Failed to load consented script: ${opts.id}`));
    document.head.appendChild(script);
  });
}
```

### 2. IAB TCF v2.2 (`__tcfapi`) Event Listener Pattern

In TCF v2.2, **`getTCData` is deprecated**; always register an `addEventListener` callback and react when `eventStatus` is `'tcloaded'` or `'useractioncomplete'`.

> **IAB TCF v2.2 Feature 3 (Google EEA / UK / Switzerland IP Disclosures)**: Following Google's August 3, 2026 privacy update, Google registered under **IAB TCF v2.2 Feature 3** (*"Identify devices based on information transmitted automatically"*) for EEA, UK, and Switzerland traffic. Ensure your CMP TCF template surfaces Feature 3 alongside ad measurement and personalization purposes and synchronizes TC string updates with {{ GUIDE_REF('google-analytics-ads-ip-consent-governance') }}.

```typescript
// lib/privacy/tcf-v2-adapter.ts
export interface TcfConsentSnapshot {
  tcString: string;
  gdprApplies: boolean;
  purposeConsents: Record<string, boolean>;
  eventStatus: 'tcloaded' | 'cmpuishown' | 'useractioncomplete';
}

interface TcfData {
  tcString: string;
  gdprApplies?: boolean;
  eventStatus: 'tcloaded' | 'cmpuishown' | 'useractioncomplete';
  listenerId?: number;
  purpose?: { consents?: Record<string, boolean> };
}

declare global {
  interface Window {
    __tcfapi?: (
      command: 'addEventListener' | 'removeEventListener' | 'ping',
      version: number,
      callback: (data: TcfData, success: boolean) => void,
      parameter?: number
    ) => void;
  }
}

export function subscribeTcfV2(
  onConsentResolved: (snapshot: TcfConsentSnapshot) => void
): () => void {
  if (typeof window === 'undefined' || typeof window.__tcfapi !== 'function') {
    return () => {};
  }

  let activeListenerId: number | undefined;

  window.__tcfapi('addEventListener', 2, (tcData, success) => {
    if (!success || !tcData) return;
    if (typeof tcData.listenerId === 'number') {
      activeListenerId = tcData.listenerId;
    }

    if (
      tcData.eventStatus === 'tcloaded' ||
      tcData.eventStatus === 'useractioncomplete'
    ) {
      onConsentResolved({
        tcString: tcData.tcString,
        gdprApplies: Boolean(tcData.gdprApplies),
        purposeConsents: tcData.purpose?.consents ?? {},
        eventStatus: tcData.eventStatus,
      });
    }
  });

  return () => {
    if (activeListenerId !== undefined && typeof window.__tcfapi === 'function') {
      window.__tcfapi('removeEventListener', 2, () => {}, activeListenerId);
    }
  };
}
```

### 3. IAB GPP (`__gpp`) Multi-Jurisdiction Integration

Use `window.__gpp('addEventListener', ...)` and `window.__gpp('ping', ...)` to retrieve the unified `gppString`, `applicableSections` array (for example, `7` for US National, `8` for US-CA, `9` for US-VA, `2` for TCF EU v2), and section-level opt-out flags via `getSection`.

```typescript
// lib/privacy/gpp-adapter.ts
export interface GppSnapshot {
  signalStatus: 'not ready' | 'ready';
  gppString: string;
  applicableSections: number[];
  usNationalSection?: Record<string, unknown>;
}

interface GppPingData {
  signalStatus: 'not ready' | 'ready';
  gppString: string;
  applicableSections: number[];
  cmpDisplayStatus: 'visible' | 'hidden' | 'disabled';
}

interface GppEventData {
  eventName: 'sectionChange' | 'cmpStatus' | 'signalStatus';
  listenerId: number;
  data: unknown;
  pingData: GppPingData;
}

declare global {
  interface Window {
    __gpp?: (
      command: 'ping' | 'addEventListener' | 'removeEventListener' | 'getSection',
      callback: (data: any, success: boolean) => void,
      parameter?: string | number
    ) => void;
  }
}

export function subscribeGpp(onReady: (snapshot: GppSnapshot) => void): () => void {
  if (typeof window === 'undefined' || typeof window.__gpp !== 'function') {
    return () => {};
  }

  let listenerId: number | undefined;

  const emitSnapshot = (pingData: GppPingData) => {
    if (pingData.signalStatus !== 'ready') return;

    window.__gpp?.('getSection', (sectionData, ok) => {
      onReady({
        signalStatus: pingData.signalStatus,
        gppString: pingData.gppString,
        applicableSections: pingData.applicableSections ?? [],
        usNationalSection: ok && sectionData ? (sectionData as Record<string, unknown>) : undefined,
      });
    }, 'usnat');
  };

  window.__gpp('addEventListener', (event: GppEventData, success) => {
    if (!success || !event) return;
    listenerId = event.listenerId;
    if (event.pingData?.signalStatus === 'ready') {
      emitSnapshot(event.pingData);
    }
  });

  window.__gpp('ping', (pingData: GppPingData, success) => {
    if (success && pingData?.signalStatus === 'ready') {
      emitSnapshot(pingData);
    }
  });

  return () => {
    if (listenerId !== undefined && typeof window.__gpp === 'function') {
      window.__gpp('removeEventListener', () => {}, listenerId);
    }
  };
}
```

### 4. Vendor CMP Adapter Examples (OneTrust, Cookiebot, Usercentrics)

Normalize vendor-specific events into your unified consent bus and trigger {{ GUIDE_REF('google-consent-mode-v2') }} updates from one central module:

- **OneTrust**: Listen to `window.OptanonWrapper` and `OneTrust.OnConsentChanged` checking `window.OnetrustActiveGroups` (for example, `,C0002,` performance/analytics, `,C0004,` targeting).
- **Cookiebot**: Listen to `window.addEventListener('CookiebotOnAccept', ...)` and `CookiebotOnDecline`, inspecting `window.Cookiebot.consent.statistics` and `.marketing`.
- **Usercentrics**: Listen to `window.addEventListener('UC_UI_CMP_EVENT', ...)` or subscribe via `window.UC_UI` / Browser SDK `getServicesBaseInfo()`.

## Anti-Patterns & Deprecated Approaches

- **Calling `__tcfapi('getTCData', ...)`**: Deprecated in IAB TCF v2.2; always use `addEventListener` and clean up listeners on unmount.
- **Using Legacy IAB US Privacy `__uspapi` (`1YNN`) for Multi-State US Compliance**: Replaced by IAB GPP (`__gpp`) which natively encodes US National and individual state strings.
- **Hardcoding OneTrust Group IDs Across Brand Components**: Spreading `,C0002,` checks throughout UI components couples business logic to one CMP vendor; map group IDs once in a dedicated privacy adapter.
- **Synchronously Blocking Page Render with CMP UI**: Inserting blocking scripts or full-screen opaque overlays that delay initial text/hero rendering destroys LCP scores; render CMP overlays asynchronously without hiding primary content.

## Enterprise & Multi-Team Delivery Considerations

- **CMP Stub Placement**: For IAB TCF v2.2 / GPP compliance, ensure the lightweight synchronous CMP stub (`__tcfapi` / `__gpp` command queue) is present in `<head>` before downstream scripts query it, while loading the full CMP UI bundle asynchronously.
- **Multi-Brand CMP Configuration**: Store per-brand CMP domain scripts (`data-domain-script` for OneTrust, `data-cbid` for Cookiebot, `data-settings-id` for Usercentrics) in tenant configuration rather than hardcoded layout literals.
- **Downstream Propagation**: Forward `tcString` and `gppString` into CDP and server-side tag endpoints alongside normalized purpose flags so server receivers can audit consent provenance.

## Verification Checklist

- [ ] `__tcfapi('addEventListener', 2, ...)` is used instead of deprecated `getTCData`, and listeners are removed on SPA component teardown.
- [ ] `__gpp('ping', ...)` and `__gpp('addEventListener', ...)` resolve `signalStatus === 'ready'` and populate `gppString` and `applicableSections`.
- [ ] Third-party analytics, CDP, and personalization scripts are dynamically gated by the normalized consent adapter and never execute prior to consent in opt-in regions.
- [ ] Vendor CMP category IDs are mapped in a single adapter module and synchronized with Google Consent Mode v2 updates.
- [ ] EEA, UK, and Switzerland TCF CMP configurations disclose **IAB TCF v2.2 Feature 3** (*"Identify devices based on information transmitted automatically"*) per {{ GUIDE_REF('google-analytics-ads-ip-consent-governance') }}.
