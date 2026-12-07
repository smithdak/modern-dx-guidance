import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { runLegacyScanCli } from "../src/legacy-scan/cli.ts";
import {
  computeModernizationScore,
  formatMarkdownReport,
  formatSarifReport,
} from "../src/legacy-scan/reporters.ts";
import { LEGACY_RULES } from "../src/legacy-scan/rules.ts";
import { scanTargets } from "../src/legacy-scan/scanner.ts";
import { tokenize } from "../src/rag/bm25.ts";
import { searchUseCases } from "../src/rag/search.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const BUILT_CLI = path.join(REPO_ROOT, "skills", "modern-dx-guidance", "modern-dx.mjs");

interface DomainSearchCase {
  domain: string;
  query: string;
  expectedOneOf: string[];
}

const DOMAIN_SEARCH_CASES: readonly DomainSearchCase[] = [
  {
    domain: "agency-presales",
    query: "rfp technical discovery platform audit sow estimation solution architecture review board",
    expectedOneOf: [
      "agency-presales",
      "rfp-response-and-technical-proposals",
      "technical-discovery-and-platform-audits",
      "sow-estimation-and-architecture-reviews",
    ],
  },
  {
    domain: "agency-delivery",
    query: "multi-brand multi-locale tenant hostname governance composable boundaries",
    expectedOneOf: ["multi-brand-multi-locale-governance", "agency-delivery", "composable-architecture-boundaries"],
  },
  {
    domain: "agency-delivery (lifecycle ops)",
    query: "delivery operations raid log qa release management cutover client onboarding managed services",
    expectedOneOf: [
      "delivery-operations-and-engagement-governance",
      "qa-release-management-and-cutover",
      "client-onboarding-enablement-and-managed-services",
    ],
  },
  {
    domain: "agency-practice",
    query: "agency practice staffing utilization capacity planning reusable accelerators ip partner cosell",
    expectedOneOf: [
      "agency-practice",
      "staffing-utilization-and-capacity-planning",
      "reusable-accelerators-and-ip-governance",
      "knowledge-management-and-partner-cosell",
    ],
  },
  {
    domain: "dxp",
    query: "sitecore xm cloud content sdk nextjs experience edge",
    expectedOneOf: ["sitecore-xm-cloud-content-sdk"],
  },
  {
    domain: "commerce",
    query: "shopify hydrogen storefront api functions cart checkout",
    expectedOneOf: ["shopify-hydrogen-storefront-functions", "commerce"],
  },
  {
    domain: "analytics",
    query: "ga4 datalayer measurement protocol v2 server side gtm",
    expectedOneOf: ["ga4-datalayer-measurement-protocol", "server-side-gtm-architecture"],
  },
  {
    domain: "cdp",
    query: "adobe experience platform alloy.js xdm datastreams identityMap",
    expectedOneOf: ["adobe-aep-alloy-xdm"],
  },
  {
    domain: "personalization",
    query: "zero-flicker edge middleware bucketing vercel flags sdk precompute",
    expectedOneOf: ["edge-zero-flicker-experimentation"],
  },
  {
    domain: "privacy",
    query: "google consent mode v2 ad_user_data ad_personalization wait_for_update",
    expectedOneOf: ["google-consent-mode-v2"],
  },
  {
    domain: "crm-integrations",
    query: "hubspot forms submissions v3 signature webhook verification",
    expectedOneOf: ["hubspot-crm-forms-webhooks"],
  },
  {
    domain: "technical-seo",
    query: "google merchant api v1 productInput attribution click id",
    expectedOneOf: ["first-party-attribution-google-merchant-api"],
  },
];

function makeTempDir(prefix = "mdg-scan-test-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe("Hybrid BM25 + TF-IDF + RRF search across all 11 domains", () => {
  it("tokenizes queries cleanly and retrieves relevant guides across all 11 domains", async () => {
    const tokens = tokenize("Sitecore XM-Cloud & Consent Mode v2!");
    assert.ok(tokens.includes("sitecore"));
    assert.ok(tokens.includes("consent"));

    const emptyResults = await searchUseCases("   ");
    assert.deepEqual(emptyResults, []);

    for (const tc of DOMAIN_SEARCH_CASES) {
      const results = await searchUseCases(tc.query, 5);
      assert.ok(results.length >= 1 && results.length <= 5, `${tc.domain}: expected 1..5 results`);
      const topIds = results.map((r) => r.id);
      assert.ok(
        tc.expectedOneOf.some((expected) => topIds.includes(expected)),
        `${tc.domain}: expected one of [${tc.expectedOneOf.join(", ")}] in top 5 [${topIds.join(", ")}]`,
      );
      for (let i = 1; i < results.length; i++) {
        assert.ok(
          results[i - 1].similarity >= results[i].similarity,
          `${tc.domain}: results must be sorted by similarity descending`,
        );
      }
    }
  });
});

