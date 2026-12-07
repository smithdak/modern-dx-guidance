---
name: google-analytics-ads-ip-consent-governance
description: Govern the Jan 11 and Feb 1, 2027 Google Analytics to Google Ads and sGTM IP changes with Consent Mode v2, IAB TCF Feature 3, getAnonymizedIpAddress() Transformations, and CI network proof.
category: privacy
guide-type: pattern
featured: true
platforms: [ga4, google-ads, sgtm, gtm, firebase, cloudflare]
standards: [google-consent-mode-v2, iab-tcf-v2-2, gdpr, uk-gdpr, swiss-fadp, hipaa]
previewFeature: false
last-verified: "2026-12"
---

# Google Analytics to Google Ads & sGTM IP Consent Governance

Between June 2026 and February 2027, Google fundamentally changed how IP addresses flow across Google Analytics 4 (GA4), Firebase, server-side Google Tag Manager (sGTM), and Google advertising platforms (Google Ads, DV360, SA360, and CM360). Because neither GA4 nor sGTM provides a global Admin UI opt-out toggle for these changes, engineering and privacy teams must enforce explicit technical controls through Consent Mode v2, IAB TCF v2.2 Feature 3, sGTM `getAnonymizedIpAddress()` `Augment event` Transformations, edge IP masking, and automated CI network verification.

## When to Use

- Governing linked GA4 or Firebase properties and Google Ads / DV360 / SA360 / CM360 accounts serving traffic in the EEA, UK, or Switzerland ahead of the January 11 and February 1, 2027 deadlines.
- Remediating sGTM server containers where Google Ads, Floodlight/CM360, DV360, or SA360 server tags will receive full, unredacted visitor IP addresses by default starting January 11, 2027.
- Auditing regulated US properties (HIPAA Safe Harbor, financial services, or strict zero-beacon privacy notices) that link GA4 to Google Ads or assume legacy Google Signals or `anonymize_ip` settings block IP propagation.
- Establishing enforceable handoffs and CI network assertions across Legal/DPO, Digital Strategist, Analytics/sGTM, Web/App Engineering, and QA teams.

## Recommended Architecture & Implementation

### 1. 2026–2027 IP & Consent Governance Milestone Timeline

| Milestone Date | Scope | What Changes Technically | Governance Impact & Required Control |
| :--- | :--- | :--- | :--- |
| **June 15, 2026** | GA4 & Google Ads linking | Google Signals stopped controlling or blocking data sharing with linked Google Ads accounts. Consent Mode (`ad_storage`, `ad_user_data`, `ad_personalization`) became the single control authority; Google Signals narrowed to GA4-internal cross-device and demographics reporting. | Toggling Google Signals off no longer blocks ad data sharing. Audit all linked GA4 + Google Ads properties for proper {{ GUIDE_REF('google-consent-mode-v2') }} gating. |
| **August 3, 2026** | EEA, UK & Switzerland Google Ads / TCF | Google updated privacy disclosures and registered under **IAB TCF v2.2 Feature 3** (*"Identify devices based on information transmitted automatically"*) for EEA, UK, and Switzerland traffic. | CMPs using IAB TCF v2.2 must disclose Feature 3 alongside ad measurement and personalization purposes and pass valid TC strings via {{ GUIDE_REF('cmp-tcf-gpp-implementation') }}. |
| **January 11, 2027** *(Active Deadline 1 — sGTM)* | sGTM server containers | sGTM shifts from container-wide IP redaction to per-tag IP processing. Google Ads, DV360, SA360, and CM360 (Floodlight) server tags receive full visitor IP addresses by default, while GA4 server tags keep partial redaction. | **No global sGTM UI opt-out toggle exists.** Deploy a Custom Variable Template calling `require('getAnonymizedIpAddress')()` paired with an `Augment event` Transformation overwriting `ip_override` scoped to Google advertising tags. |
| **February 1, 2027** *(Active Deadline 2 — GA4 / Firebase -> Ads)* | EEA, UK & Switzerland GA4 web (`gtag.js`/GTM) + Firebase SDK -> Google Ads | IP addresses collected automatically by GA4 web tags and the Firebase SDK are encrypted and automatically flow to linked Google Ads accounts for ad measurement and personalization. GA4 itself continues dropping raw IPs after rough geolocation. | **No GA4 Admin UI opt-out toggle exists.** Controls are strictly Consent Mode v2 (`ad_storage`, `ad_user_data`, `ad_personalization`) / IAB TCF v2.2 Feature 3, sGTM IP masking, or unlinking GA4 from Google Ads. |

