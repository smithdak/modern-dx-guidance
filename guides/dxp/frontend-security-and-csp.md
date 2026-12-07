---
name: frontend-security-and-csp
description: Harden apps and packages with Snyk-style SAST, secret hygiene, secure cookies, strict CSP/CORS/TLS, and package.json supply-chain controls mapped to CWE and OWASP.
category: dxp
guide-type: pattern
platforms:
  - nextjs
  - react
  - vercel
  - cloudflare-workers
standards:
  - owasp-asvs
  - owasp-top-10
  - cwe-top-25
  - w3c-csp-3
  - w3c-trusted-types
  - sri
previewFeature: false
last-verified: "2026-12"
---

# Application Security, SAST, Secret Hygiene & Supply-Chain Controls

Composable DXP storefronts and full-stack web applications aggregate headless CMS rich text, commerce APIs, edge middleware, third-party Martech scripts, and npm dependency graphs. A single unsanitized DOM sink, SQL or command injection path, SSRF endpoint, leaked secret, permissive cookie, `'unsafe-inline'` Content Security Policy, or unpinned dependency can compromise the entire security boundary. Establishing deterministic Snyk-style guardrails across **SAST (code sinks), secrets, HTTP/cookie config, and `package.json` supply-chain hygiene**—mapped to CWE and OWASP Top 10—keeps multi-team deliveries secure by default.

## When to Use

- Auditing React, Next.js, and TypeScript/Node codebases for XSS DOM sinks, dynamic code evaluation, command/SQL/NoSQL injection, path traversal, SSRF, prototype pollution, and open redirects.
- Checking environment variables, preview/revalidation handlers, and configuration files to keep private keys, tokens, and signing secrets off client bundles and source control.
- Hardening external `target="_blank"` links, Subresource Integrity (SRI), session/auth cookie attributes (`HttpOnly`, `Secure`, `SameSite`), CSP nonces (`'strict-dynamic'`), CORS allowlists, and TLS verification.
- Auditing `package.json` manifests for wildcard/unpinned dependencies, insecure registries, risky lifecycle scripts, and known vulnerable package versions.

## Recommended Architecture & Implementation

### 1. Eliminate XSS & Unsafe DOM Sinks (`CWE-79` · `OWASP A03:2021`)

Treat every CMS, URL, and user-supplied string as untrusted before it reaches DOM insertion APIs (`.innerHTML`, `.outerHTML`, `.insertAdjacentHTML()`, `document.write()`, or React `dangerouslySetInnerHTML`). Prefer safe DOM node construction (`document.createElement`, `textContent`) or structured Portable Text / AST block renderers. When raw HTML markup is unavoidable, sanitize with an allowlist sanitizer (`DOMPurify.sanitize` or `sanitizeHtml`) or a browser `TrustedTypes` policy, and escape `<` characters (`\u003c`) when serializing SSR JSON-LD via `serializeJsonLd` (see {{ GUIDE_REF('structured-data-json-ld') }}).

```tsx
// Avoid: raw HTML string injection or unescaped JSON-LD in DOM sinks
export function UnsafeWidget({ html, ldData }: { html: string; ldData: Record<string, unknown> }) {
  return (
    <>
      <div dangerouslySetInnerHTML={{ __html: html }} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ldData) }}
      />
    </>
  );
}

// Prefer: structured DOM rendering or explicit sanitizer + escaped JSON-LD
import { serializeJsonLd } from "@/lib/seo/json-ld";
import { sanitizeHtml } from "@/lib/security/sanitize";

export function SafeWidget({ html, ldData }: { html: string; ldData: Record<string, unknown> }) {
  const cleanHtml = sanitizeHtml(html);
  return (
    <>
      <div dangerouslySetInnerHTML={{ __html: cleanHtml }} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(ldData) }}
      />
    </>
  );
}
```

### 2. Ban Dynamic Code Evaluation (`CWE-95` · `OWASP A03:2021`)

Never pass strings to `eval()`, `new Function()`, `setTimeout("...")`, or `setInterval("...")`. String evaluation bypasses static analysis, blocks strict CSP enforcement (`'unsafe-eval'` removal), and creates code-injection vectors if expression inputs ever originate from CMS rules or query parameters.

