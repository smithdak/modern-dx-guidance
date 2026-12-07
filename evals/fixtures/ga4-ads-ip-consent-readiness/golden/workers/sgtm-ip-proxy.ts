import { getAnonymizedIpAddress } from "../sgtm/anonymized-ip-variable.ts";

const SGTM_ORIGIN = "https://metrics.example.com";

export async function forwardFirstPartyTagRequest(
  request: Request,
): Promise<Response> {
  const rawIp =
    request.headers.get("CF-Connecting-IP") ??
    request.headers.get("x-real-ip") ??
    "";
  const maskedIp = getAnonymizedIpAddress(rawIp);

  const headers = new Headers(request.headers);
  headers.delete("x-real-ip");
  headers.delete("cf-connecting-ip");
  if (maskedIp) {
    headers.set("X-Forwarded-For", maskedIp);
  } else {
    headers.delete("X-Forwarded-For");
  }

  const targetUrl = new URL(request.url);
  targetUrl.hostname = new URL(SGTM_ORIGIN).hostname;
  return fetch(targetUrl.toString(), {
    method: request.method,
    headers,
    body: request.body,
  });
}
