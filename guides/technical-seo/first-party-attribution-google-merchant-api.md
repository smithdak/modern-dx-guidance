---
name: first-party-attribution-google-merchant-api
description: Capture consent-gated first-party UTM and click-ID attribution server-side and synchronize commerce catalogs with Google Merchant API v1 (ProductInput/Product and registerGcp).
category: technical-seo
guide-type: platform
platforms:
  - google-merchant-api
  - nextjs
standards:
  - rest-api
  - gdpr
  - gpc
previewFeature: false
last-verified: "2026-12"
---

# First-Party Attribution Capture & Google Merchant API v1

Modern commerce engineering separates **consent-gated first-party attribution capture** (persisting UTM parameters and click IDs like `gclid`, `gbraid`, `wbraid`, `fbclid`, and `ttclid` server-side while keeping canonical URLs clean) from **catalog feed synchronization**, which must target **Google Merchant API v1 (`merchantapi.googleapis.com`)** following the August 2026 sunset of the legacy Content API for Shopping.

## When to Use

- Persisting UTM query parameters and click identifiers server-side on landing requests (only when user consent and `Sec-GPC` permit) for order and lead attribution.
- Migrating product feed pipelines away from the sunset Google Content API for Shopping (`shoppingcontent.googleapis.com`) to Google Merchant API v1.
- Implementing GCP project registration (`developerRegistration:registerGcp`) and `ProductInput` vs. `Product` catalog synchronization.

## Recommended Architecture & Implementation

### 1. Consent-Gated First-Party Attribution Capture

Never write advertising click IDs (`gclid`, `gbraid`, `wbraid`, `fbclid`, `ttclid`) or persistent attribution cookies when `Sec-GPC: 1` is active or advertising/analytics consent (`ad_storage`, `ad_user_data`, `analytics_storage`) is denied—see {{ GUIDE_REF('google-consent-mode-v2') }} and {{ GUIDE_REF('gpc-ccpa-gdpr-technical-enforcement') }}. When consent *is* granted, capture parameters on the server/BFF into an `HttpOnly`, `SameSite=Lax`, `Secure` first-party attribution cookie so server-side checkout and CRM integrations can reconcile conversions without fragile client `localStorage` reads.

```typescript
// lib/attribution/first-party-capture.ts
import type { NextRequest, NextResponse } from 'next/server';

export interface FirstPartyAttribution {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
  gclid?: string;
  gbraid?: string;
  wbraid?: string;
  fbclid?: string;
  ttclid?: string;
  capturedAt: string;
}

export function extractAttributionParams(
  url: URL,
  consent: { analyticsGranted: boolean; adUserDataGranted: boolean; gpcActive: boolean }
): FirstPartyAttribution | null {
  if (!consent.analyticsGranted) {
    return null;
  }

  const sp = url.searchParams;
  const attribution: FirstPartyAttribution = {
    utmSource: sp.get('utm_source') ?? undefined,
    utmMedium: sp.get('utm_medium') ?? undefined,
    utmCampaign: sp.get('utm_campaign') ?? undefined,
    utmTerm: sp.get('utm_term') ?? undefined,
    utmContent: sp.get('utm_content') ?? undefined,
    capturedAt: new Date().toISOString(),
  };

  // Click IDs for ad attribution require explicit ad_user_data consent and no GPC opt-out
  if (consent.adUserDataGranted && !consent.gpcActive) {
    attribution.gclid = sp.get('gclid') ?? undefined;
    attribution.gbraid = sp.get('gbraid') ?? undefined;
    attribution.wbraid = sp.get('wbraid') ?? undefined;
    attribution.fbclid = sp.get('fbclid') ?? undefined;
    attribution.ttclid = sp.get('ttclid') ?? undefined;
  }

  const hasAnySignal = Object.entries(attribution).some(
    ([key, val]) => key !== 'capturedAt' && val !== undefined
  );
  return hasAnySignal ? attribution : null;
}

export function persistAttributionCookie(
  res: NextResponse,
  attribution: FirstPartyAttribution
): void {
  res.cookies.set('dx_attr', JSON.stringify(attribution), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}
```

### 2. Google Merchant API v1 Migration & GCP Registration (`registerGcp`)

Google sunset the legacy **Content API for Shopping** (`shoppingcontent.googleapis.com`) in August 2026 (returning HTTP `410 Gone` with `content_api_sunset`). All product catalog pipelines must use **`merchantapi.googleapis.com`** (`v1` sub-APIs such as `/accounts/v1` and `/products/v1`).

Before making any catalog writes, an account with Merchant Center **Admin** permissions must register the calling Google Cloud Project (GCP) once via `developerRegistration:registerGcp`:

