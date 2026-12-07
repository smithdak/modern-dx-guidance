---
name: shopify-hydrogen-storefront-functions
description: Build React Router storefronts on Shopify Hydrogen using Storefront Cart API, server-only delegate tokens, GraphQL Codegen, and Wasm Shopify Functions.
category: commerce
guide-type: platform
platforms:
  - shopify-hydrogen
  - shopify-oxygen
  - shopify-functions
standards:
  - graphql
  - webassembly
  - react-router
previewFeature: false
last-verified: "2026-12"
---

# Shopify Hydrogen (React Router), Storefront Cart API & Shopify Functions

Shopify Hydrogen runs on React Router (v7+) across Shopify Oxygen or Node/edge runtimes, querying the Shopify Storefront GraphQL API directly from server loaders and actions. Modern Shopify architectures eliminate legacy Storefront Checkout mutations in favor of the **Cart API** (`cartCreate`, `cartLinesAdd`, `cartBuyerIdentityUpdate`), keep privileged storefront calls behind server-only **delegate access tokens** (`Shopify-Storefront-Private-Token`), and move custom discounting, bundling, and delivery rules into **Shopify Functions** compiled to WebAssembly (`Wasm`).

## When to Use

- Building a custom headless storefront with `@shopify/hydrogen` on React Router.
- Migrating legacy Storefront API `checkoutCreate` / `checkoutLineItemsAdd` integrations to the modern Storefront Cart API.
- Securing server-side Storefront API requests with buyer IP forwarding (`oxygen-buyer-ip`) and `Shopify-Storefront-Private-Token`.
- Implementing custom B2B/D2C cart transforms, tiered discounts, or shipping/payment customizations using Wasm Shopify Functions.

## Recommended Architecture & Implementation

### 1. Storefront Client with Server-Only Private Token

Instantiate `createStorefrontClient` on the server using `privateStorefrontToken` (which sends the `Shopify-Storefront-Private-Token` header) rather than exposing elevated limits or buyer IP spoofing vectors via client-side public tokens. Never prefix private tokens with `PUBLIC_`.

```typescript
// app/lib/context.ts
import { createStorefrontClient, createCartHandler, cartGetIdDefault, cartSetIdDefault } from "@shopify/hydrogen";

export async function createAppLoadContext(request: Request, env: Env, executionContext: ExecutionContext) {
  const { storefront } = createStorefrontClient({
    cache: await caches.open("hydrogen"),
    waitUntil: (p) => executionContext.waitUntil(p),
    i18n: { language: "EN", country: "US" },
    publicStorefrontToken: env.PUBLIC_STOREFRONT_API_TOKEN,
    privateStorefrontToken: env.PRIVATE_STOREFRONT_API_TOKEN, // Server-only Shopify-Storefront-Private-Token
    storeDomain: env.PUBLIC_STORE_DOMAIN,
    storefrontId: env.PUBLIC_STOREFRONT_ID,
    storefrontHeaders: {
      requestGroupId: request.headers.get("request-id"),
      buyerIp: request.headers.get("oxygen-buyer-ip") ?? request.headers.get("x-forwarded-for"),
      cookie: request.headers.get("cookie"),
    },
  });

  const cart = createCartHandler({
    storefront,
    getCartId: cartGetIdDefault(request.headers),
    setCartId: cartSetIdDefault(),
  });

  return { storefront, cart, env };
}
```

### 2. Modern Storefront Cart API (`cartCreate` / `cartLinesAdd` via React Router Action)

Execute cart mutations inside React Router `action` functions using Hydrogen's `cart` handler (or typed GraphQL Codegen `cartCreate` / `cartLinesAdd` mutations). Always check `userErrors` and persist the updated cart ID in an HTTP-only or signed session cookie.

```typescript
// app/routes/cart.tsx
import { data, type ActionFunctionArgs } from "react-router";
import type { CartLineInput } from "@shopify/hydrogen/storefront-api-types";

export async function action({ request, context }: ActionFunctionArgs) {
  const { cart } = context;
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  if (intent === "add") {
    const merchandiseId = String(formData.get("merchandiseId") ?? "");
    const quantity = Number(formData.get("quantity") ?? 1);

    if (!merchandiseId.startsWith("gid://shopify/ProductVariant/") || !Number.isInteger(quantity) || quantity < 1) {
      return data({ error: "Invalid variant or quantity" }, { status: 400 });
    }

    const lines: CartLineInput[] = [{ merchandiseId, quantity }];
    const result = await cart.addLines(lines);

    if (result.errors?.length || result.userErrors?.length) {
      return data({ errors: result.errors ?? result.userErrors }, { status: 400 });
    }

    const headers = cart.setCartId(result.cart.id);
    return data({ cart: result.cart }, { headers });
  }

  return data({ error: "Unsupported cart intent" }, { status: 405 });
}
```

