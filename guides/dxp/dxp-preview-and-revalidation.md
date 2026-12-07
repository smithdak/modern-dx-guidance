---
name: dxp-preview-and-revalidation
description: Implement secure Draft Mode preview sessions, HMAC-verified webhook cache-tag revalidation, and stale-while-revalidate CDN headers for headless DXP.
category: dxp
guide-type: pattern
platforms:
  - nextjs
  - vercel
  - sitecore-xm-cloud
  - contentful
  - sanity
  - optimizely-cms-saas
standards:
  - hmac-sha256
  - rfc-9111-http-caching
  - owasp-asvs
previewFeature: false
last-verified: "2026-12"
---

# DXP Preview Sessions & On-Demand Cache Revalidation

Enterprise editorial teams expect two seemingly contradictory capabilities from a headless DXP: instant live preview of unpublished drafts inside the CMS visual editor, and sub-50ms edge-cached delivery for public visitors that updates within seconds of publishing. Achieving both safely requires strict isolation of Draft Mode sessions, timing-safe webhook signature verification, and granular cache-tag invalidation.

## When to Use

- Implementing `/api/draft` (enable/disable preview) endpoints for Next.js App Router or React Router storefronts.
- Building webhook handlers triggered by Sitecore Experience Edge, Optimizely Graph, Contentful, or Sanity publish events.
- Replacing coarse time-based polling (`revalidate: 60`) or full-site rebuilds with targeted cache-tag invalidation (`revalidateTag`).
- Securing preview iframes against unauthorized draft content exposure and cross-origin framing attacks.

## Recommended Architecture & Implementation

### 1. Timing-Safe Secret Validation & Restricted Preview Enablement

Never accept arbitrary redirect URLs in a preview route (open-redirect vulnerability) or validate secrets with `===` (timing attack). Validate the preview secret with `crypto.timingSafeEqual`, constrain redirects to relative same-origin paths, and enable framework Draft Mode with `SameSite=None; Secure` cookies only when embedded inside an authorized CMS origin via `Content-Security-Policy: frame-ancestors`.

```typescript
// app/api/preview/enable/route.ts
import { timingSafeEqual } from "node:crypto";
import { draftMode } from "next/headers";
import { redirect } from "next/navigation";

function secretsMatch(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function sanitizeRelativePath(rawPath: string | null): string {
  if (!rawPath || !rawPath.startsWith("/") || rawPath.startsWith("//")) {
    return "/";
  }
  return rawPath;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const secret = searchParams.get("secret");
  const slug = sanitizeRelativePath(searchParams.get("slug"));

  if (!secretsMatch(secret, process.env.DXP_PREVIEW_SECRET)) {
    return new Response("Unauthorized preview request", { status: 401 });
  }

  const draft = await draftMode();
  draft.enable();

  redirect(slug);
}
```

### 2. HMAC-Verified Webhook On-Demand Tag Revalidation

Assign deterministic cache tags when fetching DXP content (e.g., `tenant:${tenantId}:route:${slug}`, `tenant:${tenantId}:entry:${entryId}`, `tenant:${tenantId}:nav`). On publish/unpublish webhooks, verify the vendor HMAC-SHA256 signature over the raw request body, compute affected tags, and call `revalidateTag` rather than purging the entire site.