### 2. Affected Client Risk Matrix

| Client / Architecture Profile | Exposure Vector | Severity | Required Mitigation |
| :--- | :--- | :--- | :--- |
| **EEA / UK / CH sites with linked GA4 + Google Ads** | Automatic encrypted IP flow from GA4 web / Firebase to Google Ads starting Feb 1, 2027 without a GA4 UI opt-out toggle. | **High** | Enforce synchronous default-deny Consent Mode v2 (`ad_user_data`, `ad_personalization`) and IAB TCF v2.2 Feature 3 disclosure before tags execute. |
| **sGTM containers running Google Ads, DV360, SA360, or CM360 (Floodlight) tags** | Per-tag full visitor IP delivery starting Jan 11, 2027 even when GA4 server tags redact IPs. | **High** | Add `getAnonymizedIpAddress()` variable + `Augment event` `ip_override` Transformation scoped to advertising tags; mask `X-Forwarded-For` at edge proxy when consent/GPC is denied. |
| **Mobile apps using Firebase Analytics SDK linked to Google Ads** | Automatic IP flow via Firebase SDK alongside `ad_user_data` / `ad_personalization` requirements. | **High** | Set default-denied consent in `Info.plist` / `AndroidManifest.xml` and invoke Firebase `setConsent(...)` dynamically from the mobile CMP. |
| **US regulated (HIPAA, healthcare, finance) or strict privacy-notice sites** | Under HIPAA Safe Harbor, full IP addresses are protected identifiers; TCP/IP pings in Advanced Mode still expose IPs to endpoint servers unless gated. | **Critical** | Use Basic Consent Mode (zero pre-consent beacons), unlink GA4 from Google Ads if ad measurement is unauthorized, and mask client IPs at the edge proxy. |
| **Properties relying on Google Signals off, `anonymize_ip`, or Consent Mode v1** | Google Signals no longer governs Ads sharing (since June 15, 2026); `anonymize_ip` is obsolete in GA4; Consent Mode v1 omits `ad_user_data` and `ad_personalization`. | **Critical** | Decommission legacy assumptions immediately; upgrade to Consent Mode v2 and update CMP + sGTM policies. |

### 3. Why This Is a Consent & Architecture Issue

1. **IP Addresses Are Regulated Personal Data**: Under GDPR, UK GDPR, and Swiss FADP, full IP addresses qualify as personal data. Under US HIPAA Safe Harbor rules, IP addresses are one of the 18 enumerated identifiers that must be removed or authorized before sharing with third-party advertising endpoints.
2. **Contractual Liability Under Google EU User Consent Policy (UCP)**: Google's EU UCP places legal responsibility for obtaining valid end-user consent and maintaining verifiable consent signals squarely on the website or mobile application owner—not on Google.
3. **IAB TCF v2.2 Feature 3 Alignment**: Following Google's August 3, 2026 disclosure update, CMP configurations using IAB TCF must accurately surface **Feature 3** (*"Identify devices based on information transmitted automatically"*) when automatic network signals such as IP addresses support ad measurement and personalization.
4. **End of Google Signals Dual-Control**: Since June 15, 2026, disabling Google Signals only restricts GA4-internal cross-device and demographic reporting. Consent Mode signals (`ad_storage`, `ad_user_data`, `ad_personalization`) are the sole control plane governing data flow to linked Google Ads accounts.
5. **Basic vs. Advanced Consent Mode TCP/IP Nuance**: In **Advanced Consent Mode**, `gtag.js` or Web GTM still dispatches cookieless pings (`gcs=G100`) to `www.google-analytics.com` or your sGTM origin—meaning the underlying HTTP/TCP connection inherently carries the visitor's IP address to that endpoint unless masked at an edge proxy or blocked via **Basic Consent Mode** (zero pre-consent network requests).
6. **No GA4 or sGTM UI Opt-Out Toggle**: Neither GA4 Admin nor sGTM exposes a checkbox to globally disable the January 11 or February 1, 2027 IP behaviors. Only architectural controls (Consent Mode v2, TCF Feature 3, sGTM `Augment event` Transformations, edge IP truncation, or unlinking GA4 from Google Ads) enforce compliance.

