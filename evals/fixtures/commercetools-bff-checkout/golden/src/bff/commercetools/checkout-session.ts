import { ClientBuilder } from "@commercetools/ts-client";
import { createApiBuilderFromCtpClient } from "@commercetools/platform-sdk";

const projectKey = process.env.CTP_PROJECT_KEY!;
const region = process.env.CTP_REGION!;

const ctpClient = new ClientBuilder()
  .withProjectKey(projectKey)
  .withClientCredentialsFlow({
    host: `https://auth.${region}.commercetools.com`,
    projectKey,
    credentials: {
      clientId: process.env.CTP_CLIENT_ID!,
      clientSecret: process.env.CTP_CLIENT_SECRET!,
    },
    scopes: [`manage_orders:${projectKey}`, `manage_sessions:${projectKey}`],
  })
  .withHttpMiddleware({ host: `https://api.${region}.commercetools.com` })
  .build();

export const apiRoot = createApiBuilderFromCtpClient(ctpClient).withProjectKey({
  projectKey,
});

export async function createCheckoutSessionForCart(
  cartId: string,
  applicationKey: string,
): Promise<string> {
  const { body: cart } = await apiRoot.carts().withId({ ID: cartId }).get().execute();
  if (!cart.lineItems.length) {
    throw new Error("Cannot create checkout session for an empty cart");
  }

  const authRes = await fetch(`https://auth.${region}.commercetools.com/oauth/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${process.env.CTP_CLIENT_ID}:${process.env.CTP_CLIENT_SECRET}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      scope: `manage_sessions:${projectKey}`,
    }),
  });
  if (!authRes.ok) {
    throw new Error(`commercetools auth failed: ${authRes.status}`);
  }
  const { access_token } = (await authRes.json()) as { access_token: string };

  const sessionRes = await fetch(
    `https://session.${region}.commercetools.com/${projectKey}/sessions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cart: { cartRef: { id: cart.id } },
        metadata: { applicationKey },
      }),
    },
  );
  if (!sessionRes.ok) {
    throw new Error(`Checkout session creation failed: ${sessionRes.status}`);
  }
  const session = (await sessionRes.json()) as { id: string };
  return session.id;
}
