---
name: adobe-aep-alloy-xdm
description: Implement Adobe Experience Platform Web SDK (@adobe/alloy), Edge Network Datastreams, XDM schemas, identityMap, and ECID idMigrationEnabled replacing legacy Adobe libraries.
category: cdp
guide-type: platform
platforms:
  - adobe-aep
  - adobe-edge-network
  - adobe-analytics
  - adobe-target
standards:
  - xdm
  - ecid
  - first-party-domain
previewFeature: false
last-verified: "2026-12"
---

# Adobe Experience Platform Web SDK (`@adobe/alloy`), Edge Network, and XDM

The Adobe Experience Platform (AEP) Web SDK (`@adobe/alloy` / `alloy.js`) consolidates Adobe Analytics, Adobe Target, Audience Manager, and Real-Time CDP into a single lightweight client library communicating with the **Adobe Experience Platform Edge Network** (`edge.adobedc.net` or a first-party CNAME). Sending standardized **Experience Data Model (XDM)** payloads through Edge **Datastreams** eliminates multi-library waterfalls (`AppMeasurement.js`, `at.js`, `VisitorAPI.js`) and moves vendor fan-out to Adobe's edge infrastructure.

## When to Use

- Greenfield or modernized Adobe Experience Cloud deployments sending behavioral and commerce data to AEP Real-Time CDP, Customer Journey Analytics (CJA), Adobe Analytics, or Adobe Target.
- Migrating away from legacy `AppMeasurement.js`, `at.js`, and `VisitorAPI.js` (`Visitor.getInstance`) while preserving existing Experience Cloud IDs (ECIDs) via `idMigrationEnabled`.
- Configuring XDM `identityMap` namespaces (`ECID`, `Email`, `CRM_ID`) with explicit `authenticatedState` flags.
- Pairing AEP Edge Network collection with {{ GUIDE_REF('adobe-commerce-dropins-mesh') }} or {{ GUIDE_REF('aem-edge-delivery-services') }}.

## Recommended Architecture & Implementation

### 1. Installing & Configuring `@adobe/alloy`

Install `@adobe/alloy` directly as a typed npm dependency (or load via Adobe Experience Platform Data Collection Tags). Configure `configure` once at startup with your **Datastream ID**, **IMS Org ID**, first-party `edgeDomain` (if CNAME provisioned), `defaultConsent`, and migration flags when transitioning from legacy libraries.

```typescript
// src/lib/cdp/adobe-alloy.ts
import { createInstance, type AlloyInstance } from '@adobe/alloy';

let alloyInstance: AlloyInstance | null = null;

export async function initAdobeAlloy(params: {
  datastreamId: string;
  orgId: string;
  edgeDomain?: string; // e.g. "metrics.example.com" (CNAME to edge.adobedc.net)
  isMigratingFromLegacy: boolean;
  initialConsent: 'in' | 'out' | 'pending';
}): Promise<AlloyInstance> {
  if (alloyInstance) return alloyInstance;

  const alloy = createInstance({ name: 'alloy' });

  await alloy('configure', {
    datastreamId: params.datastreamId,
    orgId: params.orgId,
    ...(params.edgeDomain ? { edgeDomain: params.edgeDomain } : {}),
    // Default-deny / pending until CMP updates consent
    defaultConsent: params.initialConsent,
    // Read/write legacy AMCV_<orgId> cookies only during migration window
    idMigrationEnabled: params.isMigratingFromLegacy,
    targetMigrationEnabled: params.isMigratingFromLegacy,
    thirdPartyCookiesEnabled: false,
    clickCollectionEnabled: true,
    onBeforeEventSend: (content) => {
      // Centralized client-side PII hygiene guardrail
      if (content.xdm?.web?.webPageDetails?.URL) {
        const cleanUrl = new URL(content.xdm.web.webPageDetails.URL);
        cleanUrl.searchParams.delete('email');
        cleanUrl.searchParams.delete('token');
        content.xdm.web.webPageDetails.URL = cleanUrl.toString();
      }
    },
  });

  alloyInstance = alloy;
  return alloy;
}
```

### 2. Syncing CMP Consent with `setConsent`

When your CMP (OneTrust, Cookiebot, Usercentrics) resolves consent, invoke `alloy('setConsent', ...)` using the Adobe 2.0 standard or IAB TCF v2.2 string—see {{ GUIDE_REF('cmp-tcf-gpp-implementation') }}:

```typescript
// src/lib/cdp/adobe-consent.ts
import type { AlloyInstance } from '@adobe/alloy';

export async function updateAdobeConsent(
  alloy: AlloyInstance,
  granted: boolean,
): Promise<void> {
  await alloy('setConsent', {
    consent: [
      {
        standard: 'Adobe',
        version: '2.0',
        value: {
          general: granted ? 'in' : 'out',
        },
      },
    ],
  });
}
```

### 3. Sending XDM Events with `identityMap`

