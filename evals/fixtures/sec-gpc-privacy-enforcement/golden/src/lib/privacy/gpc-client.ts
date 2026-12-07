declare global {
  interface Navigator {
    globalPrivacyControl?: boolean;
  }
}

export interface EffectivePrivacyPolicy {
  gpcDetected: boolean;
  allowSaleOrSharing: boolean;
  allowTargetedAdvertising: boolean;
  allowAnalytics: boolean;
}

export function resolveEffectivePrivacyPolicy(options: {
  edgeGpcHeader: boolean;
  regime: "opt-in" | "opt-out";
  cmpAnalyticsGranted: boolean;
  cmpAdvertisingGranted: boolean;
  explicitOverrideAfterGpc?: boolean;
}): EffectivePrivacyPolicy {
  const domGpc =
    typeof navigator !== "undefined" && navigator.globalPrivacyControl === true;
  const gpcDetected = options.edgeGpcHeader || domGpc;

  if (options.regime === "opt-in") {
    return {
      gpcDetected,
      allowSaleOrSharing: options.cmpAdvertisingGranted && !gpcDetected,
      allowTargetedAdvertising: options.cmpAdvertisingGranted && !gpcDetected,
      allowAnalytics: options.cmpAnalyticsGranted,
    };
  }

  const optOutActive = gpcDetected && !options.explicitOverrideAfterGpc;
  return {
    gpcDetected,
    allowSaleOrSharing: !optOutActive && options.cmpAdvertisingGranted,
    allowTargetedAdvertising: !optOutActive && options.cmpAdvertisingGranted,
    allowAnalytics: options.cmpAnalyticsGranted,
  };
}