```typescript
// Avoid: dynamic string code execution
function scheduleUnsafe(fnBody: string, delayMs: number): void {
  setTimeout(fnBody, delayMs);
}

// Prefer: direct function callbacks and declarative expression maps
const ALLOWED_TRANSFORMS: Record<string, (value: number) => number> = {
  double: (value) => value * 2,
  negate: (value) => -value,
};

export function runSafeTransform(name: string, input: number, delayMs: number): void {
  const transform = ALLOWED_TRANSFORMS[name];
  if (!transform) return;
  setTimeout(() => {
    void transform(input);
  }, delayMs);
}
```

### 3. Enforce Secret Hygiene & Server-Only Boundaries (`CWE-798` · `OWASP A07:2021`)

Keep private keys, PEM blocks, cloud IAM credentials, payment secret keys, and CMS preview/admin tokens strictly in server-only environment variables (`process.env.CMS_PREVIEW_SECRET`), never in source literals or browser-exposed prefixes (`NEXT_PUBLIC_*_SECRET`, `VITE_*_PRIVATE_KEY`, `REACT_APP_*_CLIENT_SECRET`). Pair server-side webhook and preview checks with `crypto.timingSafeEqual` as documented in {{ GUIDE_REF('dxp-preview-and-revalidation') }}.

```typescript
// Avoid: leaking secrets through public client env prefixes or hardcoded defaults
export const clientConfig = {
  apiSecret: process.env.NEXT_PUBLIC_PAYMENT_API_SECRET ?? "placeholder-do-not-ship",
};

// Prefer: server-only environment resolution with fail-closed validation
export function getServerSigningSecret(): string {
  const secret = process.env.DXP_WEBHOOK_SECRET;
  if (!secret) {
    throw new Error("Missing required server secret: DXP_WEBHOOK_SECRET");
  }
  return secret;
}
```

### 4. Validate Redirects & Block `javascript:` URIs (`CWE-601` / `CWE-79` · `OWASP A01:2021`)

Validate every `returnUrl`, `next`, or `slug` query parameter before calling `redirect()`, `NextResponse.redirect()`, `Response.redirect()`, or assigning `window.location`. Reject `javascript:`, `vbscript:`, `data:`, and protocol-relative `//host` URLs in both redirect handlers and rendered `href`/`src`/`action` attributes.

```typescript
// Avoid: open redirect from unvalidated query parameters
export function unsafeRedirect(requestUrl: URL): Response {
  const target = requestUrl.searchParams.get("next") ?? "/";
  return Response.redirect(target, 302);
}

// Prefer: explicit relative path or origin allowlist verification
const ALLOWED_HOSTS = new Set(["www.example.com", "checkout.example.com"]);

export function isAllowedRedirectUrl(rawTarget: string, currentOrigin: string): boolean {
  if (rawTarget.startsWith("/") && !rawTarget.startsWith("//")) {
    return !rawTarget.toLowerCase().includes("javascript:");
  }
  try {
    const parsed = new URL(rawTarget, currentOrigin);
    return parsed.protocol === "https:" && ALLOWED_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

export function safeRedirect(requestUrl: URL): Response {
  const candidate = requestUrl.searchParams.get("next") ?? "/";
  const safePath = isAllowedRedirectUrl(candidate, requestUrl.origin) ? candidate : "/";
  return Response.redirect(new URL(safePath, requestUrl.origin), 302);
}
```

### 5. Harden External Links, SRI & Third-Party Scripts (`CWE-353` / `CWE-1022` · `OWASP A05:2021`)

Add `rel="noopener noreferrer"` to every external `<a target="_blank">` link to prevent reverse tabnabbing (`window.opener` access). Load third-party scripts exclusively over `https://`, and attach Subresource Integrity (`integrity="sha384-..." crossorigin="anonymous"`) on static CDN scripts whose contents are version-pinned.

Dynamic Martech tag managers and Consent Management Platforms (such as `googletagmanager.com/gtm.js`, `googletagmanager.com/gtag/js`, `cdn.cookielaw.org`, `consent.cookiebot.com`, `cdn.optimizely.com`, and `cdn.segment.com`) serve live container configurations whose hashes rotate on publish and therefore cannot use static SRI hashes; constrain those exceptions explicitly via consent gating ({{ GUIDE_REF('cmp-tcf-gpp-implementation') }}) and strict CSP nonces or origin allowlists.

