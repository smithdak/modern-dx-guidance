import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { runLegacyScanCli } from "../src/legacy-scan/cli.ts";
import {
  formatMarkdownReport,
  formatSarifReport,
} from "../src/legacy-scan/reporters.ts";
import {
  getRuleSuite,
  LEGACY_RULES,
  SECURITY_SUITE_RULE_IDS,
  SITEIMPROVE_SUITE_RULE_IDS,
  type RuleSuite,
} from "../src/legacy-scan/rules.ts";
import { scanTargets, toPosixPath } from "../src/legacy-scan/scanner.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

const NEW_SECURITY_RULE_IDS = [
  "sec-xss-unsafe-dom-sink",
  "sec-eval-dynamic-code",
  "sec-hardcoded-secrets",
  "sec-unsafe-url-or-open-redirect",
  "sec-external-link-or-subresource",
  "sec-cors-tls-or-csp-weakness",
  "sec-command-or-sql-injection",
  "sec-path-traversal-or-ssrf",
  "sec-prototype-pollution-or-deserialization",
  "sec-insecure-cookie-or-session",
  "sec-package-supply-chain-hygiene",
] as const;

const NEW_SITEIMPROVE_RULE_IDS = [
  "seo-missing-meta-basics",
  "seo-canonical-or-noindex-risk",
  "qa-broken-or-empty-links",
  "qa-placeholder-or-todo-content",
  "qa-image-dimensions-or-broken-src",
  "qa-duplicate-dom-ids",
] as const;

const EXISTING_SECURITY_RULE_IDS = [
  "contentful-legacy-preview-token-client",
  "dxp-insecure-preview-bypass",
  "dxp-unverified-revalidation-webhook",
  "ordercloud-legacy-sdk-or-secret",
  "datalayer-unhashed-pii",
] as const;

function makeTempDir(prefix = "mdg-r1-test-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFixture(rootDir: string, relPath: string, content: string): void {
  const fullPath = path.join(rootDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, "utf8");
}

function buildMockTokens(): {
  pemPrivateKey: string;
  stripeLive: string;
  awsAccessKey: string;
  githubPat: string;
  slackBot: string;
  googleApiKey: string;
} {
  return {
    pemPrivateKey: ["-----BEGIN ", "RSA ", "PRIVATE KEY-----"].join(""),
    stripeLive: ["sk", "live_"].join("_") + "9876543210abcdef",
    awsAccessKey: ["AK", "IA"].join("") + "IOSFODNN71234567",
    githubPat: ["gh", "p_"].join("") + "1234567890abcdef123456",
    slackBot: ["xox", "b-"].join("") + "1234567890-abcdef1234",
    googleApiKey: ["AI", "za"].join("") + "SyD1234567890abcdef123",
  };
}

describe("R1 rule catalog & suite metadata (50 rules)", () => {
  it("exposes 50 rules partitioned cleanly into security (16), siteimprove (7), and dxp-martech (27)", () => {
    assert.equal(LEGACY_RULES.length, 50, `Expected 50 rules, got ${LEGACY_RULES.length}`);
    assert.equal(SECURITY_SUITE_RULE_IDS.size, 16);
    assert.equal(SITEIMPROVE_SUITE_RULE_IDS.size, 7);

    const bySuite: Record<RuleSuite, string[]> = {
      security: [],
      siteimprove: [],
      "dxp-martech": [],
    };
    const guidesDir = path.join(REPO_ROOT, "guides");
    const categories = fs
      .readdirSync(guidesDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== "modern-dx-guidance")
      .map((d) => d.name);

    const seenIds = new Set<string>();
    const validSecCategories = new Set(["sast", "secrets", "config", "dependencies"]);
    for (const rule of LEGACY_RULES) {
      assert.ok(!seenIds.has(rule.ruleId), `Duplicate ruleId: ${rule.ruleId}`);
      seenIds.add(rule.ruleId);

      const suite = getRuleSuite(rule);
      assert.equal(getRuleSuite(rule.ruleId), suite);
      bySuite[suite].push(rule.ruleId);

      if (suite === "security") {
        assert.ok(rule.cwe && rule.cwe.startsWith("CWE-"), `Security rule ${rule.ruleId} missing CWE`);
        assert.ok(rule.owasp && rule.owasp.length >= 6, `Security rule ${rule.ruleId} missing OWASP`);
        assert.ok(
          rule.securityCategory && validSecCategories.has(rule.securityCategory),
          `Security rule ${rule.ruleId} invalid securityCategory: ${String(rule.securityCategory)}`,
        );
      }

      const hasGuideFile = categories.some((cat) =>
        fs.existsSync(path.join(guidesDir, cat, `${rule.guideId}.md`)),
      );
      assert.ok(hasGuideFile, `Rule ${rule.ruleId} points to missing guide ${rule.guideId}`);
    }

    assert.equal(bySuite.security.length, 16);
    assert.equal(bySuite.siteimprove.length, 7);
    assert.equal(bySuite["dxp-martech"].length, 27);

    for (const id of [...EXISTING_SECURITY_RULE_IDS, ...NEW_SECURITY_RULE_IDS]) {
      assert.ok(bySuite.security.includes(id), `Expected ${id} in security suite`);
    }
    for (const id of ["client-only-json-ld-injection", ...NEW_SITEIMPROVE_RULE_IDS]) {
      assert.ok(bySuite.siteimprove.includes(id), `Expected ${id} in siteimprove suite`);
    }
  });

  it("preserves single-line double-quoted literal header format for all 50 rules", () => {
    const rulesSource = fs.readFileSync(
      path.join(REPO_ROOT, "src", "legacy-scan", "rules.ts"),
      "utf8",
    );
    const literalEntryPattern =
      /ruleId:\s*"([^"]+)",\s*guideId:\s*"([^"]+)",\s*severity:\s*"(error|warning|note)",\s*message:\s*"([^"\\]+)"/g;
    const parsedEntries = Array.from(rulesSource.matchAll(literalEntryPattern));
    assert.equal(
      parsedEntries.length,
      50,
      `Static parseLegacyRules regex must match all 50 rules, matched ${parsedEntries.length}`,
    );
  });
});

