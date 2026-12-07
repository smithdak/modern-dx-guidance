declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

export function bootstrapGoogleConsent(
  measurementId: string,
  adsId: string,
  serverContainerUrl: string,
): void {
  window.dataLayer = window.dataLayer || [];
  function gtag(...args: unknown[]): void {
    window.dataLayer?.push(args);
  }

  gtag("consent", "default", {
    ad_storage: "denied",
    analytics_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    region: ["AT", "BE", "DE", "FR", "GB"],
    wait_for_update: 500,
  });

  gtag("set", "ads_data_redaction", true);
  gtag("config", measurementId, {
    server_container_url: serverContainerUrl,
  });
  gtag("config", adsId);
}
