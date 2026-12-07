---
name: sitecore-personalize-decision-models
description: Architect Sitecore Personalize Decision Models, Decision Tables, Programmables, and interactive experiences using @sitecore-cloudsdk/personalize for server and browser apps.
category: personalization
guide-type: platform
platforms:
  - sitecore-personalize
  - sitecoreai
  - sitecore-cdp
standards:
  - decision-models
  - interactive-experiences
  - edge-personalization
previewFeature: false
last-verified: "2026-12"
---

# Sitecore Personalize Decision Models and Cloud SDK Integration

Sitecore Personalize executes real-time **Decision Models** combining **Programmables** (server-side sandboxed JavaScript over Guest Context), **Decision Tables**, and external **Data Systems** to return tailored offers or variant payloads via **Interactive / Full-Stack** and **Triggered Experiences**. In modern SitecoreAI Next.js architectures, developers invoke these flows cleanly using `@sitecore-cloudsdk/personalize` on the server (Next.js middleware / Server Components) or browser without shipping heavy DOM-patching scripts.

## When to Use

- Executing Sitecore Personalize Interactive/Full-Stack Experiences or Decision Models from Next.js Middleware or Server Components via `@sitecore-cloudsdk/personalize/server`.
- Authoring **Programmable** JavaScript nodes and **Decision Tables** that evaluate Sitecore CDP `guest` context, `sessions`, and `dataExtensions`.
- Triggering downstream **Triggered Experiences** when behavioral or order milestones occur in Sitecore CDP.
- Pairing SitecoreAI component personalization with {{ GUIDE_REF('sitecore-xm-cloud-content-sdk') }} and {{ GUIDE_REF('sitecore-cdp-cloud-sdk') }}.

## Recommended Architecture & Implementation

### 1. Server-Side Personalization in Next.js Middleware (`@sitecore-cloudsdk/personalize/server`)

Execute `personalize(request, ...)` on the server/middleware using `@sitecore-cloudsdk/core/server` and `@sitecore-cloudsdk/personalize/server` so personalized variants resolve before HTML renders and cookies (`sc_{edgeContextId}`) stay consistent across SSR and browser events:

```typescript
// src/middleware.ts (SitecoreAI Next.js server-side personalization)
import { NextResponse, type NextRequest } from 'next/server';
import { CloudSDK } from '@sitecore-cloudsdk/core/server';
import { personalize } from '@sitecore-cloudsdk/personalize/server';

export async function middleware(request: NextRequest) {
  const response = NextResponse.next();

  try {
    await CloudSDK(request, response, {
      siteName: process.env.SITECORE_SITE_NAME!,
      sitecoreEdgeContextId: process.env.SITECORE_EDGE_CONTEXT_ID!,
      enableServerCookie: true,
    })
      .addPersonalize({ enablePersonalizeCookie: true })
      .initialize();

    const decision = await Promise.race([
      personalize(request, {
        channel: 'WEB',
        currency: 'USD',
        friendlyId: 'pdp_loyalty_offer_flow',
        params: {
          pageType: 'pdp',
        },
      }),
      new Promise<null>((_, reject) =>
        setTimeout(() => reject(new Error('Sitecore Personalize timeout')), 200),
      ),
    ]);

    if (decision && typeof decision === 'object' && 'variantId' in decision) {
      response.headers.set('x-personalize-variant', String(decision.variantId));
    }
  } catch (err) {
    // Graceful degradation: render default control variant
    console.warn('Personalize degraded to control:', err);
  }

  return response;
}
```

### 2. Browser-Side Interactive Experience (`@sitecore-cloudsdk/personalize/browser`)

For authenticated client-only dashboards or post-interaction modals that do not affect above-the-fold LCP, invoke `personalize()` from `@sitecore-cloudsdk/personalize/browser` after `CloudSDK(...).addEvents().addPersonalize({ enablePersonalizeCookie: true, webPersonalization: false }).initialize()` has completed:

```typescript
// src/lib/personalization/sitecore-browser-personalize.ts
import { personalize } from '@sitecore-cloudsdk/personalize/browser';

export interface LoyaltyOfferResponse {
  tier?: string;
  offerCode?: string;
}

export async function fetchLoyaltyOffer(): Promise<LoyaltyOfferResponse | null> {
  try {
    const result = await personalize({
      channel: 'WEB',
      currency: 'USD',
      friendlyId: 'account_loyalty_banner',
    });
    return (result as LoyaltyOfferResponse) ?? null;
  } catch {
    return null;
  }
}
```

### 3. Decision Model Architecture: Programmables + Decision Tables + API Response