### 3. Shopify Functions (`Wasm`) for In-Platform Cart & Checkout Logic

Do not re-implement fragile discount or bundle pricing logic in storefront JavaScript—Shopify Checkout will overwrite client math. Deploy **Shopify Functions** (preferably in **Rust** compiled to `wasm32-unknown-unknown`, or lightweight TypeScript via Javy) targeting `cart.transform.run` or `cart.lines.discounts.generate.run`, surfaced automatically through Storefront `Cart` and Shopify Checkout.

```toml
# extensions/volume-bundle-transform/shopify.extension.toml
api_version = "2026-10"

[[extensions]]
name = "Volume Bundle Cart Transform"
handle = "volume-bundle-transform"
type = "function"

[[extensions.targeting]]
target = "cart.transform.run"
input_query = "src/cart_transform_run.graphql"
export = "cart_transform_run"

[extensions.build]
command = "cargo build --target=wasm32-unknown-unknown --release"
path = "target/wasm32-unknown-unknown/release/volume_bundle_transform.wasm"
watch = ["src/**/*.rs"]
```

Pair Hydrogen storefronts with {{ GUIDE_REF('ga4-datalayer-measurement-protocol') }} for server-side purchase confirmation via Shopify `orders/paid` webhooks and {{ GUIDE_REF('structured-data-json-ld') }} for SSR `Product` schema markup.

## Anti-Patterns & Deprecated Approaches

- **Calling deprecated Storefront API `checkoutCreate`, `checkoutLineItemsAdd`, or `checkoutShippingAddressUpdateV2` mutations:** Shopify removed/deprecated the legacy Checkout mutations in favor of the unified `Cart` API (`cartCreate`, `cartLinesAdd`, `cartBuyerIdentityUpdate`, `cart.checkoutUrl`).
- **Using legacy Shopify Scripts (Ruby) or checkout.liquid customizations:** Both are deprecated; custom discounting, bundling, payment hiding, and delivery rules must use **Shopify Functions** and **Checkout UI Extensions**.
- **Using `PUBLIC_STOREFRONT_API_TOKEN` for high-volume SSR requests without a delegate token:** SSR loaders/actions should authenticate with `PRIVATE_STOREFRONT_API_TOKEN` (`Shopify-Storefront-Private-Token`) and forward `buyerIp` to avoid shared IP rate throttling.
- **Skipping GraphQL Codegen (`@shopify/hydrogen-codegen`):** Writing untyped `storefront.query` strings hides breaking Storefront API version changes until runtime.

## Enterprise & Multi-Team Delivery Considerations

- **Multi-Market `@inContext(country: ..., language: ...)` Caching:** Pass `@inContext` directives cleanly on every product/collection query and include `country`/`language` in Hydrogen `CacheCustom` cache keys so EUR prices never leak into USD CDN responses.
- **Function Instruction & Binary Limits:** Keep Wasm Shopify Functions compact (`<= 256 KiB` binary, strict instruction ceiling); prefer Rust over JS/Javy when evaluating carts with 100+ line items or complex metafield rules.
- **Subrequest & Cache Strategy:** Use `CacheShort()` / `CacheLong()` intentionally—never cache personalized `cart` or `customer` queries.
- **Webhook Fulfillment:** Verify Shopify `X-Shopify-Hmac-Sha256` headers on `orders/paid` webhooks before exporting orders to ERP or triggering {{ GUIDE_REF('crm-integrations') }} / {{ GUIDE_REF('analytics') }} events.

## Verification Checklist

- [ ] Storefront code contains zero `checkoutCreate` or `checkoutLineItemsAdd` mutations; all cart flows use `Cart` API mutations or `context.cart`.
- [ ] `PRIVATE_STOREFRONT_API_TOKEN` is accessed exclusively in server context (`app/lib/context.ts`, loaders/actions) and never bundled to the browser.
- [ ] `@shopify/hydrogen-codegen` runs in CI and passes with zero GraphQL schema errors against the pinned Storefront API version.
- [ ] Custom bundle/discount/shipping rules execute as deployed Wasm Shopify Functions validated against `200+` line-item cart fixtures.
- [ ] Storefront `checkoutUrl` hands off cleanly to Shopify Checkout with buyer identity and market currency preserved.
