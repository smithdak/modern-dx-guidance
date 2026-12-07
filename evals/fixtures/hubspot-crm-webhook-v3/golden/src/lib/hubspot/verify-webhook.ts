import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_AGE_MS = 5 * 60 * 1000;

const HUBSPOT_URI_DECODE_MAP: Record<string, string> = {
  "%3A": ":",
  "%2F": "/",
  "%3F": "?",
  "%40": "@",
  "%21": "!",
  "%24": "$",
  "%27": "'",
  "%28": "(",
  "%29": ")",
  "%2A": "*",
  "%2C": ",",
  "%3B": ";",
};

function decodeHubSpotSignatureUri(rawUrl: string): string {
  return rawUrl.replace(
    /%(?:3A|2F|3F|40|21|24|27|28|29|2A|2C|3B)/gi,
    (match) => HUBSPOT_URI_DECODE_MAP[match.toUpperCase()] ?? match,
  );
}

export function verifyHubSpotSignatureV3(params: {
  method: string;
  fullUrl: string;
  rawBody: string;
  signatureV3Header: string | null;
  timestampHeader: string | null;
  clientSecret: string;
  nowMs?: number;
}): boolean {
  const { signatureV3Header, timestampHeader } = params;
  if (!signatureV3Header || !timestampHeader) return false;

  const timestampMs = Number(timestampHeader);
  const now = params.nowMs ?? Date.now();
  if (!Number.isFinite(timestampMs) || Math.abs(now - timestampMs) > MAX_AGE_MS) {
    return false;
  }

  const decodedUri = decodeHubSpotSignatureUri(params.fullUrl);
  const sourceString = `${params.method.toUpperCase()}${decodedUri}${params.rawBody}${timestampHeader}`;

  const expectedBase64 = createHmac("sha256", params.clientSecret)
    .update(sourceString, "utf8")
    .digest("base64");

  const sigBuf = Buffer.from(signatureV3Header, "utf8");
  const expBuf = Buffer.from(expectedBase64, "utf8");
  if (sigBuf.length !== expBuf.length) return false;

  return timingSafeEqual(sigBuf, expBuf);
}

export async function handleHubSpotWebhook(request: Request, clientSecret: string) {
  const rawBody = await request.text();
  const valid = verifyHubSpotSignatureV3({
    method: request.method,
    fullUrl: request.url,
    rawBody,
    signatureV3Header: request.headers.get("X-HubSpot-Signature-v3"),
    timestampHeader: request.headers.get("X-HubSpot-Request-Timestamp"),
    clientSecret,
  });
  if (!valid) {
    return new Response("Invalid signature", { status: 401 });
  }
  return Response.json({ ok: true });
}
