import {
  createStorefrontClient,
  createCartHandler,
  cartGetIdDefault,
  cartSetIdDefault,
} from "@shopify/hydrogen";

export interface AppEnv {
  PUBLIC_STOREFRONT_API_TOKEN: string;
  PRIVATE_STOREFRONT_API_TOKEN: string;
  PUBLIC_STORE_DOMAIN: string;
  PUBLIC_STOREFRONT_ID: string;
}

export async function createAppLoadContext(
  request: Request,
  env: AppEnv,
  executionContext: { waitUntil: (promise: Promise<unknown>) => void },
) {
  const { storefront } = createStorefrontClient({
    cache: await caches.open("hydrogen"),
    waitUntil: (p) => executionContext.waitUntil(p),
    i18n: { language: "EN", country: "US" },
    publicStorefrontToken: env.PUBLIC_STOREFRONT_API_TOKEN,
    privateStorefrontToken: env.PRIVATE_STOREFRONT_API_TOKEN,
    storeDomain: env.PUBLIC_STORE_DOMAIN,
    storefrontId: env.PUBLIC_STOREFRONT_ID,
    storefrontHeaders: {
      requestGroupId: request.headers.get("request-id"),
      buyerIp:
        request.headers.get("oxygen-buyer-ip") ??
        request.headers.get("x-forwarded-for"),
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
