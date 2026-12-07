---
name: martech-privacy-telemetry
description: Engineering-facing Martech, privacy compliance, CDP identity, edge experimentation, CRM/webhook integration, and technical SEO skill covering Consent Mode v2, TCF v2.2/GPP/Sec-GPC, 2027 GA4-to-Ads & sGTM IP consent governance, GA4 Measurement Protocol v2, sGTM, RudderStack, Snowplow, Segment, Sitecore CDP/Cloud SDK, Adobe AEP alloy.js, Optimizely ODP, Vercel Flags SDK, Optimizely FX, LaunchDarkly, HubSpot/Marketo/SFMC APIs, JSON-LD, and Google Merchant API v1. Trigger when implementing telemetry, privacy gating, personalization, CRM webhooks, or SEO feeds. DO NOT trigger for paid media buying, campaign calendars, email creative/copywriting, or social media tooling.
---

# Martech, Privacy & Telemetry

Use this skill when implementing consent enforcement, typed analytics and server-side GTM, CDP identity resolution, zero-flicker experimentation, resilient CRM/webhook pipelines, or technical SEO & product feeds.

## Core Engineering Principles

1. **Default-deny privacy enforcement**: Initialize Google Consent Mode v2 (`ad_storage`, `analytics_storage`, `ad_user_data`, `ad_personalization` set to `"denied"` with `wait_for_update`) before loading tags, respect `Sec-GPC: 1` / `navigator.globalPrivacyControl`, and verify consent server-side before dispatching Measurement Protocol, CDP, or CRM events.
2. **First-party server-side collection & deduplication**: Route telemetry through a first-party domain (`metrics.<domain>`), enforce deterministic `event_id` / `transaction_id` deduplication between browser and server, and strip raw PII before forwarding to analytics tags.
3. **Zero-flicker experimentation**: Bucket experiments in Edge Middleware or SSR before cache lookup—never hide the document with synchronous anti-flicker CSS timeouts.
4. **Resilient CRM & feed pipelines**: Verify webhook HMAC signatures (`X-HubSpot-Signature-v3`), enqueue writes with idempotency keys and `Retry-After` backoff, and target current APIs (Google Merchant API v1 `merchantapi.googleapis.com` rather than deprecated Content API for Shopping).
5. **2027 GA4-to-Ads & sGTM IP consent governance**: Account for Jan 11, 2027 (sGTM per-tag full IP default requiring a `getAnonymizedIpAddress()` Custom Variable Template + `Augment event` `ip_override` Transformation) and Feb 1, 2027 (GA4/Firebase EEA/UK/CH IP flow to linked Google Ads requiring Consent Mode v2 + IAB TCF v2.2 Feature 3). Run `retrieve "google-analytics-ads-ip-consent-governance"` for full remediation steps.

## Reference Guides

Read the relevant reference file before writing implementation code:

- [Consent Management & Privacy Compliance](references/consent-privacy-compliance.md) — Consent Mode v2 (Basic vs Advanced), OneTrust/Cookiebot/Usercentrics gating, IAB TCF v2.2 (`__tcfapi`), IAB GPP (`__gpp`), `Sec-GPC` & GDPR/CCPA server-side enforcement.
- [Analytics, sGTM & CDP Identity](references/analytics-sgtm-and-cdps.md) — Typed GA4 `dataLayer` & Measurement Protocol v2, sGTM transformations, RudderStack/Snowplow Iglu/OpenTelemetry, Segment Edge SDK/Protocols, Sitecore Cloud SDK vs Engage, Adobe AEP (`@adobe/alloy` + XDM), and Optimizely ODP.
- [Edge Experimentation, CRM Webhooks & Technical SEO](references/experimentation-crm-and-seo.md) — Edge Middleware & Vercel Flags SDK, Optimizely FX v6+, Sitecore Personalize, LaunchDarkly; HubSpot CRM/Forms v3 (`X-HubSpot-Signature-v3`), Marketo & SFMC rate-limit queues; JSON-LD, sharded sitemaps, first-party click-ID attribution, and Google Merchant API v1.

## Companion Full-Corpus CLI

If `modern-dx-guidance` is installed, search or retrieve full topic guides via:

```sh
npx -y modern-dx-guidance@latest search "google consent mode v2"
npx -y modern-dx-guidance@latest retrieve "google-consent-mode-v2,server-side-gtm-architecture"
```

On Windows PowerShell use `npx.cmd`; in pnpm workspaces use `pnpx`; in air-gapped environments use `npx --offline` or run `node <installed-skill-dir>/modern-dx.mjs ...`.

## Scope Exclusions

**DO NOT trigger / Out of scope**: Paid media buying/bidding, campaign calendars/operations, email copywriting/HTML newsletter creative workflows, and social media scheduling/community management.
