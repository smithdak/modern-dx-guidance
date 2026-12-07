import type { NextRequest } from "next/server";

export interface ServerConsentVerification {
  gpcActive: boolean;
  analyticsPermitted: boolean;
  thirdPartySharingPermitted: boolean;
}

export function verifyServerSideConsent(req: NextRequest): ServerConsentVerification {
  const gpcActive = req.headers.get("sec-gpc") === "1";
  const consentCookie = req.cookies.get("dxp_consent")?.value;

  if (!consentCookie) {
    return {
      gpcActive,
      analyticsPermitted: false,
      thirdPartySharingPermitted: false,
    };
  }

  try {
    const parsed = JSON.parse(consentCookie) as {
      analytics?: "granted" | "denied";
      advertising?: "granted" | "denied";
    };
    return {
      gpcActive,
      analyticsPermitted: parsed.analytics === "granted",
      thirdPartySharingPermitted: !gpcActive && parsed.advertising === "granted",
    };
  } catch {
    return {
      gpcActive,
      analyticsPermitted: false,
      thirdPartySharingPermitted: false,
    };
  }
}
