# Customer Data Platforms (CDP) and Identity Resolution Architecture

An enterprise Customer Data Platform (CDP) unifies anonymous behavioral sessions with known customer profiles across storefronts, headless DXP apps, mobile clients, and backend commerce/CRM systems. Poorly designed identity rules silently merge unrelated shoppers on shared kiosks, corporate NATs, or unverified form inputs—exposing customer PII across sessions. This discipline guide defines deterministic identity stitching, merge guardrails, first-party edge ingestion, and consent-gated profile activation.

## When to Use

- Designing an identity graph hierarchy (`anonymousId`, `customerId`, hashed email, CRM ID) across multiple brands and touchpoints.
- Preventing profile over-merging ("megaprofiles") caused by shared devices, guest checkouts, call-center impersonation, or unverified lead captures.
- Establishing first-party edge ingestion proxies and BFF identity endpoints to protect profile continuity under browser ITP restrictions.
- Selecting and integrating a representative CDP—see `segment-protocols-unify-edge` (via `npx -y modern-dx-guidance@latest retrieve "segment-protocols-unify-edge"`), `sitecore-cdp-cloud-sdk` (via `npx -y modern-dx-guidance@latest retrieve "sitecore-cdp-cloud-sdk"`), `adobe-aep-alloy-xdm` (via `npx -y modern-dx-guidance@latest retrieve "adobe-aep-alloy-xdm"`), and `optimizely-odp-identity` (via `npx -y modern-dx-guidance@latest retrieve "optimizely-odp-identity"`).

## Recommended Architecture & Implementation

### 1. Deterministic Identity Hierarchy & Merge Guardrails

Never allow probabilistic matching (IP + User-Agent) to merge authenticated customer profiles. Enforce explicit identifier tiers and cardinality caps in your BFF and CDP identity configuration:

1. **Tier 1 — Primary Immutable Key (`customer_id` / `crm_id`)**: Assigned post-authentication or account creation; cardinality 1:1 per person.
2. **Tier 2 — Verified External Key (`email_verified` / `phone_verified`)**: Only eligible to merge two profiles after authentication or OTP/link verification. Unverified newsletter or guest-checkout emails must remain `ambiguous` or scoped to a single transaction without cross-account merge.
3. **Tier 3 — Ephemeral Session Key (`anonymous_id` / `ecid` / `bid`)**: Browser-scoped first-party identifier; merged upward into a Tier 1 profile on login, and rotated on explicit logout to prevent cross-user leakage on shared devices.

```typescript
// packages/identity-contract/src/identity-guardrails.ts
export type AuthState = 'authenticated' | 'ambiguous' | 'loggedOut';

export interface IdentityClaim {
  namespace: 'customer_id' | 'email' | 'anonymous_id';
  value: string;
  authState: AuthState;
}

const BLOCKED_PLACEHOLDER_VALUES = new Set([
  'unknown',
  'null',
  'undefined',
  'na',
  'n/a',
  'guest@example.com',
  'test@test.com',
]);

export function sanitizeIdentityClaims(claims: IdentityClaim[]): IdentityClaim[] {
  return claims.filter((claim) => {
    const normalized = claim.value.trim().toLowerCase();
    if (normalized.length < 3) return false;
    if (BLOCKED_PLACEHOLDER_VALUES.has(normalized)) return false;
    // Prevent unverified emails from triggering deterministic profile merges
    if (claim.namespace === 'email' && claim.authState !== 'authenticated') {
      return false;
    }
    return true;
  });
}
```

### 2. First-Party Edge Collection & Session Rotation

Browser tracking-prevention policies cap JavaScript-set cookies (`document.cookie`) at 7 days in Safari ITP. Route CDP ingestion and identity endpoints through a first-party CDN or edge middleware (`/cdp/*` or `cdp.<domain>`) that sets `HttpOnly`, `Secure`, `SameSite=Lax` first-party cookies, and clears/rotates the anonymous ID on user sign-out:

```typescript
// src/server/cdp/session-lifecycle.ts
import { randomUUID } from 'node:crypto';

export function rotateAnonymousIdOnLogout(): {
  newAnonymousId: string;
  setCookieHeader: string;
} {
  const newAnonymousId = randomUUID();
  const setCookieHeader = [
    `dxp_anon_id=${newAnonymousId}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
    'Max-Age=31536000',
  ].join('; ');

  return { newAnonymousId, setCookieHeader };
}
```

### 3. PII Minimization & Server-Side Enrichment

Keep sensitive attributes (date of birth, full street address, payment metadata, raw PII) out of client-side CDP browser SDK payloads. Emit lightweight behavioral identifiers (`productId`, `cartId`, `orderId`) from the client, and enrich profiles asynchronously from trusted backend commerce/CRM systems per `crm-integrations` (via `npx -y modern-dx-guidance@latest retrieve "crm-integrations"`) only after verifying consent state per `privacy` (via `npx -y modern-dx-guidance@latest retrieve "privacy"`).

## Anti-Patterns & Deprecated Approaches

- **Merging profiles on unverified email addresses**: Triggers account takeover risks in personalization widgets and merges distinct household members or B2B buyers.
- **Allowing placeholder strings (`"null"`, `""`, `"0"`, `"guest"`) into `identify()`**: Collapses thousands of unrelated visitors into a single corrupted megaprofile.
- **Skipping anonymous ID rotation on logout or CSR impersonation**: Causes the next user on a shared kiosk—or a customer support rep—to inherit the previous shopper's CDP segments and cart state.
- **Passing raw PII in browser SDK traits or URL query parameters**: Exposes customer data to third-party scripts, browser extensions, and edge access logs.
- **Synchronously blocking SSR page renders on remote CDP profile lookups without strict timeouts**: Always enforce a `<50ms`–`150ms` timeout budget with graceful fallback to default segments—see `composable-architecture-boundaries` (via `npx -y modern-dx-guidance@latest retrieve "composable-architecture-boundaries"`).

## Enterprise & Multi-Team Delivery Considerations

- **Multi-brand identity isolation vs cross-brand federation**: Decide explicitly whether each brand operates an isolated CDP space/namespace or shares a parent holding-company identity graph with brand-scoped consent flags (`consent_brand_a`, `consent_brand_b`).
- **Automated DSAR deletion & suppression propagation**: Wire deletion webhooks from your privacy orchestration platform to every CDP delete/suppression API and warehouse mirror per `gpc-ccpa-gdpr-technical-enforcement` (via `npx -y modern-dx-guidance@latest retrieve "gpc-ccpa-gdpr-technical-enforcement"`).
- **Cardinality & trait explosion limits**: Cap active external IDs per profile (typically `<= 5–10` per namespace) and enforce strict schema allowlists so arbitrary key-value traits do not exhaust CDP profile quotas.
- **Observability**: Alert on sudden spikes in profile merge rate, megaprofile detection (profiles exceeding `>20` linked anonymous IDs), and consent-denied drop rates.

## Verification Checklist

- [ ] Identity sanitization rejects empty, placeholder, and unverified merge keys before calling any CDP `identify` or `identity` API.
- [ ] User logout and customer-support impersonation flows rotate the first-party anonymous identifier cookie.
- [ ] Browser-to-CDP ingestion routes over a first-party domain or same-origin proxy with `Secure; SameSite=Lax` cookies.
- [ ] Consent and `Sec-GPC: 1` state is verified server-side before dispatching profile traits or downstream activations.
- [ ] Edge profile reads enforce strict timeouts and degrade cleanly to default segments when the CDP API is unavailable.
