---
name: sitecore-cdp-cloud-sdk
description: Implement Sitecore CDP behavioral tracking and identity resolution using @sitecore-cloudsdk/core and events for SitecoreAI versus @sitecore/engage for non-SitecoreAI apps.
category: cdp
guide-type: platform
platforms:
  - sitecore-cdp
  - sitecoreai
standards:
  - guest-data-model
  - stream-api
  - identity-resolution
previewFeature: false
last-verified: "2026-12"
---

# Sitecore CDP Integration with Cloud SDK and Engage SDK

Sitecore offers two distinct client/server SDK families for streaming behavioral data and resolving customer profiles into Sitecore CDP: the **Sitecore Cloud SDK** (`@sitecore-cloudsdk/core` and `@sitecore-cloudsdk/events`) for **SitecoreAI** (formerly XM Cloud) headless applications, and the standalone **Sitecore Engage SDK** (`@sitecore/engage`) for **non-SitecoreAI** applications (such as legacy Sitecore XP, third-party CMS storefronts, or custom commerce portals). Mixing both SDKs in a SitecoreAI app causes duplicate browser cookies (`sc_{sitecoreEdgeContextId}` vs `bid_{clientKey}`), split sessions, and broken personalization context.

## When to Use

- Implementing page views, custom Stream events, and `identity` calls in a SitecoreAI Next.js application using `@sitecore-content-sdk/nextjs`—paired with {{ GUIDE_REF('sitecore-xm-cloud-content-sdk') }}.
- Integrating Sitecore CDP into a non-SitecoreAI commerce storefront or external web portal using `@sitecore/engage`.
- Modeling Sitecore CDP Guest Data Model `identifiers` (`provider`, `id`) and custom `DATA` / `ORDER_CHECKOUT` Stream API events.
- Connecting CDP session context to {{ GUIDE_REF('sitecore-personalize-decision-models') }}.

## Recommended Architecture & Implementation

### 1. SitecoreAI Applications: `@sitecore-cloudsdk/core` + `@sitecore-cloudsdk/events`

For greenfield or migrated SitecoreAI projects, initialize `CloudSDK` once in a client boundary (and server middleware when running SSR personalization) using your `sitecoreEdgeContextId` and `siteName`. Never install `@sitecore/engage` alongside `@sitecore-content-sdk/*`.

```tsx
// src/components/SitecoreCloudSdkInit.tsx
'use client';

import { useEffect, useRef } from 'react';
import { CloudSDK } from '@sitecore-cloudsdk/core/browser';
import '@sitecore-cloudsdk/events/browser';

interface Props {
  edgeContextId: string;
  siteName: string;
  hasAnalyticsConsent: boolean;
}

export function SitecoreCloudSdkInit({
  edgeContextId,
  siteName,
  hasAnalyticsConsent,
}: Props) {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current || !hasAnalyticsConsent) return;
    initialized.current = true;

    CloudSDK({
      sitecoreEdgeContextId: edgeContextId,
      siteName,
      enableBrowserCookie: true,
      cookieDomain: window.location.hostname,
    })
      .addEvents()
      .initialize();
  }, [edgeContextId, siteName, hasAnalyticsConsent]);

  return null;
}
```

Dispatch `pageView`, `identity`, and custom Stream events via `@sitecore-cloudsdk/events/browser`:

```typescript
// src/lib/cdp/sitecore-events.ts
import { pageView, identity, event } from '@sitecore-cloudsdk/events/browser';

export async function trackSitecorePageView(params: {
  page: string;
  language: string;
  currency: string;
}): Promise<void> {
  await pageView({
    channel: 'WEB',
    currency: params.currency,
    language: params.language,
    page: params.page,
  });
}

export async function identifySitecoreGuest(params: {
  provider: 'email' | 'crm_id';
  id: string;
  currency: string;
  language: string;
  firstName?: string;
  lastName?: string;
}): Promise<void> {
  await identity({
    channel: 'WEB',
    currency: params.currency,
    language: params.language,
    identifiers: [
      {
        id: params.id,
        provider: params.provider,
        expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      },
    ],
    ...(params.firstName ? { firstname: params.firstName } : {}),
    ...(params.lastName ? { lastname: params.lastName } : {}),
  });
}

export async function trackSitecoreAddToCart(params: {
  sku: string;
  quantity: number;
  price: number;
  currency: string;
}): Promise<void> {
  await event({
    type: 'ADD',
    channel: 'WEB',
    currency: params.currency,
    extensionData: {
      product: {
        type: 'PRODUCT',
        item_id: params.sku,
        quantity: params.quantity,
        price: params.price,
      },
    },
  });
}
```

