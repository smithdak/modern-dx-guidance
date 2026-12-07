---
name: composable-commerce-checkout
description: Composable and enterprise commerce engineering skill covering headless cart/checkout state machines, PCI scope isolation, order orchestration webhooks, Shopify Hydrogen/Storefront API/Functions, commercetools Composable Commerce & Checkout SDK, Adobe Commerce Storefront Drop-ins/API Mesh/App Builder, Sitecore OrderCloud, and Optimizely Configured Commerce. Trigger when implementing storefront carts, checkouts, pricing, or order workflows. DO NOT trigger for paid media buying, campaign calendars, email creative workflows, or social media tooling.
---

# Composable Commerce & Checkout

Use this skill when building or auditing headless commerce storefronts, cart/checkout state machines, BFF checkout sessions, and order orchestration webhooks.

## Core Engineering Principles

1. **Zero client-trusted pricing or totals**: Compute subtotal, tax, discounts, and shipping server-side or via commerce platform Cart/Checkout APIs—never trust client-submitted unit prices or discount amounts.
2. **PCI scope isolation**: Use hosted/tokenized checkout components (`@commercetools/checkout-browser-sdk`, Shopify Checkout, Adobe Commerce Drop-ins + PSP tokenization) so raw PAN/CVV data never touches your storefront or BFF servers.
3. **Idempotent order orchestration**: Verify webhook HMAC signatures and deduplicate order-created / payment-captured events by external event ID or idempotency key inside durable queues/outboxes.
4. **Separate public vs server tokens**: Keep Admin/management OAuth credentials (`manage_sessions`, `Shopify-Storefront-Private-Token`, OrderCloud Seller client secrets) strictly in server/BFF runtimes.

## Reference Guides

Read the relevant reference file before writing platform code:

- [Shopify Hydrogen, Storefront API & Functions](references/shopify-hydrogen-functions.md) — React Router Hydrogen runtime (Oxygen/Vercel), `X-Shopify-Storefront-Access-Token` vs `Shopify-Storefront-Private-Token`, GraphQL Codegen, `Cart` API (`cartCreate`/`cartLinesAdd`), and Shopify Functions Wasm extensions (replacing deprecated `Checkout` API mutations).
- [commercetools Composable Commerce & Checkout SDK](references/commercetools-checkout-bff.md) — Platform SDK, API Extensions/Subscriptions, `@commercetools/checkout-browser-sdk` (`Complete` vs `Payment Only`), BFF Session API (`manage_sessions:{projectKey}`), and `onSubmit` validation hooks.
- [Adobe Commerce Drop-ins, OrderCloud & Configured Commerce](references/adobe-commerce-ordercloud-configured.md) — Adobe Commerce `@dropins/*` with Edge Delivery Services, API Mesh, and App Builder microservices (avoiding legacy Luma/PWA Studio); Sitecore OrderCloud `ordercloud-javascript-sdk` Integration Events; Optimizely Configured Commerce Spire + REST API v2.

## Companion Full-Corpus CLI

If `modern-dx-guidance` is installed, search or retrieve additional commerce and telemetry guides via:

```sh
npx -y modern-dx-guidance@latest list -c commerce
npx -y modern-dx-guidance@latest retrieve "commerce"
```

On Windows PowerShell use `npx.cmd`; in pnpm workspaces use `pnpx`; in air-gapped environments use `npx --offline` or run `node <installed-skill-dir>/modern-dx.mjs ...`.

## Scope Exclusions

**DO NOT trigger / Out of scope**: Non-coding Marketing Operations (paid media buying, campaign calendars, email creative/copywriting, or social media management).
