import { NextRequest, NextResponse } from "next/server";

const EEA_UK_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR",
  "HU", "IS", "IE", "IT", "LV", "LI", "LT", "LU", "MT", "NL", "NO", "PL",
  "PT", "RO", "SK", "SI", "ES", "SE", "GB", "CH",
]);

export function privacyEdgeMiddleware(req: NextRequest): NextResponse {
  const gpcHeader = req.headers.get("sec-gpc") === "1";
  const country = (
    req.headers.get("x-vercel-ip-country") ??
    req.headers.get("cf-ipcountry") ??
    ""
  ).toUpperCase();
  const isOptInJurisdiction = country === "" || EEA_UK_COUNTRIES.has(country);

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-privacy-gpc", gpcHeader ? "1" : "0");
  requestHeaders.set("x-privacy-regime", isOptInJurisdiction ? "opt-in" : "opt-out");

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set("Vary", "Sec-GPC");
  return response;
}