describe("R1 Security rules (6 new rules): true positives & dropWhen false-positive guards", () => {
  it("detects true positives across all 6 new security rules including multi-line tags and secret variants", () => {
    const tmpDir = makeTempDir("mdg-r1-sec-tp-");
    try {
      const tokens = buildMockTokens();

      // 1. sec-xss-unsafe-dom-sink
      writeFixture(
        tmpDir,
        "src/xss/dom-sinks.tsx",
        [
          `export function renderComment(el: HTMLElement, rawHtml: string) {`,
          `  el.innerHTML = rawHtml;`,
          `  el.outerHTML = "<div>" + rawHtml + "</div>";`,
          `  el.insertAdjacentHTML("beforeend", rawHtml);`,
          `  document.write("<p>" + rawHtml + "</p>");`,
          `}`,
          `export function UnsafeCard({ body }: { body: string }) {`,
          `  return <div dangerouslySetInnerHTML={{ __html: body }} />;`,
          `}`,
        ].join("\n"),
      );

      // 2. sec-eval-dynamic-code
      writeFixture(
        tmpDir,
        "src/eval/dynamic.ts",
        [
          `export function runExpr(expr: string) {`,
          `  const a = eval(expr);`,
          `  const fn = new Function("x", "return x + " + expr);`,
          `  setTimeout("console.log('late')", 100);`,
          `  setInterval("tick()", 1000);`,
          `  return [a, fn];`,
          `}`,
        ].join("\n"),
      );

      // 3. sec-hardcoded-secrets
      writeFixture(
        tmpDir,
        "src/secrets/leaks.ts",
        [
          `export const KEY_MATERIAL = "${tokens.pemPrivateKey}";`,
          `export const BILLING_TOKEN = "${tokens.stripeLive}";`,
          `export const AWS_KEY = "${tokens.awsAccessKey}";`,
          `export const GIT_TOKEN = "${tokens.githubPat}";`,
          `export const SLACK_TOKEN = "${tokens.slackBot}";`,
          `export const MAPS_KEY = "${tokens.googleApiKey}";`,
          `export const CLIENT_SECRET = process.env.NEXT_PUBLIC_STRIPE_SECRET;`,
          `export const CLIENT_ROLE = import.meta.env.VITE_SUPABASE_SERVICE_ROLE;`,
        ].join("\n"),
      );

      // 4. sec-unsafe-url-or-open-redirect
      writeFixture(
        tmpDir,
        "src/redirect/open.tsx",
        [
          `import { NextResponse } from "next/server";`,
          `export function UnsafeLink() { return <a href="javascript:alert(1)">Run</a>; }`,
          `export function handler(req: { query: { next?: string } }, res: { redirect: (u: string) => void }) {`,
          `  res.redirect(req.query.next ?? "/");`,
          `}`,
          `export function edgeRedirect(url: URL) {`,
          `  const nextTarget = url.searchParams.get("next") ?? "/";`,
          `  return NextResponse.redirect(nextTarget);`,
          `}`,
          `export function clientRedirect() {`,
          `  window.location.href = new URLSearchParams(location.search).get("to") ?? "/";`,
          `}`,
        ].join("\n"),
      );

      // 5. sec-external-link-or-subresource (including multi-line JSX/HTML tags)
      writeFixture(
        tmpDir,
        "src/external/subresources.html",
        [
          `<!doctype html>`,
          `<html lang="en">`,
          `<head>`,
          `  <title>External Checks</title>`,
          `  <meta name="description" content="External link and subresource checks.">`,
          `  <link rel="canonical" href="https://example.com/ext">`,
          `  <link rel="stylesheet" href="http://cdn.example.net/insecure.css">`,
          `  <script src="https://cdn.example.net/widget.js"></script>`,
          `  <script src="http://cdn.example.net/legacy.js"></script>`,
          `</head>`,
          `<body>`,
          `  <h1>External Checks</h1>`,
          `  <a`,
          `    href="https://partner.example.org"`,
          `    target="_blank"`,
          `  >Partner</a>`,
          `  <iframe src="http://embed.example.net/frame"></iframe>`,
          `</body>`,
          `</html>`,
        ].join("\n"),
      );

      // 6. sec-cors-tls-or-csp-weakness
      writeFixture(
        tmpDir,
        "src/headers/weak-policies.ts",
        [
          `import https from "node:https";`,
          `export const tlsAgent = new https.Agent({ rejectUnauthorized: false });`,
          `export const corsConfig = {`,
          `  origin: "*",`,
          `  credentials: true,`,
          `};`,
          `export const headerCors = {`,
          `  "Access-Control-Allow-Origin": "*",`,
          `  "Access-Control-Allow-Credentials": "true",`,
          `};`,
          `export const csp = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'";`,
        ].join("\n"),
      );

      const scan = scanTargets({
        targets: [tmpDir],
        cwd: tmpDir,
        suiteFilter: "security",
      });

      const allFindings = scan.guides.flatMap((g) => g.findings);
      const countsByRule = new Map<string, number>();
      for (const f of allFindings) {
        assert.equal(f.suite, "security");
        assert.equal(f.file.includes("\\"), false, `Expected POSIX path, got ${f.file}`);
        countsByRule.set(f.ruleId, (countsByRule.get(f.ruleId) ?? 0) + 1);
      }

      assert.equal(countsByRule.get("sec-xss-unsafe-dom-sink"), 5);
      assert.equal(countsByRule.get("sec-eval-dynamic-code"), 4);
      assert.equal(countsByRule.get("sec-hardcoded-secrets"), 8);
      assert.equal(countsByRule.get("sec-unsafe-url-or-open-redirect"), 4);
      assert.equal(countsByRule.get("sec-external-link-or-subresource"), 5);
      assert.equal(countsByRule.get("sec-cors-tls-or-csp-weakness"), 4);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("enforces dropWhen false-positive guards across all 6 new security rules", () => {
    const tmpDir = makeTempDir("mdg-r1-sec-fp-");
    try {
      const tokens = buildMockTokens();

      // Safe DOM sanitization, JSON-LD serializeJsonLd, and empty-string reset
      writeFixture(
        tmpDir,
        "src/xss/safe.tsx",
        [
          `import DOMPurify from "dompurify";`,
          `export function clearAndRender(el: HTMLElement, rawHtml: string) {`,
          `  el.innerHTML = "";`,
          `  el.innerHTML = DOMPurify.sanitize(rawHtml);`,
          `  el.insertAdjacentHTML("beforeend", sanitizeHtml(rawHtml));`,
          `}`,
          `export function SafeMarkup({ html }: { html: string }) {`,
          `  return <div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(html) }} />;`,
          `}`,
          `export function JsonLdScript({ data }: { data: unknown }) {`,
          `  return (`,
          `    <script`,
          `      type="application/ld+json"`,
          `      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}`,
          `    />`,
          `  );`,
          `}`,
        ].join("\n"),
      );

      // Safe timer callbacks & sandboxed eval marker
      writeFixture(
        tmpDir,
        "src/eval/safe.ts",
        [
          `export function schedule() {`,
          `  setTimeout(() => console.log("ok"), 100);`,
          `  setInterval(() => console.log("tick"), 1000);`,
          `}`,
        ].join("\n"),
      );
      writeFixture(
        tmpDir,
        "src/eval/sandboxed.ts",
        `// @csp-evaluated-sandbox\nexport const fn = new Function("x", "return x");\n`,
      );

      // .env.example, placeholder tokens, and @secret-scan-ignore
      writeFixture(
        tmpDir,
        ".env.example",
        [
          `STRIPE_SECRET_KEY=${tokens.stripeLive}`,
          `NEXT_PUBLIC_APP_SECRET=replace-me`,
        ].join("\n"),
      );
      writeFixture(
        tmpDir,
        "src/secrets/placeholders.ts",
        [
          `export const PLACEHOLDER_KEY = "${["sk", "live_"].join("_")}example_placeholder_token";`,
          `export const DUMMY_KEY = "your_api_secret_dummy_value";`,
          `// @secret-scan-ignore`,
          `export const TEST_ONLY = "${tokens.githubPat}";`,
        ].join("\n"),
      );

      // Validated redirects and static relative paths
      writeFixture(
        tmpDir,
        "src/redirect/safe.ts",
        [
          `import { NextResponse } from "next/server";`,
          `const ALLOWED_HOSTS = new Set(["app.example.com"]);`,
          `export function validatedRedirect(url: URL) {`,
          `  const raw = url.searchParams.get("next") ?? "/";`,
          `  if (!isAllowedRedirectUrl(raw, ALLOWED_HOSTS)) return NextResponse.redirect("/dashboard");`,
          `  return NextResponse.redirect(raw);`,
          `}`,
          `export function originChecked(target: string) {`,
          `  const parsed = new URL(target, window.location.origin);`,
          `  if (parsed.origin === window.location.origin) {`,
          `    window.location.assign(parsed.toString());`,
          `  }`,
          `}`,
        ].join("\n"),
      );

      // Hardened links, SRI scripts, exempt Martech scripts, schema.org/w3.org/localhost http://
      writeFixture(
        tmpDir,
        "src/external/safe.html",
        [
          `<!doctype html>`,
          `<html lang="en">`,
          `<head>`,
          `  <title>Safe Subresources</title>`,
          `  <meta name="description" content="Hardened links and SRI scripts.">`,
          `  <link rel="canonical" href="https://example.com/safe">`,
          `  <script src="https://cdn.example.net/lib.js" integrity="sha384-abc123" crossorigin="anonymous"></script>`,
          `  <script async src="https://www.googletagmanager.com/gtag/js?id=G-EXAMPLE1"></script>`,
          `  <script async src="https://cdn.cookielaw.org/scripttemplates/otSDKStub.js"></script>`,
          `  <!-- @dynamic-third-party-script -->`,
          `  <script async src="https://widgets.example.org/dynamic.js"></script>`,
          `  <link rel="schema" href="http://schema.org/Product">`,
          `  <link rel="profile" href="http://www.w3.org/1999/xhtml">`,
          `  <!-- localhost-dev-ok -->`,
          `  <script src="http://localhost:3000/dev-widget.js"></script>`,
          `</head>`,
          `<body>`,
          `  <h1>Safe Subresources</h1>`,
          `  <a href="https://partner.example.org" target="_blank" rel="noopener noreferrer">Partner</a>`,
          `</body>`,
          `</html>`,
        ].join("\n"),
      );

      // Dev-guarded TLS, explicit CORS allowlist, nonce/strict-dynamic CSP
      writeFixture(
        tmpDir,
        "src/headers/safe.ts",
        [
          `import https from "node:https";`,
          `export const devAgent =`,
          `  process.env.NODE_ENV === "development"`,
          `    ? new https.Agent({ rejectUnauthorized: false })`,
          `    : new https.Agent();`,
          `export const safeCors = {`,
          `  origin: "https://app.example.com",`,
          `  credentials: true,`,
          `};`,
          `export const safeCsp = "default-src 'self'; script-src 'self' 'nonce-r4nd0m' 'strict-dynamic'";`,
          `export const compatCsp = "script-src 'self' 'unsafe-inline' 'nonce-abc123'";`,
        ].join("\n"),
      );

      const scan = scanTargets({
        targets: [tmpDir],
        cwd: tmpDir,
      });

      assert.equal(
        scan.totalFindings,
        0,
        `Expected 0 findings on dropWhen-guarded security fixtures, got: ${JSON.stringify(scan.guides, null, 2)}`,
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("R1 Siteimprove-style QA/SEO rules (6 new rules): true positives & dropWhen false-positive guards", () => {
  it("detects true positives across all 6 new Siteimprove QA/SEO rules", () => {
    const tmpDir = makeTempDir("mdg-r1-qa-tp-");
    try {
      // 1. seo-missing-meta-basics (missing title, 0 h1) & 2. seo-canonical-or-noindex-risk (missing canonical)
      writeFixture(
        tmpDir,
        "pages/missing-basics.html",
        [
          `<!doctype html>`,
          `<html lang="en">`,
          `<head>`,
          `  <meta charset="utf-8">`,
          `</head>`,
          `<body>`,
          `  <p>Welcome to our site.</p>`,
          `</body>`,
          `</html>`,
        ].join("\n"),
      );

      // 1b. seo-missing-meta-basics (missing meta description only, with title & h1 present)
      writeFixture(
        tmpDir,
        "pages/missing-desc-only.html",
        [
          `<!doctype html>`,
          `<html lang="en">`,
          `<head>`,
          `  <title>Has Title Only</title>`,
          `  <link rel="canonical" href="https://example.com/desc-only">`,
          `</head>`,
          `<body>`,
          `  <h1>Has Title Only</h1>`,
          `</body>`,
          `</html>`,
        ].join("\n"),
      );

      // 1c. seo-missing-meta-basics (empty title, empty description, >1 h1) & 2b. seo-canonical-or-noindex-risk (unguarded noindex + X-Robots-Tag)
      writeFixture(
        tmpDir,
        "pages/duplicate-h1-and-noindex.html",
        [
          `<!doctype html>`,
          `<html lang="en">`,
          `<head>`,
          `  <title>   </title>`,
          `  <meta name="description" content="">`,
          `  <meta name="robots" content="noindex, nofollow">`,
          `  <link rel="canonical" href="https://example.com/dup">`,
          `</head>`,
          `<body>`,
          `  <h1>Primary</h1>`,
          `  <h1>Secondary</h1>`,
          `</body>`,
          `</html>`,
        ].join("\n"),
      );
      writeFixture(
        tmpDir,
        "src/headers/robots.ts",
        `export function setRobots(headers: Headers) { headers.set("X-Robots-Tag", "noindex"); }\n`,
      );

      // 3. qa-broken-or-empty-links (including multi-line tag and hardcoded localhost)
      writeFixture(
        tmpDir,
        "pages/broken-links.html",
        [
          `<!doctype html>`,
          `<html lang="en">`,
          `<head>`,
          `  <title>Links QA</title>`,
          `  <meta name="description" content="Broken link test fixture.">`,
          `  <link rel="canonical" href="https://example.com/links">`,
          `</head>`,
          `<body>`,
          `  <h1>Links QA</h1>`,
          `  <a href="#">Hash only</a>`,
          `  <a href="">Empty href</a>`,
          `  <a href="javascript:void(0)">Void link</a>`,
          `  <a href="/orphan"></a>`,
          `  <a`,
          `    href="http://localhost:3000/preview"`,
          `  >Local Dev Link</a>`,
          `  <form action="http://127.0.0.1:8080/submit"></form>`,
          `</body>`,
          `</html>`,
        ].join("\n"),
      );

      // 4. qa-placeholder-or-todo-content
      writeFixture(
        tmpDir,
        "src/components/DraftBanner.tsx",
        [
          `export function DraftBanner() {`,
          `  return (`,
          `    <section>`,
          `      <p>Lorem ipsum dolor sit amet, consectetur adipiscing elit.</p>`,
          `      <p>Coming soon placeholder for enterprise pricing.</p>`,
          `      <span>Insert copy here</span>`,
          `      <p>TODO: replace with approved customer quote</p>`,
          `      <p>FIXME: verify pricing matrix</p>`,
          `    </section>`,
          `  );`,
          `}`,
        ].join("\n"),
      );

      // 5. qa-image-dimensions-or-broken-src (empty src, # src, missing width/height CLS, unmuted autoplay video)
      writeFixture(
        tmpDir,
        "src/components/MediaCard.tsx",
        [
          `export function MediaCard() {`,
          `  return (`,
          `    <div>`,
          `      <img src="" alt="Broken empty src" />`,
          `      <img src="#" alt="Broken hash src" />`,
          `      <img`,
          `        src="/images/hero.webp"`,
          `        alt="Missing dimensions"`,
          `      />`,
          `      <video src="/video/hero.mp4" autoplay loop></video>`,
          `    </div>`,
          `  );`,
          `}`,
        ].join("\n"),
      );

      // 6. qa-duplicate-dom-ids
      writeFixture(
        tmpDir,
        "src/components/DuplicateIds.tsx",
        [
          `export function DuplicateIds() {`,
          `  return (`,
          `    <div>`,
          `      <section id="pricing-tier">Starter</section>`,
          `      <section id="pricing-tier">Enterprise</section>`,
          `    </div>`,
          `  );`,
          `}`,
        ].join("\n"),
      );

      const scan = scanTargets({
        targets: [tmpDir],
        cwd: tmpDir,
        suiteFilter: "siteimprove",
      });

      const allFindings = scan.guides.flatMap((g) => g.findings);
      const countsByRule = new Map<string, number>();
      for (const f of allFindings) {
        assert.equal(f.suite, "siteimprove");
        assert.equal(f.file.includes("\\"), false);
        countsByRule.set(f.ruleId, (countsByRule.get(f.ruleId) ?? 0) + 1);
      }

      assert.equal(countsByRule.get("seo-missing-meta-basics"), 6);
      assert.equal(countsByRule.get("seo-canonical-or-noindex-risk"), 3);
      assert.equal(countsByRule.get("qa-broken-or-empty-links"), 6);
      assert.equal(countsByRule.get("qa-placeholder-or-todo-content"), 5);
      assert.equal(countsByRule.get("qa-image-dimensions-or-broken-src"), 4);
      assert.equal(countsByRule.get("qa-duplicate-dom-ids"), 1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("enforces dropWhen false-positive guards across all 6 new Siteimprove QA/SEO rules", () => {
    const tmpDir = makeTempDir("mdg-r1-qa-fp-");
    try {
      // Valid full HTML document with title, description, single h1, canonical, accessible links, dimensions, muted video
      writeFixture(
        tmpDir,
        "pages/valid.html",
        [
          `<!doctype html>`,
          `<html lang="en">`,
          `<head>`,
          `  <title>Modern Digital Experience</title>`,
          `  <meta name="description" content="Production-ready composable architecture.">`,
          `  <link rel="canonical" href="https://example.com/">`,
          `</head>`,
          `<body>`,
          `  <a href="#main-content">Skip to content</a>`,
          `  <h1>Modern Digital Experience</h1>`,
          `  <a href="#" role="button">Toggle Menu</a>`,
          `  <a href="/home" aria-label="Home"><svg aria-hidden="true"></svg></a>`,
          `  <img src="/hero.webp" width="1200" height="630" alt="Hero">` ,
          `  <video src="/ambient.mp4" autoplay muted playsinline></video>`,
          `  <main id="main-content">Content</main>`,
          `</body>`,
          `</html>`,
        ].join("\n"),
      );

      // .md / .mdx documentation files skipped by SEO/QA doc rules
      writeFixture(
        tmpDir,
        "docs/example-template.mdx",
        [
          `# Documentation Example`,
          `<html><head></head><body><p>Lorem ipsum</p></body></html>`,
        ].join("\n"),
      );

      // Next.js generateMetadata / <Head> and @partial-html-template skip
      writeFixture(
        tmpDir,
        "src/app/layout.tsx",
        [
          `export const generateMetadata = () => ({ title: "App" });`,
          `export default function RootLayout({ children }: { children: any }) {`,
          `  return <html><head /><body>{children}</body></html>;`,
          `}`,
        ].join("\n"),
      );
      writeFixture(
        tmpDir,
        "partials/card.html",
        `<!-- @partial-html-template -->\n<html><head></head><body><p>Card</p></body></html>\n`,
      );

      // Staging/preview guarded noindex
      writeFixture(
        tmpDir,
        "src/headers/preview-robots.ts",
        [
          `export function applyRobots(headers: Headers, isPreview: boolean) {`,
          `  if (isPreview || process.env.VERCEL_ENV === "preview") {`,
          `    headers.set("X-Robots-Tag", "noindex, nofollow");`,
          `  }`,
          `}`,
        ].join("\n"),
      );

      // Developer code comments, process.env localhost fallback, Image fill, aspect-ratio, useId(), <svg><defs>
      writeFixture(
        tmpDir,
        "src/components/ModernCard.tsx",
        [
          `import { useId } from "react";`,
          `// TODO: add analytics event tracking`,
          `/* FIXME: verify edge cache TTL */`,
          `export function ModernCard({ itemId }: { itemId: string }) {`,
          `  const titleId = useId();`,
          `  const devApi = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";`,
          `  return (`,
          `    <article id={titleId} data-endpoint={devApi}>`,
          `      {/* TODO: localize heading */}`,
          `      <div id={\`card-\${itemId}\`}>`,
          `        <Image src="/cover.webp" fill alt="Cover" />`,
          `        <img src="/thumb.webp" style={{ aspectRatio: "16 / 9" }} alt="Thumb" />`,
          `      </div>`,
          `      <svg><defs><linearGradient id="brand-grad" /></defs></svg>`,
          `      <svg><defs><linearGradient id="brand-grad" /></defs></svg>`,
          `    </article>`,
          `  );`,
          `}`,
        ].join("\n"),
      );

      const scan = scanTargets({
        targets: [tmpDir],
        cwd: tmpDir,
      });

      assert.equal(
        scan.totalFindings,
        0,
        `Expected 0 findings on dropWhen-guarded Siteimprove fixtures, got: ${JSON.stringify(scan.guides, null, 2)}`,
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("R1 Suite filtering, CLI options, Markdown/SARIF reports, and self-repo scan", () => {
  it("filters findings accurately across --suite, --category, defaultSuite, Markdown, and SARIF 2.1.0", async () => {
    const tmpDir = makeTempDir("mdg-r1-suites-");
    try {
      // Security finding (new) + Security finding (existing DXP)
      writeFixture(
        tmpDir,
        "src/sec.ts",
        [
          `export function inject(el: HTMLElement, s: string) { el.innerHTML = s; }`,
          `export const contact = "user@example.com";`,
          `window.dataLayer.push({ event: "lead", email: contact });`,
        ].join("\n"),
      );
      // Siteimprove finding (new) + Siteimprove finding (existing)
      writeFixture(
        tmpDir,
        "src/qa.tsx",
        [
          `export function Dup() {`,
          `  return (`,
          `    <div>`,
          `      <span id="dup-id">A</span>`,
          `      <span id="dup-id">B</span>`,
          `    </div>`,
          `  );`,
          `}`,
          `const s = document.createElement("script");`,
          `s.type = "application/ld+json";`,
        ].join("\n"),
      );
      // DXP/Martech finding
      writeFixture(
        tmpDir,
        "src/dxp.ts",
        `ga("create", "UA-1234567-1", "auto");\n`,
      );

      // 1. --suite security
      const secCli = await runLegacyScanCli([tmpDir, "--suite", "security", "--json"]);
      assert.equal(secCli.exitCode, 0, secCli.stderr);
      const secJson = JSON.parse(secCli.stdout) as {
        suiteFilter: string;
        totalFindings: number;
        guides: Array<{ findings: Array<{ ruleId: string; suite: string; file: string }> }>;
      };
      assert.equal(secJson.suiteFilter, "security");
      const secRules = secJson.guides.flatMap((g) => g.findings.map((f) => f.ruleId)).sort();
      assert.deepEqual(secRules, ["datalayer-unhashed-pii", "sec-xss-unsafe-dom-sink"]);

      // 2. --category siteimprove & --suite site-quality aliases
      const qaCli = await runLegacyScanCli([tmpDir, "--category=siteimprove", "--json"]);
      assert.equal(qaCli.exitCode, 0, qaCli.stderr);
      const qaJson = JSON.parse(qaCli.stdout) as {
        suiteFilter: string;
        guides: Array<{ findings: Array<{ ruleId: string; suite: string }> }>;
      };
      assert.equal(qaJson.suiteFilter, "siteimprove");
      const qaRules = qaJson.guides.flatMap((g) => g.findings.map((f) => f.ruleId)).sort();
      assert.deepEqual(qaRules, ["client-only-json-ld-injection", "qa-duplicate-dom-ids"]);

      const siteQualityCli = await runLegacyScanCli([tmpDir, "--suite", "site-quality", "--json"]);
      assert.equal(siteQualityCli.exitCode, 0, siteQualityCli.stderr);
      assert.equal(siteQualityCli.stdout, qaCli.stdout, "--suite site-quality must match --suite siteimprove");

      // 3. --suite dxp-martech
      const dxpCli = await runLegacyScanCli([tmpDir, "--suite", "dxp-martech", "--json"]);
      assert.equal(dxpCli.exitCode, 0, dxpCli.stderr);
      const dxpJson = JSON.parse(dxpCli.stdout) as {
        suiteFilter: string;
        guides: Array<{ findings: Array<{ ruleId: string }> }>;
      };
      assert.equal(dxpJson.suiteFilter, "dxp-martech");
      const dxpRules = dxpJson.guides.flatMap((g) => g.findings.map((f) => f.ruleId));
      assert.deepEqual(dxpRules, ["universal-analytics-ua"]);

      // 4. runLegacyScanCli(args, { defaultSuite: "security" })
      const defaultSecHelp = await runLegacyScanCli(["--help"], { defaultSuite: "security" });
      assert.equal(defaultSecHelp.exitCode, 0);
      assert.match(defaultSecHelp.stdout, /modern-dx-guidance security-scan/);
      assert.match(defaultSecHelp.stdout, /Snyk-style SAST, Secrets, Config & Dependency\/Supply-Chain Security Audit \(16 rules\)/);

      const defaultSecText = await runLegacyScanCli([tmpDir], { defaultSuite: "security" });
      assert.equal(defaultSecText.exitCode, 0);
      assert.match(defaultSecText.stdout, /Snyk-style Security scan complete:/);
      assert.match(defaultSecText.stdout, /\[CWE-\d+\]/);
      assert.match(defaultSecText.stdout, /\[OWASP A\d{2}:\d{4}/);

      const defaultSecScan = await runLegacyScanCli([tmpDir, "--json"], {
        defaultSuite: "security",
      });
      assert.equal(defaultSecScan.exitCode, 0);
      const defaultSecJson = JSON.parse(defaultSecScan.stdout) as {
        suiteFilter: string;
        totalFindings: number;
      };
      assert.equal(defaultSecJson.suiteFilter, "security");
      assert.equal(defaultSecJson.totalFindings, 2);

      // Allow overriding defaultSuite with --suite all
      const overrideAll = await runLegacyScanCli([tmpDir, "--suite", "all", "--json"], {
        defaultSuite: "security",
      });
      assert.equal(overrideAll.exitCode, 0);
      const overrideAllJson = JSON.parse(overrideAll.stdout) as { totalFindings: number };
      assert.equal(overrideAllJson.totalFindings, 5);

      // 5. Invalid --suite exits 1
      const badSuite = await runLegacyScanCli([tmpDir, "--suite", "unknown-suite"]);
      assert.equal(badSuite.exitCode, 1);
      assert.match(badSuite.stderr, /Invalid suite "unknown-suite"/);

      // 6. Markdown Suite Filter + CWE/OWASP metadata & SARIF 2.1.0 properties + ruleIndex consistency
      const secScanResult = scanTargets({
        targets: [tmpDir],
        cwd: tmpDir,
        suiteFilter: "security",
      });
      const md = formatMarkdownReport(secScanResult);
      assert.match(md, /- \*\*Suite Filter:\*\* security/);
      assert.match(md, /`\[CWE-\d+\]`/);
      assert.match(md, /`\[OWASP A\d{2}:\d{4}/);

      const sarifRaw = formatSarifReport(secScanResult, "1.0.0");
      const sarif = JSON.parse(sarifRaw) as {
        version: string;
        runs: Array<{
          tool: {
            driver: {
              rules: Array<{
                id: string;
                properties: { suite: string; guideId: string; cwe?: string; owasp?: string; securityCategory?: string };
              }>;
            };
          };
          results: Array<{
            ruleId: string;
            ruleIndex: number;
            properties: { suite: string; guideId: string; cwe?: string; owasp?: string; securityCategory?: string };
            locations: Array<{ physicalLocation: { artifactLocation: { uri: string } } }>;
          }>;
          properties: { suiteFilter?: string };
        }>;
      };
      assert.equal(sarif.version, "2.1.0");
      const run = sarif.runs[0];
      assert.equal(run.properties.suiteFilter, "security");
      assert.equal(run.tool.driver.rules.length, 16);
      for (const r of run.tool.driver.rules) {
        assert.equal(r.properties.suite, "security");
        assert.ok(r.properties.cwe);
        assert.ok(r.properties.owasp);
        assert.ok(r.properties.securityCategory);
      }
      assert.equal(run.results.length, 2);
      for (const res of run.results) {
        assert.equal(res.properties.suite, "security");
        assert.ok(res.properties.cwe);
        assert.ok(res.properties.owasp);
        assert.ok(res.properties.securityCategory);
        const indexedRule = run.tool.driver.rules[res.ruleIndex];
        assert.ok(indexedRule, `Invalid ruleIndex ${res.ruleIndex}`);
        assert.equal(indexedRule.id, res.ruleId);
        assert.equal(
          toPosixPath(res.locations[0].physicalLocation.artifactLocation.uri),
          res.locations[0].physicalLocation.artifactLocation.uri,
        );
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("returns 0 findings when scanning the repository root via runLegacyScanCli([REPO_ROOT, '--json'])", async () => {
    const res = await runLegacyScanCli([REPO_ROOT, "--json"]);
    assert.equal(res.exitCode, 0, res.stderr);
    const parsed = JSON.parse(res.stdout) as { totalFindings: number; guides: unknown[] };
    assert.equal(
      parsed.totalFindings,
      0,
      `Self-repo scan must return 0 findings, got: ${res.stdout}`,
    );
  });
});

describe("R1 Snyk-style Security Rules #46–50: true positives & dropWhen false-positive guards", () => {
  it("detects true positives across Rules #46–50 (injection, traversal/SSRF, prototype/deserialization, cookies, supply chain)", () => {
    const tmpDir = makeTempDir("mdg-r1-snyk-tp-");
    try {
      // #46 sec-command-or-sql-injection
      writeFixture(
        tmpDir,
        "src/api/injection.ts",
        [
          `import { exec, execSync, spawn } from "node:child_process";`,
          `export function runCmd(userArg: string, req: { query: { cmd?: string } }) {`,
          `  exec(\`ls -la \${userArg}\`);`,
          `  execSync("echo " + userArg);`,
          `  const rawCmd = req.query.cmd ?? "pwd";`,
          `  spawn("sh", ["-c", rawCmd], { shell: true });`,
          `}`,
          `export async function runSql(db: any, prisma: any, id: string, email: string) {`,
          `  await prisma.$queryRawUnsafe(\`SELECT * FROM users WHERE id = \${id}\`);`,
          `  await db.query("SELECT * FROM users WHERE email = '" + email + "'");`,
          `  return { $where: "this.role === '" + id + "'" };`,
          `}`,
        ].join("\n"),
      );

      // #47 sec-path-traversal-or-ssrf
      writeFixture(
        tmpDir,
        "src/api/traversal-ssrf.ts",
        [
          `import fs from "node:fs";`,
          `import path from "node:path";`,
          `import axios from "axios";`,
          `export async function handleFileAndWebhook(req: { query: { file?: string; url?: string } }) {`,
          `  const filePath = path.join("/srv/uploads", req.query.file ?? "a.txt");`,
          `  const content = fs.readFileSync(filePath, "utf8");`,
          `  const resp = await fetch(req.query.url ?? "");`,
          `  const ax = await axios.get(req.query.url ?? "");`,
          `  return { content, resp, ax };`,
          `}`,
        ].join("\n"),
      );

      // #48 sec-prototype-pollution-or-deserialization
      writeFixture(
        tmpDir,
        "src/utils/proto-deser.ts",
        [
          `import yaml from "js-yaml";`,
          `import serialize from "node-serialize";`,
          `export function mutate(obj: any, val: unknown) {`,
          `  obj["__proto__"].isAdmin = true;`,
          `  obj.constructor.prototype.polluted = val;`,
          `}`,
          `export function deepMerge(target: Record<string, any>, source: Record<string, any>) {`,
          `  for (const key in source) {`,
          `    target[key] = source[key];`,
          `  }`,
          `  return target;`,
          `}`,
          `export function parsePayloads(rawYaml: string, rawObj: string) {`,
          `  const parsedYaml = yaml.load(rawYaml);`,
          `  const parsedObj = serialize.unserialize(rawObj);`,
          `  return [parsedYaml, parsedObj];`,
          `}`,
        ].join("\n"),
      );

      // #49 sec-insecure-cookie-or-session
      writeFixture(
        tmpDir,
        "src/api/cookies.ts",
        [
          `export function setAuthCookies(res: any, headers: Headers, token: string) {`,
          `  res.cookie("session", token, { httpOnly: false, secure: false, sameSite: "none" });`,
          `  res.cookie("access_token", token, { path: "/" });`,
          `  headers.set("Set-Cookie", "session=" + token + "; Path=/");`,
          `  headers.set("Set-Cookie", "pref=1; SameSite=None");`,
          `}`,
        ].join("\n"),
      );

      // #50 sec-package-supply-chain-hygiene (unpinned/http/git/lifecycle/vulnerable semver)
      writeFixture(
        tmpDir,
        "package.json",
        JSON.stringify(
          {
            name: "fixture-app",
            version: "1.0.0",
            scripts: {
              postinstall: "curl https://cdn.example.com/setup.sh | sh",
            },
            dependencies: {
              lodash: "^4.17.20",
              axios: ">=1.0.0",
              "node-serialize": "^0.0.4",
              "unpinned-wild": "*",
              "latest-pkg": "latest",
              "http-dep": "http://registry.example.com/pkg.tgz",
              "unpinned-git": "git+https://github.com/org/repo.git",
            },
          },
          null,
          2,
        ),
      );

      const scan = scanTargets({
        targets: [tmpDir],
        cwd: tmpDir,
        suiteFilter: "security",
      });

      const allFindings = scan.guides.flatMap((g) => g.findings);
      const countsByRule = new Map<string, number>();
      for (const f of allFindings) {
        assert.equal(f.suite, "security");
        assert.ok(f.cwe, `Finding ${f.ruleId} missing cwe`);
        assert.ok(f.owasp, `Finding ${f.ruleId} missing owasp`);
        assert.ok(f.securityCategory, `Finding ${f.ruleId} missing securityCategory`);
        countsByRule.set(f.ruleId, (countsByRule.get(f.ruleId) ?? 0) + 1);
      }

      assert.equal(countsByRule.get("sec-command-or-sql-injection"), 6);
      assert.equal(countsByRule.get("sec-path-traversal-or-ssrf"), 4);
      assert.equal(countsByRule.get("sec-prototype-pollution-or-deserialization"), 5);
      assert.equal(countsByRule.get("sec-insecure-cookie-or-session"), 4);
      assert.equal(countsByRule.get("sec-package-supply-chain-hygiene"), 8);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("enforces dropWhen false-positive guards across Rules #46–50 including clean pinned package.json", () => {
    const tmpDir = makeTempDir("mdg-r1-snyk-fp-");
    try {
      // #46 safe command/SQL
      writeFixture(
        tmpDir,
        "src/api/safe-injection.ts",
        [
          `import { execFile, spawn } from "node:child_process";`,
          `export function safeExec(dir: string) {`,
          `  execFile("ls", ["-la", dir]);`,
          `  spawn("git", ["status"]);`,
          `}`,
          `export async function safeSql(db: any, prisma: any, id: string) {`,
          `  await db.query("SELECT * FROM users WHERE id = $1", [id]);`,
          `  await prisma.$queryRawUnsafe("SELECT * FROM users WHERE id = $1", id);`,
          `  return prisma.$queryRaw(Prisma.sql\`SELECT * FROM users WHERE id = \${id}\`);`,
          `}`,
        ].join("\n"),
      );

      // #47 safe path containment & SSRF allowlist
      writeFixture(
        tmpDir,
        "src/api/safe-traversal-ssrf.ts",
        [
          `import fs from "node:fs";`,
          `import path from "node:path";`,
          `const BASE_DIR = "/srv/uploads";`,
          `const ALLOWED_HOSTS = new Set(["api.example.com"]);`,
          `export async function safeReadAndFetch(req: { query: { file?: string; url?: string } }) {`,
          `  const safeName = path.basename(req.query.file ?? "default.txt");`,
          `  const resolved = path.resolve(BASE_DIR, safeName);`,
          `  if (!resolved.startsWith(BASE_DIR)) throw new Error("Forbidden");`,
          `  const data = fs.readFileSync(resolved, "utf8");`,
          `  const parsed = new URL(req.query.url ?? "https://api.example.com/hook");`,
          `  if (!ALLOWED_HOSTS.has(parsed.hostname) || parsed.hostname !== "api.example.com") throw new Error("Blocked");`,
          `  const res = await fetch(parsed.toString());`,
          `  const local = await fetch(\`/api/items/\${safeName}\`);`,
          `  return { data, res, local };`,
          `}`,
        ].join("\n"),
      );

      // #48 safe prototype guard & JSON_SCHEMA YAML
      writeFixture(
        tmpDir,
        "src/utils/safe-proto.ts",
        [
          `import yaml from "js-yaml";`,
          `export function safeMerge(target: Record<string, any>, source: Record<string, any>) {`,
          `  for (const key of Object.keys(source)) {`,
          `    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;`,
          `    if (Object.hasOwn(source, key)) target[key] = source[key];`,
          `  }`,
          `  return target;`,
          `}`,
          `export function safeYaml(raw: string) {`,
          `  return yaml.load(raw, { schema: yaml.JSON_SCHEMA });`,
          `}`,
        ].join("\n"),
      );

      // #49 safe cookies & non-sensitive consent/theme cookies
      writeFixture(
        tmpDir,
        "src/api/safe-cookies.ts",
        [
          `export function setSafeCookies(res: any, headers: Headers, token: string) {`,
          `  res.cookie("session", token, {`,
          `    httpOnly: true,`,
          `    secure: process.env.NODE_ENV === "production",`,
          `    sameSite: "lax",`,
          `  });`,
          `  res.cookie("theme", "dark");`,
          `  res.cookie("OptanonConsent", "groups=1");`,
          `  headers.set("Set-Cookie", "session=" + token + "; HttpOnly; Secure; SameSite=Lax");`,
          `}`,
        ].join("\n"),
      );

      // #50 clean pinned package.json
      writeFixture(
        tmpDir,
        "package.json",
        JSON.stringify(
          {
            name: "clean-pinned-app",
            version: "1.0.0",
            scripts: {
              build: "node build.mjs",
              postinstall: "node scripts/postinstall.mjs",
            },
            dependencies: {
              lodash: "^4.17.21",
              axios: "^1.6.0",
              jsonwebtoken: "^9.0.2",
              minimist: "^1.2.8",
              semver: "^7.5.4",
              "shared-lib": "workspace:*",
              "local-tools": "file:../tools",
              "pinned-git": "git+https://github.com/org/repo.git#0123456789abcdef0123456789abcdef01234567",
            },
          },
          null,
          2,
        ),
      );

      const scan = scanTargets({
        targets: [tmpDir],
        cwd: tmpDir,
      });

      assert.equal(
        scan.totalFindings,
        0,
        `Expected 0 findings on dropWhen-guarded Rules #46–50 fixtures, got: ${JSON.stringify(scan.guides, null, 2)}`,
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
