import { AnalyticsBrowser, type Plugin } from "@segment/analytics-next";

export interface ConsentSnapshot {
  analytics: boolean;
  advertising: boolean;
}

let getConsentState: () => ConsentSnapshot = () => ({
  analytics: false,
  advertising: false,
});

const consentGatePlugin: Plugin = {
  name: "CMP Consent Gate",
  type: "before",
  version: "1.0.0",
  isLoaded: () => true,
  load: async () => undefined,
  track: (ctx) => enforceConsent(ctx),
  page: (ctx) => enforceConsent(ctx),
  identify: (ctx) => enforceConsent(ctx),
};

function enforceConsent<
  T extends { event: { integrations?: Record<string, boolean> }; cancel: () => void },
>(ctx: T): T {
  const consent = getConsentState();
  if (!consent.analytics) {
    ctx.cancel();
    return ctx;
  }
  ctx.event.integrations = {
    ...ctx.event.integrations,
    "Google Ads": consent.advertising,
  };
  return ctx;
}

export async function initSegmentBrowser(
  writeKey: string,
  consentReader: () => ConsentSnapshot,
): Promise<AnalyticsBrowser> {
  getConsentState = consentReader;
  const [analytics] = await AnalyticsBrowser.load(
    {
      writeKey,
      cdnURL: "https://www.example.com/seg/assets",
    },
    {
      integrations: {
        "Segment.io": {
          apiHost: "www.example.com/seg/v1",
          protocol: "https",
        },
      },
    },
  );
  await analytics.register(consentGatePlugin);
  return analytics;
}
