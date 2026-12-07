---
name: server-side-gtm-architecture
description: Deploy server-side Google Tag Manager on a first-party subdomain or same-origin proxy with Transformations for PII redaction and Consent Mode v2 gcs/gcd forwarding.
category: analytics
guide-type: platform
platforms:
  - sgtm
  - gtm
  - cloudflare
  - gcp
standards:
  - consent-mode-v2
  - first-party-cookies
  - itp-mitigation
previewFeature: false
last-verified: "2026-12"
---

# Server-Side Google Tag Manager (sGTM) Architecture

Server-side Google Tag Manager (sGTM) moves third-party vendor script execution and network fan-out from the user's browser into a dedicated server container. When routed through a first-party domain (`metrics.<domain>`) or same-origin edge proxy (`https://<domain>/metrics`), sGTM reduces client JavaScript payloads, enforces centralized PII redaction via Transformations, and ensures downstream tags honor Google Consent Mode v2 (`gcs` and `gcd`) signals.

## When to Use

- Consolidating multiple browser telemetry pixels into a single first-party GA4 or Data Client HTTP stream to improve INP and LCP.
- Enforcing server-side PII stripping or SHA-256 hashing before forwarding telemetry to third-party endpoints.
- Preserving first-party analytics cookies under browser tracking protections (Safari ITP) via same-site DNS or edge-worker proxying.
- Propagating Consent Mode v2 (`gcs`/`gcd`) state from browser CMPs into server-side vendor tags—paired with {{ GUIDE_REF('google-consent-mode-v2') }}, {{ GUIDE_REF('cmp-tcf-gpp-implementation') }}, and {{ GUIDE_REF('google-analytics-ads-ip-consent-governance') }}.

## Recommended Architecture & Implementation

### 1. First-Party Endpoint & Same-Origin Edge Routing

Host the sGTM tagging server on a dedicated first-party subdomain (e.g., `metrics.example.com`) or proxy a same-origin path (`/metrics/*`) through your CDN/edge layer (Cloudflare Workers, Vercel Routing Middleware, or Fastly). Same-origin proxying ensures cookies set by sGTM (`FPID`, `_ga`) share the exact origin IP/TLS posture and avoid CNAME-cloaking caps.

```typescript
// workers/sgtm-proxy.ts (Cloudflare Worker / Edge Proxy forwarding /metrics/* to sGTM)
export interface Env {
  SGTM_ORIGIN: string; // e.g. "https://sgtm-prod.internal.example.com"
}

function anonymizeIpAddress(rawIp: string): string {
  const ip = rawIp.trim();
  if (ip.includes('.') && !ip.includes(':')) {
    const octets = ip.split('.');
    return octets.length === 4 ? `${octets[0]}.${octets[1]}.${octets[2]}.0` : '0.0.0.0';
  }
  if (ip.includes(':')) {
    const clean = ip.split('%')[0];
    const head = (clean.split('::')[0] ?? '').split(':').filter(Boolean).slice(0, 3);
    while (head.length < 3) head.push('0');
    return `${head.join(':')}::`;
  }
  return '::';
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const incomingUrl = new URL(request.url);
    if (!incomingUrl.pathname.startsWith('/metrics')) {
      return fetch(request);
    }

    const upstreamUrl = new URL(env.SGTM_ORIGIN);
    upstreamUrl.pathname = incomingUrl.pathname.replace(/^\/metrics/, '') || '/';
    upstreamUrl.search = incomingUrl.search;

    const headers = new Headers(request.headers);
    const clientIp = request.headers.get('CF-Connecting-IP');
    const strictPrivacyOptOut =
      request.headers.get('Sec-GPC') === '1' ||
      request.headers.get('X-Privacy-Opt-Out') === '1';

    if (clientIp) {
      headers.set(
        'X-Forwarded-For',
        strictPrivacyOptOut ? anonymizeIpAddress(clientIp) : clientIp
      );
    }
    // Preserve original host for sGTM Client host matching if configured
    headers.set('X-Forwarded-Host', incomingUrl.host);

    const upstreamReq = new Request(upstreamUrl.toString(), {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
      redirect: 'manual',
    });

    const response = await fetch(upstreamReq);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  },
};
```

