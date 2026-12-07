---
name: structured-data-json-ld
description: Render type-safe Schema.org JSON-LD in SSR HTML for Product, Offer, MerchantReturnPolicy, OfferShippingDetails, AggregateRating, BreadcrumbList, Organization, Article, and FAQPage.
category: technical-seo
guide-type: pattern
platforms:
  - nextjs
  - google-search-central
standards:
  - schema-org
  - json-ld
previewFeature: false
last-verified: "2026-12"
---

# Server-Rendered Schema.org JSON-LD Structured Data

Structured data in JSON-LD format powers Google Search rich results, merchant listings, and knowledge graph entity linking across commerce and content-heavy DXP sites. Rendering deterministic, XSS-safe `@graph` JSON-LD blocks on the server guarantees parity with visible page content, live pricing, and Google Merchant Center policies.

## When to Use

- Publishing commerce Product Detail Pages (PDPs) requiring `Product`, `Offer`, `MerchantReturnPolicy`, `OfferShippingDetails`, and `AggregateRating` markup.
- Emitting site-wide `Organization` identity, `BreadcrumbList` hierarchy, editorial `Article`, or `FAQPage` schemas from headless CMS models.
- Replacing fragmented microdata/RDFa attributes or client-injected JSON-LD tags with a single validated SSR `@graph`.

## Recommended Architecture & Implementation

### 1. Placement & Hierarchy Rules

Follow Google Search Central's structural hierarchy to prevent validation warnings:
- **`Organization` + Global `MerchantReturnPolicy`**: Emit on the homepage and reference via `@id` (`https://www.example.com/#organization`). Declare comprehensive `hasMerchantReturnPolicy` at the `Organization` level; only attach minimal product-specific overrides inside `Offer` when an item has an exception.
- **`Product` + `Offer` + `OfferShippingDetails`**: Emit on every purchasable PDP, synchronized with live commerce price, currency, and availability (`InStock`, `OutOfStock`, `PreOrder`), plus `AggregateRating` only when visible verified reviews exist on the same page.
- **`BreadcrumbList`, `Article`, `FAQPage`**: Emit from the DXP page layout and content model, ensuring every JSON-LD string matches visible page copy.

### 2. Type-Safe JSON-LD Serializer with XSS Escaping

Always serialize JSON-LD server-side and escape `<` characters (`replace(/</g, '\\u003c')`) so untrusted CMS or product descriptions containing `</script>` cannot break out of `<script type="application/ld+json">`.

```typescript
// lib/seo/json-ld.ts
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export interface ProductJsonLdInput {
  url: string;
  name: string;
  description: string;
  images: string[];
  sku: string;
  gtin13?: string;
  brandName: string;
  price: number;
  currency: string;
  availability: 'InStock' | 'OutOfStock' | 'PreOrder';
  priceValidUntil: string; // ISO YYYY-MM-DD
  shippingCountry: string;
  shippingCost: number;
  handlingDays: [number, number];
  transitDays: [number, number];
  rating?: { value: number; count: number };
  breadcrumbs: Array<{ name: string; url: string }>;
}

export function buildProductGraphJsonLd(
  orgIdUrl: string,
  input: ProductJsonLdInput
): Record<string, unknown> {
  const productNode: Record<string, unknown> = {
    '@type': 'Product',
    '@id': `${input.url}#product`,
    name: input.name,
    image: input.images,
    description: input.description,
    sku: input.sku,
    ...(input.gtin13 ? { gtin13: input.gtin13 } : {}),
    brand: {
      '@type': 'Brand',
      name: input.brandName,
    },
    offers: {
      '@type': 'Offer',
      url: input.url,
      priceCurrency: input.currency,
      price: input.price.toFixed(2),
      priceValidUntil: input.priceValidUntil,
      itemCondition: 'https://schema.org/NewCondition',
      availability: `https://schema.org/${input.availability}`,
      seller: { '@id': orgIdUrl },
      shippingDetails: {
        '@type': 'OfferShippingDetails',
        shippingRate: {
          '@type': 'MonetaryAmount',
          value: input.shippingCost.toFixed(2),
          currency: input.currency,
        },
        shippingDestination: {
          '@type': 'DefinedRegion',
          addressCountry: input.shippingCountry,
        },
        deliveryTime: {
          '@type': 'ShippingDeliveryTime',
          handlingTime: {
            '@type': 'QuantitativeValue',
            minValue: input.handlingDays[0],
            maxValue: input.handlingDays[1],
            unitCode: 'DAY',
          },
          transitTime: {
            '@type': 'QuantitativeValue',
            minValue: input.transitDays[0],
            maxValue: input.transitDays[1],
            unitCode: 'DAY',
          },
        },
      },
    },
  };

  if (input.rating && input.rating.count > 0) {
    productNode.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: input.rating.value.toFixed(1),
      reviewCount: input.rating.count,
    };
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      productNode,
      {
        '@type': 'BreadcrumbList',
        itemListElement: input.breadcrumbs.map((crumb, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: crumb.name,
          item: crumb.url,
        })),
      },
    ],
  };
}
```

### 3. Organization, Return Policy, Article & FAQPage Builders

```typescript
// lib/seo/dxp-json-ld.ts
export function buildOrganizationJsonLd(params: {
  origin: string;
  name: string;
  logoUrl: string;
  sameAs: string[];
  applicableCountry: string;
  returnDays: number;
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${params.origin}/#organization`,
    name: params.name,
    url: `${params.origin}/`,
    logo: params.logoUrl,
    sameAs: params.sameAs,
    hasMerchantReturnPolicy: {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: params.applicableCountry,
      returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
      merchantReturnDays: params.returnDays,
      returnMethod: 'https://schema.org/ReturnByMail',
      returnFees: 'https://schema.org/FreeReturn',
    },
  };
}

