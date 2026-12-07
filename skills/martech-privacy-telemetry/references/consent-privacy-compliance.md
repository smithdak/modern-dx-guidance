# Consent Management & Privacy Compliance

## 1. Google Consent Mode v2 (Default-Deny Before Tags)

Always initialize all four required Consent Mode v2 signals (`ad_storage`, `analytics_storage`, `ad_user_data`, `ad_personalization`) **before** loading `gtag.js` or GTM:

```ts
// Runs synchronously in <head> before gtag/GTM
window.dataLayer = window.dataLayer || [];
function gtag(...args: unknown[]) {
  window.dataLayer.push(args);
}

gtag("consent", "default", {
  ad_storage: "denied",
  analytics_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
  wait_for_update: 500,
});
```

- **Basic Consent Mode**: GTM/tags remain completely blocked until the CMP grants consent; zero cookieless pings are emitted when denied.
- **Advanced Consent Mode**: `gtag.js` loads after `consent default` and sends cookieless, modeled pings when denied—ensure legal sign-off per jurisdiction before choosing Advanced over Basic.
- **CMP Integration (OneTrust / Cookiebot / Usercentrics)**: Subscribe to the CMP's consent-change callback (`OptanonWrapper` / `OnConsentChanged` / `UC_UI_CMP_EVENT`) and call `gtag("consent", "update", { ... })` immediately upon preference updates.

## 2. IAB TCF v2.2 & IAB GPP

- **EEA / UK (IAB TCF v2.2)**: Read the encoded TC String via `window.__tcfapi("addEventListener", 2, (tcData, success) => ...)` on `tcloaded` / `useractioncomplete` rather than parsing raw CMP cookies directly.
- **Multi-Jurisdiction US States (IAB GPP)**: Read the GPP string and applicable section IDs via `window.__gpp("addEventListener", (evt) => ...)` and honor state-specific opt-outs before advertising/profiling events execute.

## 3. Global Privacy Control (`Sec-GPC`) & Server-Side Verification

Honor both the HTTP `Sec-GPC: 1` request header on server routes/edge middleware and `navigator.globalPrivacyControl === true` in the browser as binding opt-outs of sale/sharing/targeted advertising (`ad_storage`, `ad_user_data`, `ad_personalization` forced to `"denied"`).

```ts
// Server middleware / API route consent guard
export function isGpcOptOut(headers: Headers): boolean {
  return headers.get("sec-gpc") === "1";
}
```

## 4. 2027 GA4 -> Google Ads & sGTM IP Consent Governance

- **June 15, 2026 (Google Signals uncoupling)**: Google Signals no longer suppresses Google Ads data collection from GA4; Consent Mode v2 (`ad_storage`, `ad_user_data`, `ad_personalization`) is the sole Ads control.
- **August 3, 2026 (IAB TCF v2.2 Feature 3)**: EEA/UK/CH properties using TCF must disclose **Feature 3** ("Precise geolocation data, and identification through device scanning") or configure explicit vendor consent exclusions.
- **Jan 11, 2027 (sGTM per-tag full IP default)**: Server-side GTM shifts to per-tag IP processing where Google Ads, DV360, SA360, and CM360 tags receive full visitor IP addresses by default unless overridden via an `Augment event` `ip_override` Transformation.
- **Feb 1, 2027 (GA4/Firebase -> Google Ads IP flow)**: GA4 and Firebase begin forwarding encrypted visitor IP addresses to linked Google Ads accounts in EEA/UK/CH when `ad_user_data` and `ad_personalization` are granted.
- **Mandatory controls**: Run synchronous default-deny Consent Mode v2 with `gtag("set", "ads_data_redaction", true)` before tags load, wire Firebase `Analytics.setConsent(...)` in native apps, and enforce Basic Consent Mode (or unlink GA4 -> Google Ads) for HIPAA-covered or strict zero-beacon postures.

## Anti-Patterns & Deprecated Approaches

- **Do NOT use Consent Mode v1** omitting `ad_user_data` and `ad_personalization`.
- **Do NOT call `gtag("config", ...)` before `gtag("consent", "default", ...)`**.
- **Do NOT fire Measurement Protocol v2, CDP `track`, or CRM lead-sync events server-side** without verifying persisted user consent state and `Sec-GPC`.

## Verification Checklist

- [ ] `gtag("consent", "default", ...)` sets all 4 v2 keys to `"denied"` before `gtm.js`/`gtag.js` loads.
- [ ] `Sec-GPC: 1` and `navigator.globalPrivacyControl` override ad/sharing consent to `"denied"`.
- [ ] Server-side event forwarders enforce consent flags before sending data to external vendors.