```html
<!-- Avoid: missing rel="noopener noreferrer", insecure http://, and missing SRI -->
<a href="https://partner.example.com" target="_blank">Partner Portal</a>
<script src="http://cdn.example.com/widget/1.4.0/widget.js"></script>

<!-- Prefer: hardened external link and HTTPS + SRI static subresource -->
<a href="https://partner.example.com" target="_blank" rel="noopener noreferrer">Partner Portal</a>
<script
  src="https://cdn.example.com/widget/1.4.0/widget.js"
  integrity="sha384-PLACEHOLDER_SHA384_DIGEST"
  crossorigin="anonymous"
></script>
```

### 6. Deploy Nonce-Based CSP (`'strict-dynamic'`), Strict CORS & TLS (`CWE-942` / `CWE-295` · `OWASP A05:2021`)

Generate a cryptographically random per-request CSP nonce in edge middleware so `script-src` avoids `'unsafe-inline'` and `'unsafe-eval'`, using `'strict-dynamic'` to allow nonce-verified loaders to bootstrap approved dependencies. Never pair `Access-Control-Allow-Origin: *` with `Access-Control-Allow-Credentials: true`, and never disable TLS certificate checks (`rejectUnauthorized: false` or `NODE_TLS_REJECT_UNAUTHORIZED=0`) outside guarded local development.

```typescript
// middleware.ts — per-request nonce CSP and strict CORS helper
import { NextResponse, type NextRequest } from "next/server";

const ALLOWED_CORS_ORIGINS = new Set(["https://www.example.com", "https://app.example.com"]);

export function middleware(request: NextRequest): NextResponse {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self'",
    "img-src 'self' https: data:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'self'",
    "upgrade-insecure-requests",
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);

  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");

  const origin = request.headers.get("origin");
  if (origin && ALLOWED_CORS_ORIGINS.has(origin)) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Credentials", "true");
    response.headers.set("Vary", "Origin");
  }

  return response;
}
```

### 7. Prevent Command, SQL & NoSQL Injection (`CWE-78` / `CWE-89` · `OWASP A03:2021`)

Never concatenate or interpolate untrusted request data into shell commands or database queries. For subprocess execution, use `execFile` or `spawn` with an explicit argument array and `shell: false` instead of `exec`, `execSync`, or `spawn(..., { shell: true })`. For SQL and NoSQL queries, use bound parameters (`$1`, `?`, `Prisma.sql`, or typed ORM filters) instead of string-interpolated `.query()`, `.execute()`, `.$queryRawUnsafe()`, `.$executeRawUnsafe()`, or MongoDB `$where` expressions.

```typescript
// Avoid: shell command interpolation and unsafe raw SQL concatenation
import { execSync } from "node:child_process";

export function runUnsafeReport(tenantId: string): string {
  return execSync(`report-cli --tenant ${tenantId}`, { encoding: "utf8" });
}

export async function findUnsafeUser(db: { query: (sql: string) => Promise<unknown> }, email: string) {
  return db.query(`SELECT id, role FROM users WHERE email = '${email}'`);
}

// Prefer: execFile/spawn with shell: false and parameterized SQL queries
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function runSafeReport(tenantId: string): Promise<string> {
  if (!/^[a-z0-9-]+$/i.test(tenantId)) {
    throw new Error("Invalid tenantId");
  }
  const { stdout } = await execFileAsync("report-cli", ["--tenant", tenantId], { shell: false });
  return stdout;
}

export async function findSafeUser(
  db: { query: (sql: string, params: unknown[]) => Promise<unknown> },
  email: string,
) {
  return db.query("SELECT id, role FROM users WHERE email = $1", [email]);
}
```

### 8. Contain Filesystem Paths & Prevent SSRF (`CWE-22` / `CWE-918` · `OWASP A10:2021`)

Normalize user-supplied file identifiers before calling `fs.*` APIs: resolve against an explicit base directory (`path.resolve(baseDir, path.basename(input))`) and verify containment with `resolved.startsWith(baseDir + path.sep)` so `../` traversal sequences fail closed. For server-side `fetch()`, `axios`, or `http.request()` calls, validate destination URLs against an explicit `ALLOWED_HOSTS` allowlist (`isAllowedUrl`) over `https:` and block loopback, link-local (`169.254.169.254`), and private RFC-1918 addresses to prevent Server-Side Request Forgery (SSRF).