### 4. 4-Track Governance Decision Tree

Select one primary track per property or regional jurisdiction (combining Track B + Track D when operating first-party sGTM alongside mobile or Measurement Protocol streams):

- **Track A — Consented Ads Measurement (Consent Mode v2 + IAB TCF v2.2 Feature 3)**: Use when legal counsel approves Google Ads conversion modeling, Smart Bidding, and personalized ads upon explicit opt-in. Pair synchronous `<head>` default-deny Consent Mode v2 with CMP TCF v2.2 Feature 3 disclosures.
- **Track B — Mandatory sGTM IP Truncation (Before January 11, 2027)**: Mandatory for all sGTM containers firing Google Ads, DV360, SA360, or CM360 (Floodlight) server tags where full visitor IP delivery is not authorized. Deploy `getAnonymizedIpAddress()` + an `Augment event` `ip_override` Transformation scoped to advertising tags.
- **Track C — Strict Zero-Beacon Basic Mode or Account Unlinking**: Use for HIPAA-covered entities, strict financial/public-sector properties, or jurisdictions forbidding any pre-consent network hit. Enforce Basic Consent Mode (block all Google tags until opt-in) and unlink GA4/Firebase from Google Ads where ad measurement is out of scope.
- **Track D — Edge Worker IP Masking + Firebase `setConsent` + Measurement Protocol Hygiene**: Use when running a same-origin edge proxy (`/metrics/*` -> sGTM), mobile Firebase apps, or server-to-server conversions via {{ GUIDE_REF('ga4-datalayer-measurement-protocol') }} and {{ GUIDE_REF('gpc-ccpa-gdpr-technical-enforcement') }}. Mask IPs at the edge on `Sec-GPC: 1` or denied consent, gate Firebase with `setConsent`, and never forward raw `ip_override` values in Measurement Protocol payloads without explicit consent.

### 5. Production Implementation Artifacts

#### Artifact 1: sGTM Custom Variable Template (`getAnonymizedIpAddress`) + `Augment event` Transformation