Configure the Web GTM GA4 Google Tag with `server_container_url: 'https://www.example.com/metrics'` (or `https://metrics.example.com`) and enable `first_party_collection: true`.

### 2. Parsing `gcs` and `gcd` Consent Signals in sGTM

When `gtag.js` or Web GTM sends requests to sGTM, it appends Consent Mode parameters:

- **`gcs`**: Legacy 4-character status (`G111` = `ad_storage` granted & `analytics_storage` granted; `G100` = both denied).
- **`gcd`**: Detailed Consent Mode v2 parameter encoding `ad_storage`, `analytics_storage`, `ad_user_data`, and `ad_personalization`, including whether each state is default or user-updated (for example, `13l3l3l3l1` vs `13p3p3p3p1`).

The sGTM **GA4 Client** stores `gcs` in Event Data (`x-ga-gcs`) and exposes `gcd` on the incoming request. Native Google server tags read these automatically (sending cookieless modeled pings when denied in Advanced Consent Mode), whereas non-Google tags and custom HTTP webhooks **do not** inspect `gcs`/`gcd` automatically and must be explicitly gated.

```javascript
// sGTM Custom Variable Template (Sandboxed JS) to decode Consent Mode v2 state
const getEventData = require('getEventData');
const getRequestQueryParameter = require('getRequestQueryParameter');

const gcd = getEventData('x-ga-gcd') || getRequestQueryParameter('gcd') || '';
const gcs = getEventData('x-ga-gcs') || getRequestQueryParameter('gcs') || '';

// Check explicit grant on analytics_storage (index 2 in gcs G1<ad><analytics>)
// and verify gcd is present when Consent Mode v2 is active.
const analyticsGranted = gcs.length >= 4 && gcs.charAt(3) === '1';
const adStorageGranted = gcs.length >= 4 && gcs.charAt(2) === '1';

// For non-Google tags, require explicit positive consent; fail closed if unknown
return {
  analyticsGranted: analyticsGranted,
  adStorageGranted: adStorageGranted,
  hasGcdV2: gcd.length > 0,
};
```

### 3. sGTM Transformations for PII Redaction, Consent & Jan 11, 2027 IP Governance

Starting **January 11, 2027**, sGTM shifts from container-wide IP redaction to per-tag IP processing: Google Ads, DV360, SA360, and CM360 (Floodlight) server tags receive **full visitor IP addresses by default** (while GA4 server tags retain partial redaction), with no global UI opt-out toggle. Use **sGTM Transformations** (*Exclude Parameters* and *Augment event*) to enforce privacy invariants centrally before Server Tags execute (see {{ GUIDE_REF('google-analytics-ads-ip-consent-governance') }} for the full rollout matrix and Playwright CI proof):

1. **Always-on PII Exclusion Transformation**: Strip raw `email`, `phone`, `first_name`, `last_name`, and `street` keys from Event Data on all tags unless explicitly allowlisted for an authenticated server integration.
2. **January 11, 2027 Advertising Tag IP Truncation (`getAnonymizedIpAddress()` -> `ip_override`)**: Create a Custom Variable Template calling `require('getAnonymizedIpAddress')()` (with Read IP Address / `user_ip` permission) and apply an **Augment event** Transformation setting `ip_override` scoped to Google Ads, Floodlight/CM360, DV360, and SA360 tags when truncated IP processing is required.
3. **Consent-Denied IP & Identifier Stripping**: When `ad_user_data` or `analytics_storage` is denied (or `Sec-GPC: 1` is present on the incoming HTTP request), apply a Transformation removing `ip_override`, `user_id`, and `client_id` overrides for non-Google tags, and block firing of third-party vendor tags via an exception trigger.

