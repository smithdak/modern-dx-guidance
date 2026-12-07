export interface ConsentModeV2Flags {
  adStorage: "granted" | "denied";
  analyticsStorage: "granted" | "denied";
  adUserData: "granted" | "denied";
  adPersonalization: "granted" | "denied";
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export function updateGoogleConsentModeV2(flags: ConsentModeV2Flags): void {
  window.dataLayer = window.dataLayer || [];
  const gtag =
    window.gtag ??
    function pushGtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };

  gtag("consent", "update", {
    ad_storage: flags.adStorage,
    analytics_storage: flags.analyticsStorage,
    ad_user_data: flags.adUserData,
    ad_personalization: flags.adPersonalization,
  });

  window.dataLayer.push({
    event: "consent_state_updated",
    consent_v2: flags,
  });
}
