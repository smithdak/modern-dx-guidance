const SGTM_ORIGIN = "https://sgtm.example.com";

export async function handleSgtmProxy(request: Request): Promise<Response> {
  const clientIp =
    request.headers.get("CF-Connecting-IP") ??
    request.headers.get("x-real-ip") ??
    "";
  const headers = new Headers(request.headers);
  headers.set("X-Forwarded-For", clientIp);

  const targetUrl = new URL(request.url);
  targetUrl.hostname = new URL(SGTM_ORIGIN).hostname;
  return fetch(targetUrl.toString(), {
    method: request.method,
    headers,
    body: request.body,
  });
}
