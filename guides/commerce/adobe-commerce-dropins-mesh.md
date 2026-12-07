---
name: adobe-commerce-dropins-mesh
description: Deliver Adobe Commerce storefronts with @dropins/* components on Edge Delivery Services, API Mesh orchestration, and App Builder microservices.
category: commerce
guide-type: platform
platforms:
  - adobe-commerce
  - aem-eds
  - adobe-api-mesh
  - adobe-app-builder
standards:
  - graphql
  - core-web-vitals
  - serverless-events
previewFeature: false
last-verified: "2026-12"
---

# Adobe Commerce Drop-ins, API Mesh & App Builder

Adobe's modern composable commerce architecture replaces monolithic PHP Luma themes and heavy React PWA Studio bundles with **Adobe Commerce Storefront Drop-ins (`@dropins/*`)** running on **AEM Edge Delivery Services (EDS)**, unified behind **API Mesh for Adobe Developer App Builder**, and extended off-core via **App Builder** serverless actions and **Adobe I/O Events**. This separation preserves Adobe Commerce upgradeability while delivering near-100 Lighthouse storefront performance.

## When to Use

- Launching a modern Adobe Commerce (PaaS or Adobe Commerce as a Cloud Service) storefront using `@dropins/*` on Edge Delivery Services.
- Migrating away from legacy Luma KnockoutJS/RequireJS themes or deprecated/maintenance-mode PWA Studio storefronts.
- Federating Adobe Commerce GraphQL, Live Search, Catalog Service, and third-party ERP/PIM APIs behind a single edge **API Mesh** endpoint.
- Extracting custom ERP integrations, tax/freight hooks, or asynchronous order workflows out of in-process PHP modules into **App Builder** microservices.

## Recommended Architecture & Implementation

### 1. Edge Delivery Block + Drop-in Initializer (`@dropins/storefront-cart`)

Bootstrap Drop-in configuration globally via `@dropins/tools/initializer.js` inside `scripts/initializers/*.js`, and mount interactive UI containers inside EDS block `decorate(block)` functions so Drop-in JavaScript loads only when needed without blocking initial LCP.

```javascript
// scripts/initializers/cart.js
import { initializers } from "@dropins/tools/initializer.js";
import { initialize } from "@dropins/storefront-cart";

export default async function initializeCart() {
  await initializers.mountImmediately(initialize, {
    langDefinitions: {
      default: {
        "Cart.Heading.title": "Shopping Cart",
      },
    },
    models: {},
  });
}
```

```javascript
// blocks/commerce-cart/commerce-cart.js
import "../../scripts/initializers/cart.js";
import CartSummaryGrid from "@dropins/storefront-cart/containers/CartSummaryGrid.js";
import { render as provider } from "@dropins/storefront-cart/render.js";

export default async function decorate(block) {
  await provider.render(CartSummaryGrid, {
    routeProduct: (product) => `/products/${product.url.urlKey}/${product.sku}`,
    routeCheckout: () => "/checkout",
    routeEmptyCart: () => "/catalog",
  })(block);
}
```

### 2. Edge GraphQL Orchestration (`mesh.json` in API Mesh)

Aggregate Adobe Commerce GraphQL, SaaS Catalog Service, and custom App Builder / ERP pricing sources in `mesh.json` rather than fanning out multiple unauthenticated client requests from the browser. Apply response caching and schema transforms at the edge mesh layer.

```json
{
  "meshConfig": {
    "responseConfig": {
      "includeHTTPDetails": false,
      "headers": {
        "Access-Control-Allow-Origin": "https://www.example.com"
      }
    },
    "sources": [
      {
        "name": "AdobeCommerce",
        "handler": {
          "graphql": {
            "endpoint": "{{env.ADOBE_COMMERCE_GRAPHQL_ENDPOINT}}",
            "operationHeaders": {
              "Store": "{context.headers['store']}"
            }
          }
        }
      },
      {
        "name": "ErpAvailability",
        "handler": {
          "openapi": {
            "source": "./specs/erp-inventory-openapi.json",
            "endpoint": "{{env.ERP_INVENTORY_BASE_URL}}",
            "operationHeaders": {
              "x-api-key": "{{env.ERP_INVENTORY_API_KEY}}"
            }
          }
        },
        "transforms": [
          {
            "prefix": {
              "value": "Erp_",
              "includeRootOperations": true
            }
          }
        ]
      }
    ]
  }
}
```

### 3. Off-Core Extensibility with App Builder & Adobe I/O Events

Instead of writing Magento PHP plugins/observers that mutate core database tables during checkout, subscribe an App Builder Adobe I/O Runtime action to Adobe I/O Events (`observer.sales_order_save_commit_after`) or synchronous Commerce Out-of-Process Webhooks, isolating retries and ERP mapping off-core.

Combine this architecture with {{ GUIDE_REF('aem-edge-delivery-services') }} for E-L-D page orchestration and {{ GUIDE_REF('adobe-aep-alloy-xdm') }} for unified Adobe Experience Platform telemetry.

## Anti-Patterns & Deprecated Approaches

- **Building new enterprise storefronts on Luma (KnockoutJS/RequireJS/LESS) or starting greenfield builds on PWA Studio:** Luma fails modern Core Web Vitals targets and PWA Studio is superseded by Edge Delivery Services + Storefront Drop-ins.
- **Extending Adobe Commerce via heavy in-process PHP overrides (`Preference` rewrites, synchronous observers calling external ERPs):** In-process PHP customizations complicate SaaS/PaaS upgrades and stall checkout transactions whenever an external ERP slows down.
- **Calling multiple external REST/GraphQL backends directly from browser Drop-in blocks:** Route multi-source commerce queries through **API Mesh** so secrets stay server-side and client round-trips remain consolidated.
- **Importing `@dropins/*` heavy bundles inside EDS `loadEager`:** Defer non-above-the-fold Drop-ins to `loadLazy` or route-specific blocks so hero LCP remains unblocked.

## Enterprise & Multi-Team Delivery Considerations

- **Store-View & Multi-Brand Headers:** Forward `Store` and `AC-Price-Book-Id` headers cleanly through API Mesh per tenant/locale configuration (see {{ GUIDE_REF('multi-brand-multi-locale-governance') }}).
- **Mesh Caching & Cache-Control Headers:** Enable CDN caching on GET persisted GraphQL queries for catalog reads while bypassing cache (`private, no-store`) for `cart`, `customer`, and `checkout` mutations.
- **App Builder Secret Management:** Bind ERP keys and Adobe IMS credentials via App Builder secrets (`aio app deploy`) rather than committing `mesh.json` literal secrets.
- **Event Replay & Dead-Letter Queues:** Design Adobe I/O Event consumers in App Builder to be idempotent and write failed ERP dispatches to a retryable state store.

## Verification Checklist

- [ ] Storefront blocks use `@dropins/*` packages mounted inside EDS `decorate(block)` functions with zero Luma or PWA Studio dependencies.
- [ ] All storefront GraphQL traffic routes through API Mesh (`mesh.json`) with zero ERP/third-party API keys exposed to the browser.
- [ ] Custom ERP syncs and order hooks execute out-of-process via App Builder / Adobe I/O Events rather than synchronous Magento PHP observers.
- [ ] Persisted GET queries for catalog/PDP reads are edge-cached; cart and checkout mutations return `no-store`.
- [ ] Mobile LCP remains `<= 2.5s` on PDP and PLP routes with Drop-in scripts deferred out of `loadEager`.