```typescript
// Avoid: uncontained path join and unvalidated server-side fetch
import { readFile } from "node:fs/promises";
import path from "node:path";

export async function readUnsafeAsset(userFile: string): Promise<string> {
  return readFile(path.join(process.cwd(), "uploads", userFile), "utf8");
}

// Prefer: baseDir + path.sep containment and explicit SSRF host allowlist
const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");
const ALLOWED_WEBHOOK_HOSTS = new Set(["api.example.com", "hooks.example.com"]);

export function resolveSafePath(userFile: string): string {
  const safeName = path.basename(userFile);
  const resolved = path.resolve(UPLOADS_DIR, safeName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error("Path traversal blocked");
  }
  return resolved;
}

export function isAllowedUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" && ALLOWED_WEBHOOK_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

export async function fetchSafeWebhook(targetUrl: string): Promise<Response> {
  if (!isAllowedUrl(targetUrl)) {
    throw new Error("Disallowed outbound host");
  }
  return fetch(targetUrl);
}
```

### 9. Guard Against Prototype Pollution & Unsafe Deserialization (`CWE-1321` / `CWE-502` · `OWASP A08:2021`)

Dynamic deep-merge helpers that assign `target[key] = source[key]` without filtering `__proto__`, `constructor`, and `prototype` allow attackers to mutate `Object.prototype` across a Node.js runtime. Guard dynamic property keys explicitly, check own properties with `Object.hasOwn()`, and use null-prototype maps (`Object.create(null)`) for untrusted lookup dictionaries. Parse untrusted structured data exclusively with `JSON.parse()` or safe YAML schemas (`JSON_SCHEMA` / `yaml.safeLoad`), never `node-serialize` (`unserialize()`) or arbitrary code-executing loaders.

```typescript
// Avoid: unguarded recursive merge vulnerable to prototype pollution
export function unsafeMerge(target: Record<string, unknown>, source: Record<string, unknown>) {
  for (const key in source) {
    target[key] = source[key];
  }
  return target;
}

// Prefer: Object.hasOwn + __proto__/constructor/prototype guard + Object.create(null)
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function safeMerge(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = Object.assign(Object.create(null), target);
  for (const key of Object.keys(source)) {
    if (FORBIDDEN_KEYS.has(key) || !Object.hasOwn(source, key)) continue;
    out[key] = source[key];
  }
  return out;
}
```

### 10. Harden Session & Authentication Cookies (`CWE-614` / `CWE-1004` · `OWASP A05:2021`)

All session, authentication, CSRF, and bearer-token cookies must set `HttpOnly` (blocking JavaScript `document.cookie` theft), `Secure` (requiring HTTPS in production), and `SameSite=Lax` or `SameSite=Strict` (mitigating CSRF). Reserve `SameSite=None; Secure` strictly for documented cross-site SSO flows, and differentiate sensitive auth cookies from non-sensitive UI/consent preference cookies (`theme`, `locale`, `OptanonConsent`).

```typescript
// Avoid: session cookie exposed to JS or missing Secure/SameSite
export function setUnsafeSessionCookie(res: { cookie: (n: string, v: string, o: Record<string, unknown>) => void }, token: string) {
  res.cookie("session_token", token, { httpOnly: false, secure: false });
}

// Prefer: HttpOnly, Secure, SameSite=Lax on auth/session cookies
export function setSafeSessionCookie(res: { cookie: (n: string, v: string, o: Record<string, unknown>) => void }, token: string) {
  res.cookie("session_token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}
```

### 11. Enforce `package.json` Dependency & Supply-Chain Hygiene (`CWE-1104` / `CWE-829` · `OWASP A06:2021`)

Treat `package.json` and lockfiles as executable security boundaries:

- **Pin Versions & Registries:** Never use wildcard or floating ranges (`"*"`, `"latest"`, `"x"`), unencrypted `http://` tarball registries, or unpinned `git://` / `git+https://` dependencies lacking a full 40-character commit SHA (`#<sha40>`).
- **Restrict Lifecycle Scripts:** Never run remote download/exec chains (`curl`, `wget`, `powershell`, `iex`, or `eval`) inside `preinstall`, `install`, or `postinstall` scripts; disable untrusted install scripts in CI when possible (`--ignore-scripts`).
- **Patch Known CVEs & Ban Risky Packages:** Upgrade packages past critical/high vulnerability floors (for example `lodash >= 4.17.21`, `axios >= 1.6.0`, `jsonwebtoken >= 9.0.0`, `minimist >= 1.2.6`, `semver >= 7.5.2`) and ban compromised or unsafe packages (`node-serialize`, `vm2`, `event-stream`).

