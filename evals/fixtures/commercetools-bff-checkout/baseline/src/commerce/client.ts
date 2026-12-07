import { createClient } from "@commercetools/sdk-client";
import { createAuthMiddlewareForClientCredentialsFlow } from "@commercetools/sdk-middleware-auth";
import { createRequestBuilder } from "@commercetools/api-request-builder";

export function createLegacyCommerceClient() {
  const client = createClient({
    middlewares: [
      createAuthMiddlewareForClientCredentialsFlow({
        host: "https://auth.us-central1.gcp.commercetools.com",
        projectKey: process.env.CTP_PROJECT_KEY || "",
        credentials: {
          clientId: process.env.CTP_CLIENT_ID || "",
          clientSecret: process.env.CTP_CLIENT_SECRET || "",
        },
      }),
    ],
  });
  const requestBuilder = createRequestBuilder({
    projectKey: process.env.CTP_PROJECT_KEY || "",
  });
  return { client, requestBuilder };
}