describe("Deterministic legacy-scan across all 10 rules, dropWhen guards, path normalization, and default ignores", () => {
  it("detects all 10 deprecated DXP/Commerce/Martech patterns and normalizes finding.file to POSIX /", async () => {
    const tmpDir = makeTempDir("mdg-scan-10rules-");
    try {
      const writeFixture = (relPath: string, content: string): void => {
        const full = path.join(tmpDir, relPath);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, "utf8");
      };

      // 1. sitecore-legacy-jss
      writeFixture(
        "nested/dxp/layout.tsx",
        `import { SitecoreContext } from "@sitecore-jss/sitecore-jss-nextjs";\nexport const Legacy = ExperienceEditor;\n`,
      );
      // 2. google-content-api-shopping
      writeFixture(
        "nested/feeds/merchant.ts",
        `const endpoint = "https://shoppingcontent.googleapis.com/content/v2.1/12345/products";\n`,
      );
      // 3. adobe-legacy-analytics
      writeFixture(
        "nested/cdp/adobe.js",
        `var s = new AppMeasurement("rsid");\ns.visitor = Visitor.getInstance("ORG@AdobeOrg");\n`,
      );
      // 4. universal-analytics-ua
      writeFixture(
        "nested/analytics/ua.js",
        `ga('create', 'UA-12345678-1', 'auto');\nga('send', 'pageview');\n`,
      );
      // 5. gtag-missing-consent-v2 (multi-line missing ad_user_data & ad_personalization)
      writeFixture(
        "nested/privacy/incomplete-consent.ts",
        [
          `gtag('consent', 'default', {`,
          `  ad_storage: 'denied',`,
          `  analytics_storage: 'denied',`,
          `  wait_for_update: 500`,
          `});`,
          `gtag('config', 'G-EXAMPLE123');`,
        ].join("\n"),
      );
      // 6. shopify-deprecated-checkout-api
      writeFixture(
        "nested/commerce/checkout.graphql.ts",
        `export const MUTATION = \`mutation checkoutCreate($input: CheckoutCreateInput!) { checkoutCreate(input: $input) { checkout { id } } }\`;\n`,
      );
      // 7. hubspot-legacy-hapikey
      writeFixture(
        "nested/crm/hubspot.ts",
        `fetch("https://api.hubapi.com/contacts/v1/lists/all/contacts/all?hapikey=demo-key");\n`,
      );
      // 8. segment-legacy-v1-snippet
      writeFixture(
        "nested/cdp/segment.html",
        `<script>analytics.SNIPPET_VERSION="4.15.3";</script>\n`,
      );
      // 9. sitecore-engage-with-xmcloud-cloudsdk
      writeFixture(
        "nested/dxp/engage-xmcloud.ts",
        `import { PageController } from "@sitecore-content-sdk/nextjs";\nimport { init } from "@sitecore/engage";\nexport { PageController, init };\n`,
      );
      // 10. sync-ab-antiflicker-snippet
      writeFixture(
        "nested/personalization/antiflicker.html",
        `<style>.async-hide { opacity: 0 !important }</style>\n`,
      );

      const result = await runLegacyScanCli([tmpDir, "--json"]);
      assert.equal(result.exitCode, 0, result.stderr);
      const parsed = JSON.parse(result.stdout) as {
        totalFindings: number;
        guides: Array<{
          guideId: string;
          count: number;
          findings: Array<{
            file: string;
            line: number;
            ruleId: string;
            snippet: string;
            message: string;
            keepWhen: string;
            dropWhen: string;
          }>;
        }>;
      };

      const expectedRuleToGuide: ReadonlyArray<[string, string]> = [
        ["sitecore-legacy-jss", "sitecore-xm-cloud-content-sdk"],
        ["google-content-api-shopping", "first-party-attribution-google-merchant-api"],
        ["adobe-legacy-analytics", "adobe-aep-alloy-xdm"],
        ["universal-analytics-ua", "ga4-datalayer-measurement-protocol"],
        ["gtag-missing-consent-v2", "google-consent-mode-v2"],
        ["shopify-deprecated-checkout-api", "shopify-hydrogen-storefront-functions"],
        ["hubspot-legacy-hapikey", "hubspot-crm-forms-webhooks"],
        ["segment-legacy-v1-snippet", "segment-protocols-unify-edge"],
        ["sitecore-engage-with-xmcloud-cloudsdk", "sitecore-cdp-cloud-sdk"],
        ["sync-ab-antiflicker-snippet", "edge-zero-flicker-experimentation"],
      ];

      const allFindings = parsed.guides.flatMap((g) =>
        g.findings.map((f) => ({ ...f, guideId: g.guideId })),
      );
      assert.ok(parsed.totalFindings >= 10);

      for (const [ruleId, guideId] of expectedRuleToGuide) {
        const match = allFindings.find((f) => f.ruleId === ruleId && f.guideId === guideId);
        assert.ok(match, `Missing expected finding for rule ${ruleId} -> ${guideId}`);
        assert.ok(match.line >= 1);
        assert.ok(match.keepWhen.length > 5);
        assert.ok(match.dropWhen.length > 5);
      }

      for (const finding of allFindings) {
        assert.equal(
          finding.file.includes("\\"),
          false,
          `finding.file must use POSIX forward slashes, got: ${finding.file}`,
        );
        assert.ok(finding.file.includes("/"), `Expected nested POSIX path, got: ${finding.file}`);
      }

      // Verify --guide filter and unknown --guide error
      const filtered = await runLegacyScanCli([tmpDir, "--guide", "google-consent-mode-v2", "--json"]);
      assert.equal(filtered.exitCode, 0);
      const filteredJson = JSON.parse(filtered.stdout) as { guides: Array<{ guideId: string }> };
      assert.ok(filteredJson.guides.every((g) => g.guideId === "google-consent-mode-v2"));

      const badGuide = await runLegacyScanCli([tmpDir, "--guide", "nonexistent-guide-id"]);
      assert.equal(badGuide.exitCode, 1);

      const badMaxFiles = await runLegacyScanCli([tmpDir, "--max-files", "not-a-number"]);
      assert.equal(badMaxFiles.exitCode, 1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("respects multi-line dropWhen protections and avoids false positives on compliant modern code", async () => {
    const tmpDir = makeTempDir("mdg-scan-dropwhen-");
    try {
      // Multi-line Consent Mode v2 with all 4 signals + gtag('config', ...) in same file
      fs.writeFileSync(
        path.join(tmpDir, "consent-v2-valid.ts"),
        [
          `gtag('consent', 'default', {`,
          `  ad_storage: 'denied',`,
          `  analytics_storage: 'denied',`,
          `  ad_user_data: 'denied',`,
          `  ad_personalization: 'denied',`,
          `  wait_for_update: 500`,
          `});`,
          `gtag('set', 'ads_data_redaction', true);`,
          `gtag('config', 'G-VALID9999');`,
        ].join("\n"),
        "utf8",
      );

      // Modern Google Merchant API v1
      fs.writeFileSync(
        path.join(tmpDir, "merchant-v1.ts"),
        `export const MERCHANT_URL = "https://merchantapi.googleapis.com/products/v1/accounts/123/productInputs:insert";\n`,
        "utf8",
      );

      // Modern Shopify Cart API
      fs.writeFileSync(
        path.join(tmpDir, "shopify-cart.ts"),
        `export const CART_MUTATION = \`mutation cartCreate($input: CartInput!) { cartCreate(input: $input) { cart { id } } }\`;\n`,
        "utf8",
      );

      // Standalone @sitecore/engage WITHOUT @sitecore-content-sdk/ in workspace
      fs.writeFileSync(
        path.join(tmpDir, "non-xmcloud-engage.ts"),
        `import { init } from "@sitecore/engage";\nexport { init };\n`,
        "utf8",
      );

      // Installed skills directory inside target workspace must be ignored by default
      const installedSkillFile = path.join(tmpDir, ".agents", "skills", "modern-dx-guidance", "example.ts");
      fs.mkdirSync(path.dirname(installedSkillFile), { recursive: true });
      fs.writeFileSync(
        installedSkillFile,
        `ga('create', 'UA-9999999-1', 'auto');\n`,
        "utf8",
      );

      const res = await runLegacyScanCli([tmpDir, "--json"]);
      assert.equal(res.exitCode, 0, res.stderr);
      const parsed = JSON.parse(res.stdout) as { totalFindings: number; guides: unknown[] };
      assert.equal(
        parsed.totalFindings,
        0,
        `Expected 0 false positives on modern code & ignored .agents/skills, got: ${res.stdout}`,
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("ignores self-repo guides/, skills/, skills-src/, and tests/ by default when scanning repo root", () => {
    const res = spawnSync(process.execPath, [BUILT_CLI, "legacy-scan", REPO_ROOT, "--json"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    assert.equal(res.status, 0, `legacy-scan on repo root failed: ${res.stderr}`);
    const parsed = JSON.parse(res.stdout) as {
      guides: Array<{ findings: Array<{ file: string }> }>;
    };
    const allFiles = parsed.guides.flatMap((g) => g.findings.map((f) => f.file));
    for (const file of allFiles) {
      assert.equal(file.startsWith("guides/"), false, `self-repo guides/ must be ignored: ${file}`);
      assert.equal(file.startsWith("skills/"), false, `self-repo skills/ must be ignored: ${file}`);
      assert.equal(file.startsWith("skills-src/"), false, `self-repo skills-src/ must be ignored: ${file}`);
      assert.equal(file.startsWith("tests/"), false, `self-repo tests/ must be ignored: ${file}`);
    }
  });

  it("preserves vendored modern-web-guidance bundle parity and offline search", () => {
    const upstream = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "vendor", "modern-web-guidance", "UPSTREAM.json"), "utf8"),
    ) as { guideCount: number };
    const vendoredWebGuides = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "vendor", "modern-web-guidance", "skill", "gen", "guides.json"), "utf8"),
    ) as unknown[];
    const builtWebGuides = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "skills", "modern-web-guidance", "gen", "guides.json"), "utf8"),
    ) as unknown[];
    assert.ok(upstream.guideCount >= 100);
    assert.ok(Array.isArray(builtWebGuides));
    assert.equal(
      builtWebGuides.length,
      vendoredWebGuides.length,
      "built modern-web-guidance guide count must match vendored gen/guides.json",
    );

    const webCli = path.join(REPO_ROOT, "skills", "modern-web-guidance", "modern-web.mjs");
    const webSearch = spawnSync(process.execPath, [webCli, "search", "popover"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    assert.equal(webSearch.status, 0, `modern-web.mjs search failed: ${webSearch.stderr}`);
    const parsed = JSON.parse(webSearch.stdout) as Array<{ id: string }>;
    assert.ok(parsed.length >= 1, "modern-web.mjs search must return matches");
  });
});

describe("Expanded 33-rule legacy-scan, dropWhen guards, reporters, and CLI flags", () => {
  it("defines 33 rules with valid guideIds and static parseLegacyRules double-quoted literal formatting", () => {
    assert.equal(LEGACY_RULES.length, 33, `Expected 33 legacy rules, got ${LEGACY_RULES.length}`);

    const ruleIds = new Set<string>();
    for (const rule of LEGACY_RULES) {
      assert.ok(!ruleIds.has(rule.ruleId), `Duplicate ruleId: ${rule.ruleId}`);
      ruleIds.add(rule.ruleId);
      assert.ok(["error", "warning", "note"].includes(rule.severity), `Invalid severity for ${rule.ruleId}`);
      assert.ok(rule.message.length > 10);
      assert.ok(rule.keepWhen.length > 5);
      assert.ok(rule.dropWhen.length > 5);

      // Verify guideId exists as a markdown file under guides/
      const guidesDir = path.join(REPO_ROOT, "guides");
      const cats = fs
        .readdirSync(guidesDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && d.name !== "modern-dx-guidance")
        .map((d) => d.name);
      const foundGuide = cats.some((cat) =>
        fs.existsSync(path.join(guidesDir, cat, `${rule.guideId}.md`)),
      );
      assert.ok(foundGuide, `Rule ${rule.ruleId} points to missing guideId "${rule.guideId}"`);
    }

    // Verify literal formatting constraint for static rule counters
    const rulesSource = fs.readFileSync(
      path.join(REPO_ROOT, "src", "legacy-scan", "rules.ts"),
      "utf8",
    );
    const literalEntryPattern =
      /ruleId:\s*"([^"]+)",\s*guideId:\s*"([^"]+)",\s*severity:\s*"(error|warning|note)",\s*message:\s*"([^"\\]+)"/g;
    const parsedEntries = Array.from(rulesSource.matchAll(literalEntryPattern));
    assert.equal(
      parsedEntries.length,
      33,
      `Static parseLegacyRules regex must match all 33 entries cleanly, matched ${parsedEntries.length}`,
    );
  });

  it("detects rules 11..33 accurately and enforces dropWhen false-positive guards", async () => {
    const tmpDir = makeTempDir("mdg-scan-30rules-");
    try {
      const writeFixture = (relPath: string, content: string): void => {
        const full = path.join(tmpDir, relPath);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, "utf8");
      };

      // 11. sitecore-legacy-xp-mvc
      writeFixture("src/dxp/xp-view.cshtml", `<div>@Html.Sitecore().Field("Title")</div>\n`);
      // 12. optimizely-cms11-legacy-api
      writeFixture("src/dxp/opti-cms11.cs", `using EPiServer.Core;\npublic class PageController { private readonly IContentLoader _loader; }\n`);
      // 13. aem-legacy-clientlibs-sightly
      writeFixture("src/dxp/aem.html", `<sly data-sly-use.clientlib="/libs/granite/sightly/templates/clientlib.html"></sly>\n`);
      // 14. contentful-legacy-preview-token-client
      writeFixture("src/dxp/contentful-client.ts", `const token = process.env.NEXT_PUBLIC_CONTENTFUL_PREVIEW_TOKEN;\n`);
      // 15. dxp-insecure-preview-bypass
      writeFixture("src/app/api/preview/route.ts", `import { draftMode } from "next/headers";\nexport async function GET() { (await draftMode()).enable(); return new Response("ok"); }\n`);
      // 16. dxp-unverified-revalidation-webhook
      writeFixture("src/app/api/revalidate/route.ts", `import { revalidateTag } from "next/cache";\nexport async function POST(req: Request) { revalidateTag("cms"); return Response.json({ ok: true }); }\n`);
      // 17. shopify-legacy-ajax-cart
      writeFixture("src/commerce/cart.ts", `await fetch("/cart/add.js", { method: "POST" });\n`);
      // 18. commercetools-legacy-v1-sdk
      writeFixture("src/commerce/ct.ts", `import { createClient } from "@commercetools/sdk-client";\nexport { createClient };\n`);
      // 19. adobe-commerce-legacy-rest-checkout
      writeFixture("src/commerce/magento.ts", `await fetch("/rest/V1/guest-carts/abc/payment-information");\n`);
      // 20. ordercloud-legacy-sdk-or-secret
      writeFixture("src/client/ordercloud.ts", `OrderCloudSDK.Config.Set({ baseApiUrl: "https://api.ordercloud.io" });\n`);
      // 21. datalayer-unhashed-pii
      writeFixture("src/analytics/dl.ts", `window.dataLayer.push({ event: "signup", email: user.email });\n`);
      // 22. optimizely-odp-legacy-zaius
      writeFixture("src/cdp/odp.ts", `zaius.event("pageview", { page: "/home" });\n`);
      // 23. sitecore-cdp-legacy-boxever
      writeFixture("src/cdp/boxever.ts", `_boxeverq.push(() => { console.log("legacy"); });\n`);
      // 24. optimizely-legacy-web-sync-snippet
      writeFixture("src/exp/opti.html", `<script src="https://cdn.optimizely.com/js/123456.js"></script>\n`);
      // 25. launchdarkly-legacy-v1-sdk
      writeFixture("src/exp/ld.ts", `import ld from "launchdarkly-node-server-sdk";\nconst v = client.variation("flag", { key: "u1" }, false);\n`);
      // 26. unconsented-third-party-pixel
      writeFixture("src/privacy/pixel.ts", `fbq('init', '1234567890');\n`);
      // 27. legacy-dnt-without-sec-gpc
      writeFixture("src/privacy/dnt.ts", `export const isDnt = navigator.doNotTrack === "1";\n`);
      // 28. marketo-legacy-soap-or-unbounded
      writeFixture(
        "src/crm/marketo.ts",
        `export async function sync(ids: string[]) {\n  return Promise.all(ids.map((id) => fetch("https://mkt.example.com/rest/v1/leads.json?id=" + id)));\n}\n`,
      );
      // 29. sfmc-legacy-v1-auth-or-soap
      writeFixture("src/crm/sfmc.ts", `const authUrl = "https://auth.exacttargetapis.com/v1/requestToken";\n`);
      // 30. client-only-json-ld-injection
      writeFixture(
        "src/seo/jsonld.ts",
        `const s = document.createElement('script');\ns.type = 'application/ld+json';\n`,
      );
      // 31. ga4-legacy-ip-or-signals-backstop (legacy flags + unmasked MP ip_override)
      writeFixture(
        "src/analytics/legacy-ip.ts",
        `gtag('config', 'G-LEGACY123', { anonymize_ip: true, allow_google_signals: false });\n`,
      );
      writeFixture(
        "src/analytics/mp-ip.ts",
        `await fetch("https://www.google-analytics.com/mp/collect?measurement_id=G-123&api_secret=sec", { method: "POST", body: JSON.stringify({ client_id: "1.2", ip_override: reqIp }) });\n`,
      );
      // 32. sgtm-unredacted-ads-ip-forwarding (edge proxy + sGTM JSON)
      writeFixture(
        "workers/sgtm-proxy.ts",
        `const SGTM_ORIGIN = "https://sgtm.example.com";\nheaders.set("X-Forwarded-For", req.headers.get("CF-Connecting-IP") ?? "");\n`,
      );
      writeFixture(
        "sgtm/container.json",
        JSON.stringify({
          containerVersion: {
            tag: [{ name: "Google Ads Conversion", type: "awct" }],
          },
        }),
      );
      // 33. ga4-ads-missing-redaction-or-tcf (disabled redaction, denied default missing redaction, Firebase without setConsent)
      writeFixture(
        "src/privacy/redaction-disabled.ts",
        `gtag('set', 'ads_data_redaction', false);\n`,
      );
      writeFixture(
        "src/privacy/missing-redaction.ts",
        `gtag('consent', 'default', { ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });\ngtag('config', 'AW-123456789');\n`,
      );
      writeFixture(
        "src/privacy/firebase-analytics.ts",
        `import { getAnalytics } from "firebase/analytics";\nexport const analytics = getAnalytics(app);\n`,
      );

      const res = await runLegacyScanCli([tmpDir, "--json"]);
      assert.equal(res.exitCode, 0, res.stderr);
      const parsed = JSON.parse(res.stdout) as {
        totalFindings: number;
        guides: Array<{
          guideId: string;
          findings: Array<{ file: string; ruleId: string; severity?: string }>;
        }>;
      };
      const foundRuleIds = new Set(
        parsed.guides.flatMap((g) => g.findings.map((f) => f.ruleId)),
      );

      const expectedRules20: ReadonlyArray<[string, string]> = [
        ["sitecore-legacy-xp-mvc", "sitecore-xm-cloud-content-sdk"],
        ["optimizely-cms11-legacy-api", "optimizely-cms-saas-graph"],
        ["aem-legacy-clientlibs-sightly", "aem-edge-delivery-services"],
        ["contentful-legacy-preview-token-client", "contentful-sanity-headless-patterns"],
        ["dxp-insecure-preview-bypass", "dxp-preview-and-revalidation"],
        ["dxp-unverified-revalidation-webhook", "dxp-preview-and-revalidation"],
        ["shopify-legacy-ajax-cart", "shopify-hydrogen-storefront-functions"],
        ["commercetools-legacy-v1-sdk", "commercetools-composable-checkout"],
        ["adobe-commerce-legacy-rest-checkout", "adobe-commerce-dropins-mesh"],
        ["ordercloud-legacy-sdk-or-secret", "ordercloud-configured-commerce"],
        ["datalayer-unhashed-pii", "ga4-datalayer-measurement-protocol"],
        ["optimizely-odp-legacy-zaius", "optimizely-odp-identity"],
        ["sitecore-cdp-legacy-boxever", "sitecore-cdp-cloud-sdk"],
        ["optimizely-legacy-web-sync-snippet", "optimizely-feature-experimentation"],
        ["launchdarkly-legacy-v1-sdk", "launchdarkly-feature-flags"],
        ["unconsented-third-party-pixel", "cmp-tcf-gpp-implementation"],
        ["legacy-dnt-without-sec-gpc", "gpc-ccpa-gdpr-technical-enforcement"],
        ["marketo-legacy-soap-or-unbounded", "marketo-engage-rest-integrations"],
        ["sfmc-legacy-v1-auth-or-soap", "salesforce-marketing-cloud-apis"],
        ["client-only-json-ld-injection", "structured-data-json-ld"],
        ["ga4-legacy-ip-or-signals-backstop", "google-analytics-ads-ip-consent-governance"],
        ["sgtm-unredacted-ads-ip-forwarding", "google-analytics-ads-ip-consent-governance"],
        ["ga4-ads-missing-redaction-or-tcf", "google-analytics-ads-ip-consent-governance"],
      ];

      for (const [ruleId, guideId] of expectedRules20) {
        assert.ok(foundRuleIds.has(ruleId), `Expected rule ${ruleId} to trigger`);
        const guideGroup = parsed.guides.find((g) => g.guideId === guideId);
        assert.ok(
          guideGroup?.findings.some((f) => f.ruleId === ruleId),
          `Expected ${ruleId} under guide ${guideId}`,
        );
      }

      // Now test dropWhen false-positive guards in a clean temp workspace
      const cleanDir = makeTempDir("mdg-scan-30-clean-");
      try {
        const writeClean = (relPath: string, content: string): void => {
          const full = path.join(cleanDir, relPath);
          fs.mkdirSync(path.dirname(full), { recursive: true });
          fs.writeFileSync(full, content, "utf8");
        };

        writeClean("xp-adapter.cs", `// @legacy-xp-adapter\n@Html.Sitecore().Field("Title")\n`);
        writeClean("cms12-shim.cs", `// @cms12-migration-shim\nIContentLoader loader;\n`);
        writeClean("ams.html", `<!-- aem-ams-legacy -->\n<div data-sly-use.x="foo"></div>\n`);
        writeClean("server-preview.ts", `const draft = await draftMode();\nconst url = "https://preview.contentful.com";\nconst accessToken = "server-secret";\n`);
        writeClean("safe-preview.ts", `import { timingSafeEqual } from "node:crypto";\n(await draftMode()).enable();\n`);
        writeClean("safe-revalidate.ts", `import { createHmac } from "node:crypto";\nexport async function POST(req: Request) { revalidateTag("cms"); }\n`);
        writeClean("snippets/theme.liquid", `<script>fetch('/cart/add.js');</script>\n`);
        writeClean("ct-migrated.ts", `// Migrating from @commercetools/sdk-client to @commercetools/ts-client\nimport { ClientBuilder } from "@commercetools/ts-client";\n`);
        writeClean("luma.js", `// luma-legacy\nfetch('/V1/guest-carts');\n`);
        writeClean("app/api/ordercloud/route.ts", `import { Auth } from "ordercloud-javascript-sdk";\nexport async function POST() { return Auth.Anonymous("cid", ["Shopper"], "secret"); }\n`);
        writeClean("client-oc.ts", `import { Auth } from "ordercloud-javascript-sdk";\nexport const token = Auth.Anonymous("cid", ["Shopper"]);\n`);
        writeClean("hashed-dl.ts", `window.dataLayer.push({ event: "signup", email: sha256(user.email) });\n`);
        writeClean("odp-shim.ts", `// odp-migration-shim\nzaius.event("pageview");\n`);
        writeClean("cloudsdk-shim.ts", `// cloudsdk-migration-shim\n_boxeverq.push(() => {});\n`);
        writeClean("opti-async.html", `<script async src="https://cdn.optimizely.com/js/123456.js"></script>\n`);
        writeClean("ld-v3.ts", `import { init } from "@launchdarkly/node-server-sdk";\nconst a = client.variation("flag", ldContext, false);\nconst b = client.variation("flag", { kind: "user", key: "u1" }, false);\n`);
        writeClean("cmp-pixel.ts", `if (window.OneTrust) { fbq('init', '1234567890'); }\n`);
        writeClean("gpc-dnt.ts", `const optOut = navigator.globalPrivacyControl || navigator.doNotTrack === "1";\n`);
        writeClean("marketo-limited.ts", `import pLimit from "p-limit";\nconst limit = pLimit(4);\nPromise.all(ids.map((id) => limit(() => fetch("https://mkt.example.com/rest/v1/leads.json"))));\n`);
        writeClean("sfmc-boundary.ts", `// SOAP_BOUNDARY: QueryDefinition retrieval\nconst soapUrl = "https://webservice.exacttarget.com/Service.asmx";\n`);
        writeClean("seo-ssr.html", `<script type="application/ld+json">{"@context":"https://schema.org"}</script>\n`);
        writeClean(
          "ga4-ip-consented.ts",
          `gtag('consent', 'default', { ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });\ngtag('set', 'ads_data_redaction', true);\ngtag('config', 'AW-123456789', { allow_google_signals: false });\n`,
        );
        writeClean(
          "mp-ip-masked.ts",
          `const maskedIp = getAnonymizedIpAddress(reqIp);\nawait fetch("https://www.google-analytics.com/mp/collect?measurement_id=G-123&api_secret=sec", { method: "POST", body: JSON.stringify({ client_id: "1.2", ip_override: maskedIp }) });\n`,
        );
        writeClean(
          "sgtm-proxy-masked.ts",
          `const SGTM_ORIGIN = "https://sgtm.example.com";\nconst masked = getAnonymizedIpAddress(req.headers.get("CF-Connecting-IP") ?? "");\nheaders.set("X-Forwarded-For", masked);\n`,
        );
        writeClean(
          "sgtm-container-transformed.json",
          JSON.stringify({
            containerVersion: {
              tag: [{ name: "Google Ads Conversion", type: "awct" }],
              transformation: [
                {
                  name: "Strip IP Override",
                  type: "AUGMENT_EVENT",
                  parameter: [{ key: "ip_override", value: "" }],
                },
              ],
            },
          }),
        );
        writeClean(
          "firebase-consented.ts",
          `import { getAnalytics, setConsent } from "firebase/analytics";\nsetConsent({ ad_storage: "denied", analytics_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });\nexport const analytics = getAnalytics(app);\n`,
        );

        const cleanRes = await runLegacyScanCli([cleanDir, "--json"]);
        assert.equal(cleanRes.exitCode, 0, cleanRes.stderr);
        const cleanJson = JSON.parse(cleanRes.stdout) as { totalFindings: number };
        assert.equal(
          cleanJson.totalFindings,
          0,
          `Expected 0 findings on dropWhen-guarded fixtures, got: ${cleanRes.stdout}`,
        );
      } finally {
        fs.rmSync(cleanDir, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("computes Modernization Score and renders valid Markdown and SARIF 2.1.0 reports", async () => {
    const tmpDir = makeTempDir("mdg-reporters-");
    try {
      fs.writeFileSync(
        path.join(tmpDir, "legacy.ts"),
        [
          `ga('create', 'UA-12345678-1', 'auto');`,
          `ga('create', 'UA-12345678-2', 'auto');`,
          `const dnt = navigator.doNotTrack;`,
          `const s = document.createElement('script'); s.type = 'application/ld+json';`,
        ].join("\n"),
        "utf8",
      );

      const scan = scanTargets({ targets: [tmpDir], cwd: tmpDir });
      // 1 error rule with 2 findings: 10 + 1*5 = 15
      // 1 warning rule with 1 finding: 5
      // 1 note rule with 1 finding: 2
      // Total penalty = 22 -> score = 78, grade = "C"
      const score = computeModernizationScore(scan);
      assert.equal(score.triggeredRules, 3);
      assert.equal(score.score, 78);
      assert.equal(score.grade, "C");

      const md = formatMarkdownReport(scan);
      assert.match(md, /^## Modern DX Guidance — Legacy Pattern Audit/m);
      assert.match(md, /78\/100 \(C\)/);
      assert.match(md, /\| Guide ID \| Findings \| Max Severity \| Retrieve Command \|/);
      assert.match(md, /`legacy\.ts:1`/);

      const sarifRaw = formatSarifReport(scan, "1.0.0");
      const sarif = JSON.parse(sarifRaw) as {
        $schema: string;
        version: string;
        runs: Array<{
          tool: { driver: { name: string; semanticVersion: string; rules: Array<{ id: string; helpUri: string }> } };
          results: Array<{
            ruleId: string;
            ruleIndex: number;
            level: string;
            locations: Array<{ physicalLocation: { artifactLocation: { uri: string; uriBaseId: string }; region: { startLine: number } } }>;
            partialFingerprints: { primaryLocationLineHash: string };
          }>;
          properties: {
            modernizationScore: number;
            modernizationGrade: string;
            totalFindings: number;
          };
        }>;
      };
      assert.equal(sarif.$schema, "https://json.schemastore.org/sarif-2.1.0.json");
      assert.equal(sarif.version, "2.1.0");
      assert.equal(sarif.runs[0].tool.driver.name, "modern-dx-guidance");
      assert.equal(sarif.runs[0].tool.driver.semanticVersion, "1.0.0");
      assert.equal(sarif.runs[0].tool.driver.rules.length, 33);
      assert.ok(sarif.runs[0].results.length >= 4);
      assert.equal(sarif.runs[0].properties.modernizationScore, 78);
      assert.equal(sarif.runs[0].properties.modernizationGrade, "C");
      for (const r of sarif.runs[0].results) {
        assert.equal(r.locations[0].physicalLocation.artifactLocation.uriBaseId, "%SRCROOT%");
        assert.equal(r.locations[0].physicalLocation.artifactLocation.uri.includes("\\"), false);
        assert.match(r.partialFingerprints.primaryLocationLineHash, /^[0-9a-f]{16}$/);
      }

      // Test CLI flags: --format, --output, --fail-on-findings, conflict & error handling
      const outPath = path.join(tmpDir, "nested", "out", "audit.sarif");
      const sarifCli = await runLegacyScanCli([
        tmpDir,
        "--format",
        "sarif",
        "--output",
        outPath,
        "--fail-on-findings",
      ]);
      assert.equal(sarifCli.exitCode, 1, "--fail-on-findings should exit 1 when findings > 0");
      assert.match(sarifCli.stdout, /Wrote sarif report to/);
      assert.ok(fs.existsSync(outPath), "output SARIF file must be created");
      const writtenSarif = JSON.parse(fs.readFileSync(outPath, "utf8")) as { version: string };
      assert.equal(writtenSarif.version, "2.1.0");

      const mdCli = await runLegacyScanCli([tmpDir, "--format=markdown"]);
      assert.equal(mdCli.exitCode, 0);
      assert.match(mdCli.stdout, /## Modern DX Guidance — Legacy Pattern Audit/);

      const conflict = await runLegacyScanCli([tmpDir, "--json", "--format", "sarif"]);
      assert.equal(conflict.exitCode, 1);

      const badFormat = await runLegacyScanCli([tmpDir, "--format", "xml"]);
      assert.equal(badFormat.exitCode, 1);
      assert.match(badFormat.stderr, /Valid formats: text, json, markdown, sarif/);

      const dirOutput = await runLegacyScanCli([tmpDir, "--output", tmpDir]);
      assert.equal(dirOutput.exitCode, 1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("returns 0 findings when scanning the repository root directly via source CLI", async () => {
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