### 2. Non-SitecoreAI Applications: `@sitecore/engage`

When the storefront is **not** hosted on SitecoreAI (e.g., standalone Shopify/commercetools storefront or legacy XP), initialize `@sitecore/engage` using `clientKey`, `targetURL` (regional Stream API endpoint), and `pointOfSale`.

```typescript
// src/lib/cdp/sitecore-engage-client.ts
import { init, type Engage } from '@sitecore/engage';

let engagePromise: Promise<Engage> | null = null;

export function getEngageClient(): Promise<Engage> {
  if (!engagePromise) {
    engagePromise = init({
      clientKey: process.env.NEXT_PUBLIC_SITECORE_CLIENT_KEY!,
      targetURL: process.env.NEXT_PUBLIC_SITECORE_STREAM_URL!, // e.g. https://api-engage-us.sitecorecloud.io
      pointOfSale: process.env.NEXT_PUBLIC_SITECORE_POS!,
      cookieDomain: window.location.hostname,
      cookieExpiryDays: 365,
      forceServerCookieMode: false,
      webPersonalization: false,
    });
  }
  return engagePromise;
}
```

### 3. Server-Side Order Ingestion via Sitecore CDP Batch / REST API

Critical checkout confirmations (`CONFIRM`, `CHECKOUT`) should be sent from your commerce backend or order webhook using the visitor's `browserId` (`getBrowserId()` from Cloud SDK/Engage) and verified `identifiers` so browser ad-blockers never drop conversion state from the Guest Data Model.

## Anti-Patterns & Deprecated Approaches

- **Installing `@sitecore/engage` in a SitecoreAI Content SDK (`@sitecore-content-sdk/*`) application**: SitecoreAI mandates `@sitecore-cloudsdk/core` and `@sitecore-cloudsdk/events` (or Content SDK 2.0+ `@sitecore-content-sdk/events`) authenticated via `sitecoreEdgeContextId`.
- **Legacy Boxever v1.4.8 JavaScript library (`_boxeverq.push(...)`)**: Fully deprecated; migrate all Boxever queue scripts to Cloud SDK or Engage SDK.
- **Sending `IDENTITY` events with unconfigured `provider` keys**: Sitecore CDP only resolves profiles using identity rules configured under *Tenant -> Identity Rules*; mismatched `provider` strings silently fail to stitch guests.
- **Initializing `CloudSDK` before CMP consent verification**: Setting `enableBrowserCookie: true` before analytics consent violates {{ GUIDE_REF('privacy') }}.
- **Using `forceServerCookieMode` without server middleware initialization**: On Next.js server-side flows, initialize `@sitecore-cloudsdk/core/server` inside middleware so first-party `sc_{contextId}` cookies are minted consistently.

## Enterprise & Multi-Team Delivery Considerations

- **Multi-brand Point of Sale (`pointOfSale`) & `siteName` mapping**: Map each brand/locale hostname to a dedicated Sitecore CDP Point of Sale and `currency` per {{ GUIDE_REF('multi-brand-multi-locale-governance') }}.
- **Identity Rule priority & 5-rule ceiling**: Configure deterministic identity rules in Sitecore CDP in strict priority order (e.g., `crm_id` first, verified `email` second), ensuring unverified form emails do not overwrite authenticated guest records.
- **Browser ID synchronization across SSR and CSR**: When executing server-side Personalize decisions in Next.js middleware, pass the `request` and `response` objects into `CloudSDK(request, response, ...)` so browser events reuse the exact same `browserId`.
- **Guest Data Extensions capacity**: Store normalized, bounded arrays in Guest Data Extensions and archive historical order detail in your warehouse rather than bloating Guest JSON documents.

## Verification Checklist

- [ ] SitecoreAI apps exclusively use `@sitecore-cloudsdk/core` + `@sitecore-cloudsdk/events` (or Content SDK 2.0+ `@sitecore-content-sdk/events`), with zero `@sitecore/engage` or `_boxeverq` imports.
- [ ] Non-SitecoreAI apps use `@sitecore/engage` with regional `targetURL` and `pointOfSale` configured per brand/locale.
- [ ] `IDENTITY` events pass `provider` keys matching active Sitecore CDP Tenant Identity Rules.
- [ ] Consent gating prevents `CloudSDK(...).initialize()` from setting cookies or firing `VIEW` events until consent is granted.
- [ ] Server-side checkout events include the browser's `browserId` to link orders to the active web session.