```typescript
// lib/merchant/register-gcp.ts
export async function registerGcpProjectWithMerchant(params: {
  merchantAccountId: string;
  developerEmail: string;
  gcpAccessToken: string; // OAuth2 token with https://www.googleapis.com/auth/content scope
}): Promise<void> {
  const endpoint = `https://merchantapi.googleapis.com/accounts/v1/accounts/${params.merchantAccountId}/developerRegistration:registerGcp`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.gcpAccessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      developerEmail: params.developerEmail,
    }),
  });

  if (!response.ok) {
    throw new Error(`Merchant API registerGcp failed: ${response.status} ${await response.text()}`);
  }
}
```

### 3. Two-Resource Catalog Model: `ProductInput` (Write) vs. `Product` (Read)

Merchant API v1 separates raw merchant writes (`ProductInput`) from Google's processed catalog state (`Product`, which merges supplemental feeds, account rules, and status diagnostics):

- **Write via `ProductInput`**: `POST https://merchantapi.googleapis.com/products/v1/accounts/{account}/productInputs:insert?dataSource={dataSourceResourceName}` (or `PATCH` with `updateMask` for incremental price/availability updates).
- **Read via `Product`**: `GET https://merchantapi.googleapis.com/products/v1/accounts/{account}/products/{productName}` to verify approval status and destination eligibility.

```typescript
// lib/merchant/product-input-sync.ts
export interface MerchantProductInputPayload {
  offerId: string;
  contentLanguage: string; // e.g., 'en'
  feedLabel: string;       // e.g., 'US'
  productAttributes: {
    title: string;
    description: string;
    link: string;
    imageLink: string;
    availability: 'IN_STOCK' | 'OUT_OF_STOCK' | 'PREORDER';
    condition: 'NEW' | 'REFURBISHED' | 'USED';
    price: {
      amountMicros: string; // Integer micros as string (e.g., "149990000" for 149.99)
      currencyCode: string; // ISO-4217 e.g., 'USD'
    };
    gtins?: string[];
    brand?: string;
  };
}

export async function upsertMerchantProductInput(params: {
  merchantAccountId: string;
  dataSourceName: string; // e.g., accounts/123456/dataSources/987654
  payload: MerchantProductInputPayload;
  accessToken: string;
}): Promise<{ name: string }> {
  const url = new URL(
    `https://merchantapi.googleapis.com/products/v1/accounts/${params.merchantAccountId}/productInputs:insert`
  );
  url.searchParams.set('dataSource', params.dataSourceName);

  const response = await fetch(url.toString(), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params.payload),
  });

  if (!response.ok) {
    throw new Error(`ProductInput insert failed: ${response.status} ${await response.text()}`);
  }
  return (await response.json()) as { name: string };
}
```

## Anti-Patterns & Deprecated Approaches

- **Calling Legacy `shoppingcontent.googleapis.com/content/v2.1/...`**: Legacy Content API for Shopping is sunset (`410 Gone` / `content_api_sunset`); migrate all catalog, inventory, and account integrations to `merchantapi.googleapis.com`.
- **Omitting `developerRegistration:registerGcp`**: Unregistered GCP projects receive `401 UNAUTHENTICATED` or registration errors against Merchant API v1 endpoints.
- **Overwriting `offerId` Ownership Across Multiple `dataSource` Feeds**: Inserting an existing `offerId` under a different `dataSource` transfers ownership and can drop attributes; enforce deterministic `dataSource` partitioning per primary/supplemental feed.
- **Writing Click IDs (`gclid`, `fbclid`, `ttclid`) Before Consent or Under `Sec-GPC: 1`**: Violates GDPR and CCPA/CPRA opt-out rules; always gate click-ID capture behind verified consent and GPC checks.

## Enterprise & Multi-Team Delivery Considerations

- **Event-Driven Inventory & Price Sync**: Trigger incremental `productInputs:insert` or `patch` jobs from PIM/commerce inventory-change webhooks using queues with backoff rather than polling full catalogs hourly.
- **Canonical & Structured Data Consistency**: Ensure `productAttributes.link`, `price`, and `availability` in `ProductInput` match the server-rendered PDP JSON-LD ({{ GUIDE_REF('structured-data-json-ld') }}) and normalized canonical URLs ({{ GUIDE_REF('sitemaps-robots-hreflang-canonicals') }}) so Google Merchant Center automated crawls never flag mismatches.
- **First-Party Attribution Retention**: Expire attribution cookies at 30–90 days and forward attribution metadata to GA4 Measurement Protocol or CRM only when server-side consent verification passes.

## Verification Checklist

- [ ] No codebase references remain to `shoppingcontent.googleapis.com` or Content API for Shopping `v2`/`v2.1`.
- [ ] The calling GCP project is bound to the Merchant Center account via `developerRegistration:registerGcp`.
- [ ] Catalog writes target `merchantapi.googleapis.com/products/v1/accounts/{account}/productInputs:insert` with explicit `dataSource`, `offerId`, `contentLanguage`, `feedLabel`, and integer `amountMicros`.
- [ ] First-party attribution capture suppresses click IDs (`gclid`, `gbraid`, `wbraid`, `fbclid`, `ttclid`) whenever `Sec-GPC: 1` is present or `ad_user_data` consent is denied.
