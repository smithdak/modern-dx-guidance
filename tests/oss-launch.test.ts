import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  buildDocsBootData,
  buildDocsData,
  buildDocsWebGuidesData,
} from "../src/build/build-docs.ts";
import { VALID_CATEGORIES } from "../src/core/categories.ts";
import { LEGACY_RULES } from "../src/legacy-scan/rules.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

function readRepoFile(relPath: string): string {
  const abs = path.join(REPO_ROOT, relPath);
  assert.ok(fs.existsSync(abs), `Expected file to exist: ${relPath}`);
  return fs.readFileSync(abs, "utf8");
}

describe("OSS launch infrastructure, workflows, social preview, and docs explorer", () => {
  it("validates reusable action.yml structure, inputs/outputs, and safe env passing", () => {
    const actionYml = readRepoFile("action.yml");
    assert.match(actionYml, /^name:\s*["']?Modern DX Guidance Legacy Scan["']?/m);
    assert.match(actionYml, /using:\s*["']composite["']/);
    assert.match(actionYml, /uses:\s*actions\/setup-node@v4/);
    assert.match(actionYml, /node-version:\s*\$\{\{\s*inputs\.node-version\s*\}\}/);

    for (const inputName of [
      "path:",
      "command:",
      "format:",
      "output-file:",
      "guide:",
      "suite:",
      "max-files:",
      "fail-on-findings:",
      "node-version:",
    ]) {
      assert.ok(actionYml.includes(inputName), `action.yml missing input ${inputName}`);
    }

    for (const outputName of [
      "total-findings:",
      "modernization-score:",
      "report-file:",
    ]) {
      assert.ok(actionYml.includes(outputName), `action.yml missing output ${outputName}`);
    }

    // Ensure inputs are mapped via env rather than interpolated directly in the bash run block
    const runIdx = actionYml.indexOf("run: |");
    assert.ok(runIdx !== -1, "action.yml must include bash run block");
    const runScript = actionYml.slice(runIdx);
    assert.equal(
      /\$\{\{\s*inputs\./.test(runScript),
      false,
      "action.yml run script must not directly interpolate ${{ inputs.* }}",
    );
    assert.match(runScript, /set \+e/);
    assert.match(runScript, /legacy-scan\.mjs/);
    assert.match(runScript, /wcag-scan\.mjs/);
    assert.match(runScript, /legacy-scan\|security-scan\|wcag-scan/);
    assert.match(runScript, /all\|security\|site-quality\|siteimprove\|dxp-martech/);
    assert.match(runScript, /GITHUB_OUTPUT/);
    assert.match(runScript, /GITHUB_STEP_SUMMARY/);

    // Verify README.md Reusable GitHub Action snippet stays aligned with action.yml command & suite inputs
    const readme = readRepoFile("README.md");
    const actionSectionMatch = /### Reusable GitHub Action[\s\S]*?```yaml\r?\n([\s\S]*?)```/.exec(readme);
    assert.ok(actionSectionMatch, "README.md must include a Reusable GitHub Action YAML snippet");
    const readmeActionYaml = actionSectionMatch[1];
    assert.match(readmeActionYaml, /^\s*command:\s*["']?(?:legacy-scan|security-scan|wcag-scan)["']?/m);
    assert.match(readmeActionYaml, /^\s*suite:\s*["']?(?:all|security|site-quality|siteimprove|dxp-martech)["']?/m);
    for (const key of [...readmeActionYaml.matchAll(/^\s*([a-z-]+):/gm)].map((m) => m[1])) {
      if (key === "with") continue;
      assert.ok(
        actionYml.includes(`${key}:`),
        `README.md Reusable GitHub Action key "${key}:" must exist in action.yml`,
      );
    }
  });

  it("validates ci.yml, sync-web.yml, and release.yml workflow contracts and permissions", () => {
    const ciYml = readRepoFile(".github/workflows/ci.yml");
    assert.match(ciYml, /permissions:\s*\r?\n\s*contents:\s*read/);
    for (const os of ["ubuntu-latest", "macos-latest", "windows-latest"]) {
      assert.ok(ciYml.includes(os), `ci.yml missing OS ${os}`);
    }
    assert.ok(ciYml.includes('"22"') || ciYml.includes("22"));
    assert.ok(ciYml.includes('"24"') || ciYml.includes("24"));
    assert.match(ciYml, /npm run preflight/);
    assert.match(ciYml, /npm run eval:calibrate -- --check/);
    assert.match(ciYml, /legacy-scan \. --format sarif/);
    assert.match(ciYml, /git diff --exit-code --ignore-cr-at-eol skills\//);

    const syncYml = readRepoFile(".github/workflows/sync-web.yml");
    assert.match(syncYml, /contents:\s*write/);
    assert.match(syncYml, /pull-requests:\s*write/);
    assert.match(syncYml, /cron:\s*["']0 6 \* \* 1["']/);
    assert.match(syncYml, /workflow_dispatch/);
    assert.match(syncYml, /node src\/build\/sync-web\.ts --check/);
    assert.match(syncYml, /npm run sync:web/);
    assert.match(syncYml, /npm run build:docs/);
    assert.match(syncYml, /npm run preflight/);
    assert.match(syncYml, /github-actions\[bot\]/);
    assert.match(
      syncYml,
      /git fetch origin "\$BRANCH"[^\r\n]*[\r\n]+\s*git push --force-with-lease origin "\$BRANCH"/,
    );
    assert.match(syncYml, /gh pr list/);
    assert.match(syncYml, /gh pr create/);

    const releaseYml = readRepoFile(".github/workflows/release.yml");
    assert.match(releaseYml, /contents:\s*write/);
    assert.match(releaseYml, /id-token:\s*write/);
    assert.match(releaseYml, /tags:\s*\r?\n\s*-\s*["']v\*["']/);
    assert.match(releaseYml, /registry-url:\s*["']https:\/\/registry\.npmjs\.org["']/);
    assert.match(releaseYml, /npm run preflight/);
    assert.match(releaseYml, /npm run eval:calibrate -- --check/);
    assert.match(releaseYml, /npm publish --provenance --access public/);
    assert.match(releaseYml, /gh release create/);
  });

  it("validates community health files and GitHub issue/PR templates", () => {
    for (const rel of [
      "SECURITY.md",
      "CODE_OF_CONDUCT.md",
      "CHANGELOG.md",
      "ROADMAP.md",
      ".github/PULL_REQUEST_TEMPLATE.md",
      ".github/ISSUE_TEMPLATE/config.yml",
      ".github/ISSUE_TEMPLATE/bug_report.yml",
      ".github/ISSUE_TEMPLATE/guide_request.yml",
      ".github/ISSUE_TEMPLATE/scanner_rule.yml",
    ]) {
      const content = readRepoFile(rel);
      assert.ok(content.trim().length > 20, `${rel} must be non-empty`);
    }
  });

  it("validates 1280x640 social-preview.svg and PNG IHDR/IEND structure", () => {
    const svg = readRepoFile("assets/social-preview.svg");
    assert.match(svg, /width="1280"/);
    assert.match(svg, /height="640"/);
    assert.match(svg, /viewBox="0 0 1280 640"/);
    assert.match(svg, /Modern DX Guidance/);

    const pngPath = path.join(REPO_ROOT, "assets", "social-preview.png");
    assert.ok(fs.existsSync(pngPath), "Missing assets/social-preview.png");
    const buf = fs.readFileSync(pngPath);
    assert.ok(buf.length > 1000, "social-preview.png must be a real image");

    // 8-byte PNG signature
    const expectedSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    assert.deepEqual(buf.subarray(0, 8), expectedSig, "Invalid PNG signature");

    // First chunk must be IHDR (13 bytes) at offset 8
    const ihdrLength = buf.readUInt32BE(8);
    assert.equal(ihdrLength, 13, "IHDR chunk length must be 13");
    assert.equal(buf.subarray(12, 16).toString("ascii"), "IHDR");

    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    assert.equal(width, 1280, "PNG width must be 1280");
    assert.equal(height, 640, "PNG height must be 640");

    // Trailing chunk must be IEND
    const tail = buf.subarray(buf.length - 12);
    assert.equal(tail.readUInt32BE(0), 0);
    assert.equal(tail.subarray(4, 8).toString("ascii"), "IEND");
  });

  it("validates static docs/ explorer files and docs/data.json parity with corpus, rules, and evals", () => {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "docs", ".nojekyll")));
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "docs", "favicon.svg")));
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "docs", "fonts", "schibsted-grotesk-latin.woff2")));
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "docs", "fonts", "jetbrains-mono-latin.woff2")));
    const html = readRepoFile("docs/index.html");
    const css = readRepoFile("docs/styles.css");
    const appJs = readRepoFile("docs/app.js");
    const ipReadinessJs = readRepoFile("docs/ip-readiness.js");
    const dataRaw = readRepoFile("docs/data.json");

    // Zero external CDN script/stylesheet references
    assert.equal(/<script[^>]+src=["']https?:\/\//i.test(html), false);
    assert.equal(/<link(?![^>]*\brel=["']canonical["'])[^>]+href=["']https?:\/\//i.test(html), false);
    assert.ok(css.length > 200);
    assert.ok(ipReadinessJs.length > 200);
    for (const removedFile of [
      "scanner-studio.js",
      "wcag-studio.js",
      "code-editor.js",
      "legacy-rules.js",
      "security-siteimprove-rules.js",
      "wcag-rules.js",
      "wcag-contrast.js",
      "wcag-dom-parser.js",
      "wcag-analyzer.js",
    ]) {
      assert.equal(
        fs.existsSync(path.join(REPO_ROOT, "docs", removedFile)),
        false,
        `docs/${removedFile} should be removed`,
      );
    }
    for (const jsName of fs
      .readdirSync(path.join(REPO_ROOT, "docs"))
      .filter((f) => f.endsWith(".js"))) {
      const jsContent = readRepoFile(`docs/${jsName}`);
      assert.equal(
        /(?:from\s+|import\s*\(?\s*)["']\.[^"']+\.ts["']/.test(jsContent),
        false,
        `docs/${jsName} must have zero unrewritten .ts imports`,
      );
      assert.equal(
        /\b(?:innerHTML|outerHTML)\b|\bdocument\.write(?:ln)?\b/.test(jsContent),
        false,
        `docs/${jsName} must avoid innerHTML/outerHTML/document.write sinks`,
      );
    }
    const cssWithoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
    assert.equal(
      /\btransition:\s*all\b/i.test(cssWithoutComments),
      false,
      "docs/styles.css must specify exact transition properties",
    );
    assert.equal(
      /\bease-in\b(?!-out)/i.test(cssWithoutComments),
      false,
      "docs/styles.css must avoid ease-in on UI motion",
    );
    assert.ok(
      /@media\s*\(prefers-color-scheme:\s*dark\)/.test(cssWithoutComments),
      "docs/styles.css must provide pre-JS prefers-color-scheme: dark fallback to avoid dark-mode FOUC",
    );
    assert.ok(
      /scroll-margin-top:\s*\d+px/.test(cssWithoutComments),
      "docs/styles.css must set scroll-margin-top so sticky header never occludes jumped sections",
    );
    assert.ok(
      /for=["']cmd-input["']/.test(html) && /id=["']cmd-input["'][\s\S]{0,160}role=["']combobox["']/.test(html),
      "docs/index.html must expose an accessible label and combobox role on #cmd-input",
    );
    assert.equal(
      /el\(["']button["'],\s*["']search-clear["']\)/.test(appJs),
      false,
      "docs/app.js must use .toast-close rather than absolute .search-clear inside stacked toasts",
    );
    assert.equal(
      /\bgridTemplateColumns\b/.test(appJs),
      false,
      "docs/app.js must not mutate CSS Grid columns per frame during Hero Stage drag; use compositor clip-path + translate3d",
    );
    assert.equal(
      /\bactiveBtn\.scrollIntoView\b/.test(appJs),
      false,
      "docs/app.js must not call activeBtn.scrollIntoView() on page boot so mobile load stays at scrollY=0",
    );
    assert.ok(
      /<dialog\b[^>]*id=["']inspector-dialog["']/i.test(html) &&
        /<dialog\b[^>]*id=["']cmd-dialog["']/i.test(html) &&
        /\bpopover(?:=|[\s>])/i.test(html) &&
        /<details\b/i.test(html) &&
        /<nav\b/i.test(html),
      "docs/index.html must use native <dialog> modals, popover overlays, <details> disclosures, and a <nav> landmark",
    );
    for (const tabId of ["tab-guides", "tab-cli", "tab-readiness", "tab-benchmarks"]) {
      assert.ok(html.includes(`id="${tabId}"`), `docs/index.html missing primary tab ${tabId}`);
    }
    assert.equal(
      /id=["']tab-(?:scanner|wcag)["']/.test(html),
      false,
      "docs/index.html must not expose removed scanner or wcag browser tabs",
    );
    assert.ok(
      /\blight-dark\(/i.test(cssWithoutComments) &&
        /scroll-padding-top\s*:/i.test(cssWithoutComments) &&
        /font-size-adjust\s*:/i.test(cssWithoutComments) &&
        /::details-content/i.test(cssWithoutComments) &&
        /interpolate-size\s*:/i.test(cssWithoutComments),
      "docs/styles.css must use light-dark(), scroll-padding-top, font-size-adjust, ::details-content, and interpolate-size",
    );
    assert.ok(
      /property=["']og:title["']/.test(html) &&
        /property=["']og:url["']/.test(html) &&
        /property=["']og:image["']/.test(html) &&
        /name=["']twitter:card["']/.test(html) &&
        /name=["']twitter:image["']/.test(html),
      "docs/index.html must include Open Graph and Twitter Card social metadata",
    );
    assert.match(
      html,
      /<link[^>]+rel=["']canonical["']/i,
      "docs/index.html must include a canonical link",
    );
    const jsonLdMatches = [
      ...html.matchAll(
        /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
      ),
    ];
    assert.ok(
      jsonLdMatches.length >= 1,
      "docs/index.html must include JSON-LD structured data",
    );
    const parsedJsonLd = jsonLdMatches.map((m) => JSON.parse(m[1]) as Record<string, unknown>);
    const hasSoftwareApplication = parsedJsonLd.some((obj) => {
      if (obj["@type"] === "SoftwareApplication") return true;
      if (Array.isArray(obj["@graph"])) {
        return obj["@graph"].some(
          (node) =>
            typeof node === "object" &&
            node !== null &&
            (node as Record<string, unknown>)["@type"] === "SoftwareApplication",
        );
      }
      return false;
    });
    assert.ok(
      hasSoftwareApplication,
      "docs/index.html JSON-LD must declare @type SoftwareApplication",
    );
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "docs", "robots.txt")), "Missing docs/robots.txt");
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "docs", "sitemap.xml")), "Missing docs/sitemap.xml");
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "docs", "llms.txt")), "Missing docs/llms.txt");
    assert.ok(
      css.split(/\r?\n/).length <= 1600,
      `docs/styles.css must remain <= 1600 lines (got ${css.split(/\r?\n/).length})`,
    );
    assert.ok(
      appJs.split(/\r?\n/).length <= 1800,
      `docs/app.js must remain <= 1800 lines (got ${appJs.split(/\r?\n/).length})`,
    );

    const parsed = JSON.parse(dataRaw) as ReturnType<typeof buildDocsData>;
    const expected = buildDocsData(REPO_ROOT);

    assert.deepEqual(parsed, expected, "docs/data.json is out of sync with buildDocsData(); run npm run build:docs");
    assert.equal(parsed.stats.dxGuideCount, 59);
    assert.equal(parsed.stats.categoryCount, VALID_CATEGORIES.length);
    assert.equal(parsed.stats.legacyRuleCount, LEGACY_RULES.length);
    assert.equal(parsed.stats.legacyRuleCount, 50);
    assert.equal(parsed.stats.securityRuleCount, 16);
    assert.equal(parsed.stats.siteQualityRuleCount, 7);
    assert.equal(parsed.stats.wcagRuleCount, 22);
    assert.equal(parsed.stats.evalTaskCount, 13);
    assert.equal(parsed.guides.length, 59);
    assert.equal(parsed.rules.length, 50);
    assert.equal(parsed.wcagRules.length, 22);
    assert.equal(parsed.evals.tasks.length, 13);
    const featuredIpGuide = parsed.guides.find(
      (g) => g.id === "google-analytics-ads-ip-consent-governance",
    );
    assert.ok(featuredIpGuide, "docs/data.json must include google-analytics-ads-ip-consent-governance");
    assert.equal(
      featuredIpGuide.featured,
      true,
      "google-analytics-ads-ip-consent-governance must have featured: true in docs/data.json",
    );
    assert.equal(
      parsed.ecosystems.filter((e) => e.id !== "all").length,
      10,
      "docs/data.json must expose all 10 supported coding-agent ecosystems",
    );
    assert.ok(parsed.guides.every((g) => g.title.length > 0 && g.overview.length > 0));
    assert.ok(
      parsed.evals.tasks.every(
        (t) =>
          Boolean(t.baselineSnippet?.code) &&
          Boolean(t.goldenSnippet?.code) &&
          typeof t.baselineSnippet?.fileFindings === "number" &&
          t.baselineSnippet.fileFindings <= t.baselineFindings &&
          typeof t.baselineSnippet?.totalFiles === "number" &&
          t.baselineSnippet.totalFiles >= 1 &&
          Array.isArray(t.baselineSnippet?.siblingFiles),
      ),
      "Every eval task in docs/data.json must include baseline/golden snippets with reconciled fileFindings and multi-file metadata",
    );
    assert.equal(parsed.evals.calibration.baselinePassRate, 0);
    assert.equal(parsed.evals.calibration.goldenPassRate, 1);

    const parsedBoot = JSON.parse(readRepoFile("docs/boot.json")) as ReturnType<typeof buildDocsBootData>;
    const expectedBoot = buildDocsBootData(REPO_ROOT, expected);
    assert.deepEqual(parsedBoot, expectedBoot, "docs/boot.json is out of sync; run npm run build:docs");
    assert.equal(parsedBoot.guides.length, 59);
    assert.ok(!parsedBoot.guideTypes.some((t) => t.id === "integration"), "Dead guideType 'integration' must not be emitted");

    const parsedWeb = JSON.parse(readRepoFile("docs/web-guides.json")) as ReturnType<typeof buildDocsWebGuidesData>;
    const expectedWeb = buildDocsWebGuidesData(REPO_ROOT);
    assert.deepEqual(parsedWeb, expectedWeb, "docs/web-guides.json is out of sync; run npm run build:docs");
    assert.equal(parsedWeb.totalCount, 214);
    assert.equal(parsedWeb.guides.find((g) => g.id === "prompt-api")?.preview, true);
  });
});
