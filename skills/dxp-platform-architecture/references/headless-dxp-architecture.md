# Headless DXP Architecture, Preview & Revalidation

Enterprise DXP deliveries frequently span separate frontend, CMS, commerce, and infrastructure squads. Enforcing strict architectural boundaries keeps editorial velocity high without sacrificing Core Web Vitals or cache hit ratios.

## 1. Composable BFF & Domain Boundaries

- **Never leak CMS schemas into the design system**: UI components should accept clean, brand-agnostic domain props (`HeroProps`, `ProductTeaserProps`), mapped via typed adapters in `src/lib/cms/mappers/`.
- **Enforce timeouts and circuit breakers**: Wrap upstream CMS GraphQL/REST calls with `AbortSignal.timeout(3000)` and bounded fallbacks so a degraded origin does not cascade into 5xx storefront outages.
- **Multi-brand / multi-locale resolution**: Resolve `{ brand, locale, currency }` once in edge middleware from hostname + path prefix (`x-brand`, `x-locale` request headers) and normalize `Vary` keys so CDN caches remain deterministic.

## 2. Secure Preview & Draft Mode

Never enable preview mode via an unauthenticated query string alone (e.g. `?preview=true`). Validate a signed preview handshake or HMAC-verified CMS token, set an `HttpOnly`, `SameSite=None`, `Secure` draft cookie (required for cross-origin CMS visual editor iframes), and emit `Cache-Control: private, no-store`.

```ts
// app/api/preview/route.ts
import { timingSafeEqual } from "node:crypto";
import { draftMode } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

export async function GET(request: NextRequest) {
  const secret = request.nextUrl.searchParams.get("secret") ?? "";
  const slug = request.nextUrl.searchParams.get("slug") ?? "/";
  const expected = process.env.PREVIEW_SECRET ?? "";

  if (!expected || !safeCompare(secret, expected)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Prevent open redirect: only allow relative internal paths
  const safePath = slug.startsWith("/") && !slug.startsWith("//") ? slug : "/";
  const draft = await draftMode();
  draft.enable();

  const response = NextResponse.redirect(new URL(safePath, request.url));
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
```

## 3. Webhook-Driven Cache Tag Revalidation

Verify CMS webhook HMAC signatures over the raw request body before calling `revalidateTag` / `revalidatePath` or purging CDN surrogate keys.

```ts
// app/api/revalidate/route.ts
import { createHmac, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";

function verifySignature(rawBody: string, signatureHex: string, secret: string): boolean {
  const expectedHex = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(signatureHex, "utf8");
  const b = Buffer.from(expectedHex, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-cms-signature") ?? "";
  const secret = process.env.CMS_WEBHOOK_SECRET ?? "";

  if (!secret || !verifySignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const payload = JSON.parse(rawBody) as { tags?: string[] };
  const tags = Array.isArray(payload.tags) ? payload.tags.slice(0, 50) : [];
  for (const tag of tags) {
    revalidateTag(tag, "max");
  }

  return NextResponse.json({ revalidated: tags, timestamp: Date.now() });
}
```

## Anti-Patterns to Avoid

- **Full-site cache flushes on every edit**: Invalidating `*` on every CMS publish destroys CDN hit rates and causes origin stampedes during busy editorial periods.
- **Unauthenticated `?preview=1` toggles**: Exposes unpublished pricing, embargoed launches, and draft pages to crawlers and cache poisoning.
- **Client-side CMS SDK fetching on initial page load**: Hurts LCP and exposes unpublished/internal API details; fetch layout and above-the-fold content on the server/edge.

## Verification Checklist

- [ ] Preview endpoint uses constant-time secret/HMAC verification and validates internal redirect paths.
- [ ] Draft responses include `Cache-Control: private, no-store`.
- [ ] Webhook handler verifies signature over raw request body and invalidates scoped cache tags (`brand:locale:route` or entity IDs).
- [ ] Multi-brand/locale middleware strips untrusted incoming `x-brand`/`x-locale` client headers before setting resolved values.