```typescript
// app/api/dxp/revalidate/route.ts
import { createHmac, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

interface PublishWebhookPayload {
  tenantId: string;
  eventType: "publish" | "unpublish" | "delete";
  entryId: string;
  affectedRoutes?: string[];
  globalNavChanged?: boolean;
}

function verifyHmacSha256(rawBody: string, signatureHeader: string | null, secret: string): boolean {
  if (!signatureHeader) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const cleanProvided = signatureHeader.replace(/^sha256=/i, "");
  const a = Buffer.from(cleanProvided, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-dxp-signature");
  const webhookSecret = process.env.DXP_REVALIDATE_WEBHOOK_SECRET;

  if (!webhookSecret || !verifyHmacSha256(rawBody, signature, webhookSecret)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  const payload = JSON.parse(rawBody) as PublishWebhookPayload;
  const purgedTags: string[] = [];

  const entryTag = `tenant:${payload.tenantId}:entry:${payload.entryId}`;
  revalidateTag(entryTag, "max");
  purgedTags.push(entryTag);

  for (const route of payload.affectedRoutes ?? []) {
    const routeTag = `tenant:${payload.tenantId}:route:${route}`;
    revalidateTag(routeTag, "max");
    purgedTags.push(routeTag);
  }

  if (payload.globalNavChanged) {
    const navTag = `tenant:${payload.tenantId}:nav`;
    revalidateTag(navTag, "max");
    purgedTags.push(navTag);
  }

  return NextResponse.json({ revalidated: true, purgedTags });
}
```

### 3. Edge CDN Cache Headers & Preview Isolation

Configure public editorial pages with `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400` (or platform surrogate keys paired with tag invalidation) and enforce `Cache-Control: private, no-store, max-age=0` whenever Draft Mode or a preview cookie/token is active. Restrict preview iframe embedding via `frame-ancestors` in `next.config` or edge headers to only your authorized CMS studio/editor domains.

Cross-reference {{ GUIDE_REF('sitecore-xm-cloud-content-sdk') }}, {{ GUIDE_REF('optimizely-cms-saas-graph') }}, and {{ GUIDE_REF('contentful-sanity-headless-patterns') }} for each vendor's native preview protocol.

## Anti-Patterns & Deprecated Approaches

- **Triggering full CI/CD static rebuilds on every CMS publish:** Rebuilding and redeploying an entire 10,000-page Next.js site whenever an editor fixes a typo creates multi-minute publish queues and thrashes deployments.
- **Unauthenticated `GET /api/revalidate?path=/` endpoints:** Exposing path revalidation without HMAC verification allows attackers to trigger origin cache-busting DoS floods.
- **Passing CMS preview tokens in client-visible `NEXT_PUBLIC_*` variables:** Exposing preview tokens in browser bundles lets any visitor query unpublished products, press releases, or pricing directly from the DXP Preview API.
- **Broad `revalidatePath("/", "layout")` on every edit:** Purging the root layout wipes out the entire site cache on every minor content edit, causing origin GraphQL rate-limit spikes.

## Enterprise & Multi-Team Delivery Considerations

- **Publish Burst Debouncing:** Large batch imports (e.g., 500 product spec updates) can fire hundreds of webhooks in seconds; coalesce or deduplicate revalidation events through a short-window queue or batch tag purge so the origin CMS GraphQL endpoint is not overwhelmed.
- **Reference Dependency Graph:** Updating a shared legal disclaimer or header link must purge referencing routes via an `entry:<id>` tag attached during the initial GraphQL/GROQ fetch.
- **Preview Exit & Cookie Hygiene:** Always provide an explicit `/api/preview/disable` route and visual banner so QA testers and editors do not accidentally browse production with Draft Mode enabled.
- **Observability:** Emit structured logs/metrics for `dxp.revalidate.tags_count` and webhook verification failures to detect stale-content incidents quickly.

## Verification Checklist

- [ ] Preview enablement uses `timingSafeEqual` secret comparison and rejects open-redirect external URLs (`https://...` or `//...`).
- [ ] Responses rendered in Draft Mode emit `Cache-Control: private, no-store` and cannot pollute CDN caches.
- [ ] `frame-ancestors` CSP header restricts iframe embedding exclusively to verified CMS editor origins.
- [ ] Revalidation webhook verifies HMAC-SHA256 over the raw body and returns HTTP 401 on invalid signatures.
- [ ] Editing a shared component entry invalidates dependent pages via `entry:<id>` cache tags without purging unrelated tenants.