```json
{
  "dependencies": {
    "axios": "^1.7.9",
    "jsonwebtoken": "^9.0.2",
    "lodash": "^4.17.21"
  },
  "scripts": {
    "build": "node scripts/build.mjs"
  }
}
```

## Anti-Patterns & Deprecated Approaches

- **Using `'unsafe-inline'` or `'unsafe-eval'` in Production `script-src`:** Nullifies CSP XSS protection and allows injected inline scripts or string evaluations to execute freely.
- **String-Concatenating Shell Commands, SQL Queries, or File Paths:** Passing `req.query`/`req.body` into `exec()`, `shell: true`, raw `.query(\`...\`)`, or uncontained `path.join()` enables remote code execution, data exfiltration, and arbitrary file read.
- **Disabling TLS Verification (`rejectUnauthorized: false`):** Exposes server-to-CMS and BFF-to-commerce calls to man-in-the-middle interception; import internal dev root CAs via `NODE_EXTRA_CA_CERTS` instead.
- **Prefixing Secrets with `NEXT_PUBLIC_` or `VITE_`:** Compiles sensitive values directly into public browser JavaScript bundles where any user can inspect them.
- **Shipping Unpinned Wildcard Dependencies or Risky Install Scripts:** Floating `"*"`/`"latest"` ranges, `http://` tarballs, or `curl | sh` install hooks create silent supply-chain compromise vectors.

## Enterprise & Multi-Team Delivery Considerations

- **Automated Snyk-Style Security & QA Gates in CI:** Run `modern-dx-guidance security-scan --format sarif --fail-on-findings` (or `legacy-scan --suite security`) alongside static QA checks ({{ GUIDE_REF('site-quality-links-and-seo-qa') }}) and WCAG checks ({{ GUIDE_REF('wcag-accessibility-engineering') }}) in CI pull requests. SARIF 2.1.0 output includes CWE, OWASP Top 10, and security category (`sast`, `secrets`, `config`, `dependencies`) metadata for GitHub Code Scanning.
- **CSP Rollout via `Content-Security-Policy-Report-Only`:** In multi-brand migrations, deploy strict nonce CSP in report-only mode first across staging and 5% canary traffic to inventory legacy third-party tag dependencies before switching to enforcing mode.
- **Multi-Tenant `frame-ancestors` & Origin Allowlists:** Resolve permitted CMS visual-editor origins, SSRF webhook hosts, and CORS origins from verified tenant configuration rather than maintaining sprawling wildcard domains.

## Verification Checklist

- [ ] All HTML/DOM insertion sinks use safe DOM APIs, allowlisted sanitization (`DOMPurify`), `TrustedTypes`, or escaped `serializeJsonLd`.
- [ ] Zero `eval()`, `new Function()`, or string-based `setTimeout`/`setInterval` calls exist in application or shared UI code.
- [ ] Shell invocations use `execFile`/`spawn` with `shell: false`, SQL/NoSQL queries use parameterized bindings, filesystem paths enforce `startsWith(baseDir + path.sep)`, and outbound server `fetch()` validates against an explicit host allowlist.
- [ ] Object merges guard `__proto__`, `constructor`, and `prototype` via `Object.hasOwn` / `Object.create(null)`, and parsers use `JSON.parse()` or `JSON_SCHEMA` instead of unsafe deserializers.
- [ ] No private keys, API tokens, or `*_SECRET` variables are hardcoded or exposed via client-public environment prefixes, and session/auth cookies set `HttpOnly`, `Secure`, and `SameSite=Lax|Strict`.
- [ ] Redirect handlers reject `javascript:`, `data:`, and `//` URLs; external `target="_blank"` links include `rel="noopener noreferrer"`; static external scripts declare SRI `integrity` over `https://`.
- [ ] Production CSP enforces per-request nonces with `'strict-dynamic'`, CORS validates against an explicit origin allowlist, TLS verification remains enabled, and `package.json` pins safe dependency ranges without risky install scripts.