Structure every `sendEvent` payload strictly against your registered AEP **XDM ExperienceEvent** schema. Always include `authenticatedState` (`authenticated`, `ambiguous`, or `loggedOut`) and set `primary: true` only on the authoritative namespace per event.

```typescript
// src/lib/cdp/adobe-xdm-events.ts
import type { AlloyInstance } from '@adobe/alloy';

export async function sendXdmPurchaseEvent(
  alloy: AlloyInstance,
  input: {
    orderId: string;
    currency: string;
    total: number;
    crmId?: string;
    hashedEmailSha256?: string;
    items: Array<{ sku: string; name: string; quantity: number; priceTotal: number }>;
  },
): Promise<void> {
  const identityMap: Record<
    string,
    Array<{ id: string; authenticatedState: 'authenticated' | 'ambiguous' | 'loggedOut'; primary?: boolean }>
  > = {};

  if (input.crmId) {
    identityMap['CRM_ID'] = [
      { id: input.crmId, authenticatedState: 'authenticated', primary: true },
    ];
  }
  if (input.hashedEmailSha256) {
    identityMap['Email_LC_SHA256'] = [
      {
        id: input.hashedEmailSha256,
        authenticatedState: input.crmId ? 'authenticated' : 'ambiguous',
        primary: !input.crmId,
      },
    ];
  }

  await alloy('sendEvent', {
    xdm: {
      eventType: 'commerce.purchases',
      identityMap,
      commerce: {
        order: {
          purchaseID: input.orderId,
          priceTotal: input.total,
          currencyCode: input.currency,
        },
        purchases: { value: 1 },
      },
      productListItems: input.items.map((item) => ({
        SKU: item.sku,
        name: item.name,
        quantity: item.quantity,
        priceTotal: item.priceTotal,
        currencyCode: input.currency,
      })),
    },
  });
}
```

### 4. Server-Side Edge Network API & Datastream Overrides

For backend order confirmations or Edge SSR personalization, send XDM events directly to the **AEP Edge Network Server API** (`https://edge.adobedc.net/ee/v2/interact?datastreamId=...`) and configure Datastream server-side forwarding for Adobe Analytics, Real-Time CDP, or event forwarding destinations without shipping additional browser code.

## Anti-Patterns & Deprecated Approaches

- **Running `AppMeasurement.js`, `at.js`, or `VisitorAPI.js` (`Visitor.getInstance`) in new builds**: Legacy libraries execute redundant sequential network calls and are superseded by `@adobe/alloy`.
- **Leaving `idMigrationEnabled: true` enabled forever on greenfield sites**: Only enable ECID cookie migration when transitioning an existing `AMCV_<orgId>` implementation; disable it on greenfield sites to avoid legacy cookie overhead.
- **Populating unhashed raw emails in `identityMap` with `primary: true` during guest browsing**: Hash lowercase emails (`SHA-256`) and mark unauthenticated captures as `authenticatedState: "ambiguous"` to comply with {{ GUIDE_REF('cdp') }}.
- **Bypassing `defaultConsent: "pending"`**: Without `"pending"`, `alloy.js` dispatches hits and writes `kndctr_*` cookies before the user interacts with the CMP banner.
- **Ignoring Datastream field-group validation**: Sending arbitrary unmapped keys under `xdm` causes AEP schema ingestion errors and silent record drops in Real-Time CDP datasets.

## Enterprise & Multi-Team Delivery Considerations

- **First-Party CNAME (`edgeDomain`)**: Provision a first-party CNAME pointing to Adobe's Edge Network (`metrics.<brand>.com`) to preserve FPID/ECID cookie longevity in Safari ITP.
- **Environment Datastreams**: Maintain separate Datastream IDs for `dev`, `stage`, and `prod` mapped to separate AEP Sandboxes (`dev`, `prod`) so QA testing never triggers production Real-Time CDP segments.
- **Merge Policy & Identity Namespace governance**: Align XDM schema field groups (`Profile` + `ExperienceEvent`) and Identity Namespaces centrally in AEP before storefront or commerce teams emit `identityMap` payloads.
- **AEP Assurance & Edge Logs**: Require Adobe Experience Platform Assurance session validation in staging pull requests before promoting schema changes.

## Verification Checklist

- [ ] Application uses `@adobe/alloy` (`configure`, `sendEvent`, `setConsent`) with zero legacy `AppMeasurement`, `at.js`, or `Visitor.getInstance` code.
- [ ] `defaultConsent` is set to `'pending'` (or `'out'`) until CMP confirmation updates `setConsent`.
- [ ] `idMigrationEnabled` is configured intentionally (`true` only during active `AMCV_` cookie migration).
- [ ] All `sendEvent` payloads validate cleanly against the target Datastream XDM Schema in AEP Assurance with zero ingestion warnings.
- [ ] `identityMap` entries specify accurate `authenticatedState` values and avoid unhashed PII where hashed namespaces are required.
