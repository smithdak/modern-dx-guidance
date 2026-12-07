import { defineConfig } from "@sitecore-content-sdk/nextjs/config";

export default defineConfig({
  api: {
    edge: {
      contextId: process.env.SITECORE_EDGE_CONTEXT_ID || "",
      clientContextId: process.env.NEXT_PUBLIC_SITECORE_EDGE_CONTEXT_ID,
      edgeUrl: "https://edge-platform.sitecorecloud.io",
    },
  },
  defaultSite: "main",
  defaultLanguage: "en",
  multisite: {
    enabled: true,
    useCookieResolution: () => process.env.VERCEL_ENV === "preview",
  },
  redirects: {
    enabled: true,
    locales: ["en", "fr-CA"],
  },
});
