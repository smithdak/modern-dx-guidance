declare function gtag(...args: unknown[]): void;

export function initLegacyTracking(): void {
  gtag("consent", "default", {
    ad_storage: "denied",
    analytics_storage: "denied",
  });
  gtag("set", "ads_data_redaction", false);
  gtag("config", "G-EXAMPLE123", {
    anonymize_ip: true,
    allow_google_signals: false,
  });
  gtag("config", "AW-987654321");
}