Create a Custom Variable Template in your sGTM server workspace (enable the **Read IP Address / `user_ip`** permission in the template's Permissions tab), then attach it to an **Augment event** Transformation scoped exclusively to Google advertising tags so GA4 server tags retain their native handling while Ads/Floodlight/DV360/SA360 receive truncated IPv4 (`/24`) or IPv6 (`/48`) addresses.

```javascript
// sGTM Custom Variable Template (Sandboxed JS)
// Name: "Anonymized Visitor IP"
// Required Template Permission: Read IP Address (user_ip)
const getAnonymizedIpAddress = require('getAnonymizedIpAddress');

// Masks IPv4 last octet to .0 (e.g. 198.51.100.42 -> 198.51.100.0)
// Masks IPv6 last 80 bits to :: (e.g. 2001:db8:cafe:1234:: -> 2001:db8:cafe::)
// Returns '::' if unavailable or invalid
return getAnonymizedIpAddress();
```

```json
{
  "transformationType": "AUGMENT_EVENT",
  "name": "Mask ip_override for Google Advertising Server Tags (Jan 2027)",
  "parametersToAugment": [
    {
      "name": "ip_override",
      "value": "{{Anonymized Visitor IP}}"
    }
  ],
  "affectedTags": [
    "GOOGLE_ADS_CONVERSION_TRACKING",
    "GOOGLE_ADS_REMARKETING",
    "FLOODLIGHT_COUNTER",
    "FLOODLIGHT_SALES",
    "DV360_TAG",
    "SA360_TAG"
  ],
  "notes": "Apply before Jan 11, 2027 so sGTM advertising tags never receive unredacted client IP addresses by default."
}
```

#### Artifact 2: Synchronous `<head>` Consent Mode v2 Bootstrap + Firebase `setConsent`

Initialize default-deny state synchronously in `<head>` prior to `gtm.js` or `gtag/js`, and synchronize mobile/web Firebase Analytics SDK consent with your CMP:

```html
<!-- Place synchronously in <head> BEFORE gtm.js or gtag/js -->
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}

  gtag('consent', 'default', {
    'ad_storage': 'denied',
    'analytics_storage': 'denied',
    'ad_user_data': 'denied',
    'ad_personalization': 'denied',
    'functionality_storage': 'denied',
    'personalization_storage': 'denied',
    'security_storage': 'granted',
    'region': ['AT','BE','BG','CH','CY','CZ','DE','DK','EE','ES','FI','FR','GB','GR','HR','HU','IE','IS','IT','LI','LT','LU','LV','MT','NL','NO','PL','PT','RO','SE','SI','SK'],
    'wait_for_update': 500
  });

  // Redact gclid, dclid, and gbraid/wbraid click IDs whenever ad_storage is denied
  gtag('set', 'ads_data_redaction', true);
  gtag('set', 'url_passthrough', false);
</script>
```

```typescript
// lib/privacy/firebase-consent-sync.ts (Firebase JS SDK v9+ Web & shared CMP contract)
import { getAnalytics, setConsent } from 'firebase/analytics';

export interface FirebaseConsentInput {
  analyticsGranted: boolean;
  adsGranted: boolean;
}

export function syncFirebaseConsent(input: FirebaseConsentInput): void {
  // Ensure Firebase SDK defaults are also set to denied in Info.plist / AndroidManifest.xml on native apps
  getAnalytics();
  setConsent({
    analytics_storage: input.analyticsGranted ? 'granted' : 'denied',
    ad_storage: input.adsGranted ? 'granted' : 'denied',
    ad_user_data: input.adsGranted ? 'granted' : 'denied',
    ad_personalization: input.adsGranted ? 'granted' : 'denied',
  });
}
```

#### Artifact 3: Edge Proxy `anonymizeIpAddress` Helper (Cloudflare Worker / Next.js Edge)

When operating a first-party proxy in front of sGTM (see {{ GUIDE_REF('server-side-gtm-architecture') }}), mask the client IP **before** writing `X-Forwarded-For` whenever `Sec-GPC: 1` is active or ad consent is denied—preventing raw visitor IPs from crossing into sGTM or downstream logs at the TCP/HTTP boundary:

```typescript
// workers/edge-ip-anonymizer.ts (Cloudflare Worker / Next.js Edge runtime)
export function anonymizeIpAddress(rawIp: string | null): string {
  if (!rawIp) return '::';
  const ip = rawIp.trim();

  // IPv4: mask last octet (/24) -> .0
  if (ip.includes('.') && !ip.includes(':')) {
    const octets = ip.split('.');
    if (octets.length === 4) {
      return `${octets[0]}.${octets[1]}.${octets[2]}.0`;
    }
    return '0.0.0.0';
  }

  // IPv6: retain first 48 bits (3 hextets) -> ::
  if (ip.includes(':')) {
    const clean = ip.split('%')[0];
    const parts = clean.split('::');
    const head = parts[0] ? parts[0].split(':').filter(Boolean) : [];
    const prefix = head.slice(0, 3);
    while (prefix.length < 3) prefix.push('0');
    return `${prefix.join(':')}::`;
  }

  return '::';
}

export function buildPrivacyPreservingForwardHeaders(
  request: Request,
  adConsentGranted: boolean
): Headers {
  const headers = new Headers(request.headers);
  const gpcActive = request.headers.get('sec-gpc') === '1';
  const rawIp =
    request.headers.get('cf-connecting-ip') ??
    request.headers.get('x-real-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0] ??
    null;

  if (rawIp) {
    const forwardedIp =
      gpcActive || !adConsentGranted ? anonymizeIpAddress(rawIp) : rawIp.trim();
    headers.set('X-Forwarded-For', forwardedIp);
  }

  return headers;
}
```

#### Artifact 4: Playwright CI Network Verification Test

Gate every release in CI with deterministic Playwright network assertions verifying pre-consent and post-consent behavior for both **Basic Mode** (zero beacons) and **Advanced Mode + sGTM** (`gcs=G100`, click-ID redaction, masked `ip_override`, and post-consent `gcs=G111`):

```typescript
// tests/e2e/privacy-ip-consent.spec.ts
import { expect, test } from '@playwright/test';

test.describe('GA4 / sGTM IP & Consent Mode v2 network proof', () => {
  test('Basic Consent Mode emits zero Google/sGTM beacons and zero tracking cookies pre-consent', async ({
    page,
  }) => {
    const collectRequests: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/g/collect') || url.includes('/metrics/')) {
        collectRequests.push(url);
      }
    });

    await page.goto('/?gclid=TestClickId123');
    await page.waitForTimeout(800);

    expect(collectRequests).toEqual([]);
    const cookies = await page.context().cookies();
    const gaCookies = cookies.filter((c) => c.name.startsWith('_ga') || c.name.startsWith('_gcl'));
    expect(gaCookies).toEqual([]);
  });

  test('Advanced Consent Mode emits gcs=G100 with redacted click IDs pre-consent and gcs=G111 post-consent', async ({
    page,
  }) => {
    const preConsentUrls: string[] = [];
    const postConsentUrls: string[] = [];
    let consented = false;

    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/g/collect') || url.includes('/metrics/')) {
        (consented ? postConsentUrls : preConsentUrls).push(url);
      }
    });

    await page.goto('/?gclid=TestClickId123');
    await page.waitForSelector('[data-testid="cmp-accept-all"]');

    // Assert cookieless default-deny ping state
    expect(preConsentUrls.length).toBeGreaterThan(0);
    for (const url of preConsentUrls) {
      const params = new URL(url).searchParams;
      expect(params.get('gcs')).toBe('G100');
      expect(url).not.toContain('TestClickId123');
      const ipOverride = params.get('ip_override') ?? params.get('uip');
      if (ipOverride) {
        expect(ipOverride).toMatch(/(\.0$|::$)/);
      }
    }

    consented = true;
    await page.click('[data-testid="cmp-accept-all"]');
    await page.waitForTimeout(800);

    expect(postConsentUrls.some((u) => new URL(u).searchParams.get('gcs') === 'G111')).toBe(true);
  });
});
```

### 6. Cross-Role Preparation, Admin Audit & Handoff Matrix

| Role | Pre-Deadline Ownership & Actions | GA4 / Google Ads / sGTM Admin Audit Checkpoints |
| :--- | :--- | :--- |
| **Digital Strategist** | Inventory all linked GA4, Firebase, Google Ads, DV360, SA360, and CM360 accounts by region (EEA/UK/CH vs. US/RoW); quantify conversion modeling impact of Track A vs. Track C. | Confirm whether GA4-to-Google Ads product links are required; flag unlinked or unused property links for removal prior to Feb 1, 2027. |
| **Legal / DPO** | Select Basic vs. Advanced Consent Mode per jurisdiction; approve privacy notice updates and IAB TCF v2.2 Feature 3 disclosures; classify HIPAA/financial properties. | Verify privacy policy discloses IP-based ad measurement and personalization and confirms whether EU UCP / HIPAA Safe Harbor requires Track B or Track C. |
| **Analytics / sGTM Engineer** | Build `Anonymized Visitor IP` Custom Variable Template (`getAnonymizedIpAddress()`) and `Augment event` `ip_override` Transformation; audit `gcd`/`gcs` propagation. | Inspect sGTM **Transformations** and **Container Preview** Event Data for Google Ads, Floodlight, DV360, and SA360 tags; verify `Google Signals` is not relied upon for Ads gating. |
| **Web / App Engineer** | Enforce synchronous `<head>` Consent Mode v2 default-deny + `ads_data_redaction: true`, edge proxy `anonymizeIpAddress` on `Sec-GPC: 1` / opt-out, and Firebase `setConsent` + native manifest defaults. | Confirm CMP fires `gtag('consent', 'update', ...)` and maps IAB TCF v2.2 Feature 3; verify Measurement Protocol payloads omit unconsented `ip_override`. |
| **QA** | Author and enforce Playwright CI network tests covering pre-consent and post-consent `/g/collect`, `/metrics/*`, cookies, `gcs`, click-ID redaction, and masked `ip_override`. | Run CI verification across EEA/UK/CH geolocation profiles and GPC-enabled browsers before releasing container or app builds. |

## Anti-Patterns & Deprecated Approaches

- **Relying on Google Signals Disabled to Block Google Ads Data Sharing**: Since June 15, 2026, Google Signals no longer governs or restricts data sharing with linked Google Ads accounts. Only Consent Mode v2 (`ad_storage`, `ad_user_data`, `ad_personalization`) and account unlinking control Ads data flow.
- **Assuming GA4's Legacy IP Dropping Blocks Google Ads IP Flow**: While GA4 continues dropping raw IPs after rough geolocation, encrypted IP addresses collected by GA4 web tags and Firebase flow automatically to linked Google Ads accounts for EEA, UK, and Switzerland traffic starting February 1, 2027.
- **Assuming sGTM Container-Wide IP Redaction Protects Google Ads Server Tags**: After January 11, 2027, sGTM switches to per-tag IP processing and passes full visitor IPs to Google Ads, DV360, SA360, and CM360 (Floodlight) server tags unless overridden with a `getAnonymizedIpAddress()` `Augment event` Transformation.
- **Searching for a GA4 or Google Ads Admin UI Opt-Out Toggle**: No global toggle exists to switch off the January 11 or February 1, 2027 IP behaviors; relying on an administrative checkbox leaves properties exposed.
- **Leaving Legacy `anonymize_ip` or Consent Mode v1 Active**: `anonymize_ip` has no effect in GA4, and Consent Mode v1 omits `ad_user_data` and `ad_personalization`, failing EU UCP enforcement.

## Enterprise & Multi-Team Delivery Considerations

- **Multi-Brand & Multi-Region Container Governance**: Separate regulated EEA/UK/CH and HIPAA storefronts from standard properties at the CMP policy and sGTM Transformation layer, using explicit `region` arrays and workspace-scoped templates stored in Git.
- **Edge & CDN Log Hygiene**: Mask `X-Forwarded-For` at the edge worker before forwarding to sGTM and disable raw IP retention in CDN/load-balancer access logs for healthcare or strict-privacy tenants so edge logs do not become an accidental shadow store of unredacted IPs.
- **Measurement Protocol & Offline Conversion Parity**: When dispatching server-side events per {{ GUIDE_REF('ga4-datalayer-measurement-protocol') }}, propagate explicit `ad_user_data` and `ad_personalization` consent flags and drop or mask `ip_override` whenever consent is absent or `Sec-GPC: 1` is detected per {{ GUIDE_REF('gpc-ccpa-gdpr-technical-enforcement') }}.
- **Pre-Deadline Staged Rollout**: Ship sGTM `getAnonymizedIpAddress()` Transformations ahead of January 11, 2027 and complete GA4/Firebase Consent Mode v2 + TCF Feature 3 audits ahead of February 1, 2027 via `dev` -> `stage` -> `prod` promotion gates.

## Verification Checklist

- [ ] All linked GA4, Firebase, Google Ads, DV360, SA360, and CM360 accounts are inventoried with Legal/DPO track selection (Track A, B, C, or D) documented.
- [ ] sGTM containers with Google Ads, DV360, SA360, or CM360 (Floodlight) server tags have an active `getAnonymizedIpAddress()` Custom Variable Template (`user_ip` permission) and `Augment event` `ip_override` Transformation verified in Tag Assistant Preview before January 11, 2027.
- [ ] Synchronous `<head>` Consent Mode v2 default-deny initialization (`ad_storage`, `analytics_storage`, `ad_user_data`, `ad_personalization`, `ads_data_redaction: true`, `wait_for_update: 500`) and Firebase `setConsent` are deployed ahead of February 1, 2027.
- [ ] CMP configurations serving EEA, UK, and Switzerland traffic disclose IAB TCF v2.2 **Feature 3** (*"Identify devices based on information transmitted automatically"*) and synchronize `tcString` / Consent Mode updates.
- [ ] Edge proxies forwarding `/metrics/*` to sGTM apply `anonymizeIpAddress` (`/24` IPv4, `/48` IPv6) on `Sec-GPC: 1` or denied ad consent before setting `X-Forwarded-For`.
- [ ] Automated Playwright CI tests confirm zero pre-consent beacons/cookies (Basic Mode) or `gcs=G100` + click-ID redaction + masked `ip_override` (Advanced + sGTM) and `gcs=G111` post-consent.
