# Shopify Hydrogen, Storefront API & Functions

Shopify Hydrogen runs on React Router (deployable to Shopify Oxygen or Vercel/Node) and consumes the **Storefront API** `Cart` mutations—never the deprecated `Checkout` mutations (`checkoutCreate`, `checkoutLineItemsAdd`).

## 1. Public vs Private Storefront Tokens

- **Browser / Edge client**: Send `X-Shopify-Storefront-Access-Token` (public token) only for read-only storefront queries when needed.
- **Server / BFF loader & action routes**: Use `Shopify-Storefront-Private-Token` together with `Shopify-Storefront-Buyer-IP` (forwarded buyer IP) so rate limits scale per buyer instead of throttling your entire server cluster.

```ts
// app/lib/shopify-storefront.server.ts
export async function queryStorefront<T>(
  query: string,
  variables: Record<string, unknown>,
  buyerIp?: string,
): Promise<T> {
  const endpoint = `https://${process.env.SHOPIFY_STORE_DOMAIN}/api/2026-01/graphql.json`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Shopify-Storefront-Private-Token": process.env.SHOPIFY_PRIVATE_STOREFRONT_TOKEN!,
  };
  if (buyerIp) {
    headers["Shopify-Storefront-Buyer-IP"] = buyerIp;
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) {
    throw new Error(`Shopify Storefront API error: ${res.status}`);
  }
  const json = (await res.json()) as { data?: T; errors?: Array<{ message: string }> };
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join("; "));
  }
  return json.data as T;
}
```

## 2. Storefront `Cart` API + GraphQL Codegen

Use `@shopify/hydrogen`'s `createCartHandler` (or `cartCreate`, `cartLinesAdd`, `cartBuyerIdentityUpdate` GraphQL mutations) with GraphQL Codegen (`@shopify/hydrogen-codegen`) for typed responses, and hand off to `cart.checkoutUrl` (Shopify hosted checkout).

## 3. Shopify Functions (Wasm Extensions)

Extend discounts, shipping rate filtering, payment method hiding, and cart/checkout validation using **Shopify Functions** compiled to WebAssembly (`<= 5ms` deterministic execution on Shopify infrastructure) rather than deprecated Shopify Scripts (Ruby) or `checkout.liquid`.

## Anti-Patterns & Deprecated Approaches

- **Do NOT call `checkoutCreate` or `checkoutLineItemsAdd`**: Deprecated Storefront API mutations; migrate to `cartCreate` / `cartLinesAdd`.
- **Do NOT use Shopify Scripts (Ruby) or `checkout.liquid`**: Superseded by Shopify Functions and Checkout UI Extensions.
- **Do NOT omit `Shopify-Storefront-Buyer-IP`** on server-to-server Storefront API calls, or shared server egress IPs will trigger rate-limit collisions.

## Verification Checklist

- [ ] All cart operations use Storefront `Cart` API (`cartCreate`, `cartLinesAdd`, `cartLinesUpdate`), zero `checkoutCreate` calls.
- [ ] `Shopify-Storefront-Private-Token` is kept strictly server-side and paired with `Shopify-Storefront-Buyer-IP`.
- [ ] Custom discount/validation rules run as Shopify Functions (Wasm) rather than client-side price overrides.
