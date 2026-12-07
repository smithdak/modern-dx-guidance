export interface EdgeEnv {
  SEGMENT_PROFILES_KV: {
    get: (key: string, opts: { type: "json"; cacheTtl: number }) => Promise<unknown>;
  };
}

export async function readEdgeProfileState(env: EdgeEnv, userId: string) {
  return env.SEGMENT_PROFILES_KV.get(`profile:${userId}`, {
    type: "json",
    cacheTtl: 30,
  });
}

export async function proxySegmentIngestion(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname.startsWith("/seg/v1/")) {
    const targetUrl = `https://api.segment.io/v1/${url.pathname.slice("/seg/v1/".length)}`;
    const response = await fetch(targetUrl, {
      method: request.method,
      headers: { "Content-Type": "application/json" },
      body: request.body,
    });
    return new Response(response.body, {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return new Response("Not Found", { status: 404 });
}
