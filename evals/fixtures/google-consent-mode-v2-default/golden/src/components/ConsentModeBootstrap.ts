export function getConsentModeInitScript(regionDefaultDenied: string[]): string {
  const eeaRegions = JSON.stringify(regionDefaultDenied);

  return `
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}

    gtag('consent', 'default', {
      'ad_storage': 'denied',
      'analytics_storage': 'denied',
      'ad_user_data': 'denied',
      'ad_personalization': 'denied',
      'functionality_storage': 'denied',
      'personalization_storage': 'denied',
      'security_storage': 'granted',
      'region': ${eeaRegions},
      'wait_for_update': 500
    });

    gtag('set', 'ads_data_redaction', true);
    gtag('set', 'url_passthrough', false);
  `.trim();
}