```javascript
// sGTM Custom Variable Template: "Anonymized Visitor IP" (requires user_ip permission)
const getAnonymizedIpAddress = require('getAnonymizedIpAddress');
return getAnonymizedIpAddress();
```

```json
{
  "transformationType": "AUGMENT_EVENT",
  "name": "Mask ip_override for Google Ads / Floodlight / DV360 / SA360",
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
  ]
}
```

```json
{
  "transformationType": "EXCLUDE_PARAMETERS",
  "name": "Strip Raw PII & IP When Consent Denied",
  "excludedParameters": [
    "ip_override",
    "user_data.email_address",
    "user_data.phone_number",
    "user_id"
  ],
  "affectedTags": ["ALL_NON_GOOGLE_TAGS"],
  "condition": {
    "variable": "Consent - Ad User Data Granted",
    "operator": "EQUALS",
    "value": "false"
  }
}
```

## Anti-Patterns & Deprecated Approaches

- **Assuming third-party sGTM tags obey `gcs`/`gcd` automatically**: Only native Google server tags interpret Consent Mode v2 signals out of the box; third-party vendor tags require explicit triggers and Transformations.
- **Serving sGTM from default `*.appspot.com` or `*.run.app` domains**: Third-party server domains lose first-party cookie durability and are blocked by privacy filters.
- **Blocking all requests to sGTM client-side when using Advanced Consent Mode**: If you require Google's cookieless behavioral modeling pings, allow consent-denied hits to reach sGTM while enforcing hard opt-in blocks inside sGTM for non-Google tags (or use Basic Consent Mode client gating if legal policy requires zero pings).
- **Running single-instance sGTM without autoscaling**: Treating sGTM like a low-traffic cron box causes 502 timeouts during storefront traffic spikes; deploy multi-region or autoscaling Cloud Run / Kubernetes replicas with health checks (`/healthy`).
- **Passing unredacted raw PII in query strings**: Query parameters (`?email=...`) appear in CDN, load balancer, and proxy access logs before sGTM Transformations run.

## Enterprise & Multi-Team Delivery Considerations

- **Infrastructure as Code & container parity**: Manage sGTM container exports (`container.json`), custom templates, and Transformations in Git alongside Terraform/Pulumi definitions for Cloud Run or worker proxies, deploying sequentially across `dev` -> `stage` -> `prod`.
- **Preview & Debug isolation**: Restrict sGTM Preview server access (`X-Gtm-Server-Preview`) behind IAM/VPN or signed preview headers in non-production environments; never leave the preview container exposed without authentication.
- **Multi-brand routing**: Route multiple brand domains through brand-specific sGTM Clients or tag configurations keyed on `page_hostname` / `x-forwarded-host`, avoiding cross-brand credential leakage.
- **Latency & availability**: Set aggressive upstream timeouts (e.g., 1,500–2,000 ms) in vendor server tags so slow third-party APIs do not exhaust sGTM worker concurrency.

## Verification Checklist

- [ ] Web GTM / `gtag.js` sends hits to a first-party endpoint (`metrics.<domain>` or `/metrics`) over HTTPS rather than `www.google-analytics.com`.
- [ ] sGTM Preview Event Data displays `x-ga-gcs` and `gcd` parameters updating dynamically on CMP banner accept/reject actions.
- [ ] Non-Google server tags have explicit consent triggers and do not fire when consent is denied or `Sec-GPC: 1` is present.
- [ ] sGTM Transformations strip `ip_override` and sensitive user attributes before dispatching to restricted destinations, and an `Augment event` `ip_override` Transformation using `getAnonymizedIpAddress()` governs Google Ads, DV360, SA360, and CM360 server tags ahead of January 11, 2027.
- [ ] Health endpoint (`/healthy`) returns `200 OK` across autoscaled server instances with zero PII logged in proxy access logs.