export function buildArticleJsonLd(params: {
  url: string;
  headline: string;
  images: string[];
  datePublished: string;
  dateModified: string;
  authorName: string;
  orgIdUrl: string;
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    mainEntityOfPage: params.url,
    headline: params.headline,
    image: params.images,
    datePublished: params.datePublished,
    dateModified: params.dateModified,
    author: {
      '@type': 'Person',
      name: params.authorName,
    },
    publisher: { '@id': params.orgIdUrl },
  };
}

export function buildFaqPageJsonLd(
  items: Array<{ question: string; answerText: string }>
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answerText,
      },
    })),
  };
}
```

### 4. Rendering in SSR Templates

Render the serialized JSON-LD directly in Server Components (never inside `'use client'` hooks):

```tsx
// app/components/JsonLdScript.tsx
import { serializeJsonLd } from '@/lib/seo/json-ld';

export function JsonLdScript({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
```

## Anti-Patterns & Deprecated Approaches

- **Microdata (`itemscope`/`itemprop`) Scattered Across JSX Components**: Brittle during UI refactors and prone to broken nesting; standardize on server-rendered JSON-LD.
- **Unescaped `JSON.stringify` Inside `dangerouslySetInnerHTML`**: Allows `</script>` payloads in CMS or product descriptions to trigger stored XSS.
- **Stale Cached Prices in `Offer.price` vs. Google Merchant Center Feed**: Causes Merchant Center price-mismatch disapprovals; keep PDP JSON-LD and Merchant API (`ProductInput`) synchronized via shared pricing resolvers and webhook ISR revalidation.
- **Marking Hidden Content or Non-Existent Reviews in `AggregateRating` / `FAQPage`**: Violates Search Central spam policies and risks manual structured-data penalties.

## Enterprise & Multi-Team Delivery Considerations

- **Merchant Center Parity**: Ensure `sku`, `gtin13`, `price`, `availability`, `OfferShippingDetails`, and `MerchantReturnPolicy` match the exact values synced via {{ GUIDE_REF('first-party-attribution-google-merchant-api') }}.
- **Multi-Variant PDPs**: For configurable products (size/color variants), model a `ProductGroup` with `hasVariant` `Product` nodes (or `AggregateOffer` + variant-specific URLs) matching the visible selected SKU.
- **Automated Schema Validation**: Parse `<script type="application/ld+json">` blocks in Playwright/CI tests against required Schema.org properties before release.

## Verification Checklist

- [ ] JSON-LD `<script type="application/ld+json">` blocks appear in raw SSR HTML and escape `<` as `\u003c`.
- [ ] `Organization` declares `hasMerchantReturnPolicy` with explicit `applicableCountry`, and `Product` `Offer` includes `price`, `priceCurrency`, `availability`, and `OfferShippingDetails`.
- [ ] `Product` pricing/stock values match visible PDP UI and Google Merchant Center feeds.
- [ ] `Article`, `BreadcrumbList`, and `FAQPage` entities only reflect content visibly rendered on the page.