Keep Sitecore Personalize Decision Models modular, strictly typed, and defensive against null/empty guest properties:

1. **Programmable Node (Guest Context Extraction)**: Always guard `guest`, `guest.dataExtensions`, and `guest.sessions` against `undefined`, declare the exact return type (`Map`, `String`, `Integer`, `Boolean`), and always execute an explicit `return`.

```javascript
// Sitecore Personalize Programmable Node (Return Type: Map)
(function () {
  var result = { tier: 'standard', lifetimeOrders: 0 };

  if (guest && guest.dataExtensions) {
    for (var i = 0; i < guest.dataExtensions.length; i++) {
      var ext = guest.dataExtensions[i];
      if (ext.name === 'loyalty' && ext.values) {
        result.tier = ext.values.tier || 'standard';
        break;
      }
    }
  }

  if (guest && guest.orders) {
    result.lifetimeOrders = guest.orders.length;
  }

  return result;
})();
```

2. **Decision Table**: Map the Programmable output columns (`tier`, `lifetimeOrders`) to deterministic Offer IDs or variant tokens, including a catch-all fallback row so the table always resolves cleanly.
3. **Freemarker API Response Template**: Render clean, deterministic JSON referencing `getDecisionModelResultNode("<Model_Name>")` and guard optional attributes (`!""`) so malformed guest data never produces invalid JSON:

```freemarker
<#assign dm = getDecisionModelResultNode("Loyalty_Decision_Model")>
{
  "variantId": "${(dm.outputs[0].variantId)!'control'}",
  "offerCode": "${(dm.outputs[0].offerCode)!''}",
  "tier": "${(dm.outputs[0].tier)!'standard'}"
}
```

## Anti-Patterns & Deprecated Approaches

- **Relying on Sitecore Personalize Web Experiences that inject jQuery/DOM-replacement HTML overlays**: Causes severe layout flicker, breaks React hydration, and hurts LCP/CLS; prefer Interactive/Full-Stack JSON responses rendered natively by Next.js components.
- **Using legacy `@sitecore/engage` `engage.personalize()` in SitecoreAI projects**: SitecoreAI apps must standardize on `@sitecore-cloudsdk/personalize` (or Content SDK 2.0+ `@sitecore-content-sdk/personalize`) paired with `sitecoreEdgeContextId`.
- **Omitting null guards or `return` statements in Decision Model Programmables**: Unhandled `TypeError`s in Programmable nodes silently fail the Decision Model and return empty responses.
- **Chaining slow un-cached external Connections inside synchronous Web/SSR Decision Models**: Keep external REST Connections strictly cached or bounded below `100ms`, or synchronize external attributes into Sitecore CDP Guest Data Extensions asynchronously.
- **Unescaped strings in Freemarker JSON templates**: Always escape or constrain outputs in Freemarker (`?json_string`) so special characters in product names or guest attributes cannot corrupt JSON parsing.

## Enterprise & Multi-Team Delivery Considerations

- **Decision Model Test Canvas & Automated Contract Tests**: Validate every Decision Model against bookmarked anonymous, known, and edge-case guest profiles in Test Canvas before publishing, and assert the JSON response schema in BFF integration tests.
- **Timeout & circuit breaking**: Enforce a `<= 200ms` timeout around `personalize()` in middleware/SSR and degrade gracefully to the `control` variant without failing the HTTP response.
- **Multi-site `friendlyId` & Point of Sale scoping**: Pass explicit `pointOfSale` / `siteName` and `currency` per tenant/locale per {{ GUIDE_REF('multi-brand-multi-locale-governance') }}.
- **Consent alignment**: Disable `enablePersonalizeCookie: true` and behavioral guest-history targeting when the visitor has denied personalization consent or sent `Sec-GPC: 1` per {{ GUIDE_REF('privacy') }}.

## Verification Checklist

- [ ] SitecoreAI applications invoke `@sitecore-cloudsdk/personalize` (`server` or `browser`, or `@sitecore-content-sdk/personalize` in Content SDK 2.0+) using `friendlyId` and `sitecoreEdgeContextId`.
- [ ] All Decision Model Programmables check for null/missing `guest` and `dataExtensions` arrays and explicitly `return` typed outputs.
- [ ] Decision Tables include a default fallback row and Freemarker API responses output valid escaped JSON.
- [ ] Server-side `personalize()` calls enforce a `<= 200ms` timeout and degrade cleanly to `control`.
- [ ] Interactive/Full-Stack JSON responses drive native React/Next.js rendering with zero DOM-overlay flicker.
