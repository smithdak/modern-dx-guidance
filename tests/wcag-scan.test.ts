import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { stripTypeScriptTypes } from "node:module";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { analyzeRenderedDocument, analyzeStaticSource } from "../src/wcag-scan/analyzer.ts";
import { discoverBrowserBinary, evaluateModeBCdp } from "../src/wcag-scan/cdp-client.ts";
import { runWcagScanCli } from "../src/wcag-scan/cli.ts";
import {
  compositeOver,
  contrastRatio,
  isLargeText,
  parseCssColor,
  requiredTextContrast,
  resolveCssVars,
} from "../src/wcag-scan/contrast.ts";
import { isHttpUrl } from "../src/wcag-scan/render-engine.ts";
import { formatWcagMarkdownReport, formatWcagSarifReport } from "../src/wcag-scan/reporters.ts";
import { WCAG_RULE_BY_ID, WCAG_RULES, type WcagPrinciple } from "../src/wcag-scan/rules.ts";
import { scanWcagTargets, toPosixPath } from "../src/wcag-scan/scanner.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

function makeTempDir(prefix = "mdg-wcag-test-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFixture(rootDir: string, relPath: string, content: string): string {
  const fullPath = path.join(rootDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, "utf8");
  return fullPath;
}

describe("R2 WCAG 2.2 rule catalog & zero-dependency browser-core purity", () => {
  it("defines 22 WCAG 2.2 rules partitioned across Perceivable (7), Operable (7), Understandable (4), Robust (4)", () => {
    assert.equal(WCAG_RULES.length, 22, `Expected 22 WCAG rules, got ${WCAG_RULES.length}`);
    assert.equal(WCAG_RULE_BY_ID.size, 22);

    const byPrinciple: Record<WcagPrinciple, string[]> = {
      perceivable: [],
      operable: [],
      understandable: [],
      robust: [],
    };

    const guidePath = path.join(
      REPO_ROOT,
      "guides",
      "technical-seo",
      "wcag-accessibility-engineering.md",
    );
    assert.ok(fs.existsSync(guidePath), "Missing wcag-accessibility-engineering.md guide");

    for (const rule of WCAG_RULES) {
      assert.equal(rule.guideId, "wcag-accessibility-engineering");
      assert.ok(rule.criterion.length >= 5);
      assert.ok(rule.remediation.length > 10);
      assert.ok(rule.keepWhen.length > 5);
      assert.ok(rule.dropWhen.length > 5);
      assert.equal(rule.supportsStatic, true);
      assert.equal(rule.supportsRendered, true);
      byPrinciple[rule.principle].push(rule.ruleId);
    }

    assert.equal(byPrinciple.perceivable.length, 7);
    assert.equal(byPrinciple.operable.length, 7);
    assert.equal(byPrinciple.understandable.length, 4);
    assert.equal(byPrinciple.robust.length, 4);
  });

  it("keeps browser-core modules pure (zero node: imports, zero DOM sinks, clean stripTypeScriptTypes)", () => {
    const coreFiles = ["rules.ts", "contrast.ts", "dom-parser.ts", "analyzer.ts"];
    for (const fileName of coreFiles) {
      const absPath = path.join(REPO_ROOT, "src", "wcag-scan", fileName);
      const tsSource = fs.readFileSync(absPath, "utf8");
      const stripped = stripTypeScriptTypes(tsSource, { mode: "strip" });

      assert.equal(
        /\bfrom\s+["']node:/.test(stripped),
        false,
        `${fileName} must not import any node: built-in`,
      );
      assert.equal(
        /\b(?:innerHTML|outerHTML)\b|\bdocument\.write(?:ln)?\b/.test(stripped),
        false,
        `${fileName} must not reference unsafe DOM sinks`,
      );
      // Ensure stripped JS has no dangling type-only runtime imports
      assert.equal(
        /\bimport\s+[^;]*\btype\b/.test(stripped),
        false,
        `${fileName} stripped output should have zero leftover type-only imports`,
      );
    }
  });
});

describe("R2 WCAG contrast math (contrast.ts)", () => {
  it("parses hex, rgb/rgba, hsl/hsla, named colors, and resolves CSS custom properties", () => {
    const vars = new Map<string, string>([
      ["--fg-base", "#111113"],
      ["--fg-alias", "var(--fg-base)"],
      ["--accent", "hsl(210, 100%, 40%)"],
    ]);

    assert.equal(resolveCssVars("var(--fg-alias)", vars), "#111113");
    assert.equal(resolveCssVars("var(--missing, #222222)", vars), "#222222");

    assert.deepEqual(parseCssColor("#777"), { r: 119, g: 119, b: 119, a: 1 });
    assert.deepEqual(parseCssColor("#111113"), { r: 17, g: 17, b: 19, a: 1 });
    const alphaHex = parseCssColor("#00000080");
    assert.ok(alphaHex && Math.abs(alphaHex.a - 128 / 255) < 0.005);

    assert.deepEqual(parseCssColor("rgb(255, 128, 0)"), { r: 255, g: 128, b: 0, a: 1 });
    assert.deepEqual(parseCssColor("rgb(0 0 0 / 50%)"), { r: 0, g: 0, b: 0, a: 0.5 });
    assert.deepEqual(parseCssColor("rgba(10, 20, 30, 0.25)"), { r: 10, g: 20, b: 30, a: 0.25 });

    const hslRed = parseCssColor("hsl(0, 100%, 50%)");
    assert.deepEqual(hslRed, { r: 255, g: 0, b: 0, a: 1 });
    const hslaBlue = parseCssColor("hsla(240deg 100% 50% / 0.5)");
    assert.deepEqual(hslaBlue, { r: 0, g: 0, b: 255, a: 0.5 });

    assert.deepEqual(parseCssColor("rebeccapurple"), { r: 102, g: 51, b: 153, a: 1 });
    assert.deepEqual(parseCssColor("transparent"), { r: 0, g: 0, b: 0, a: 0 });
    assert.deepEqual(parseCssColor("var(--fg-alias)", vars), { r: 17, g: 17, b: 19, a: 1 });
    assert.ok(parseCssColor("var(--accent)", vars) !== null);
  });

  it("computes sRGB luminance, alpha compositing, and AA/AAA normal vs large text thresholds", () => {
    const black = { r: 0, g: 0, b: 0, a: 1 };
    const white = { r: 255, g: 255, b: 255, a: 1 };
    const gray777 = { r: 119, g: 119, b: 119, a: 1 };
    const halfBlack = { r: 0, g: 0, b: 0, a: 0.5 };

    assert.ok(Math.abs(contrastRatio(black, white) - 21) < 0.01);
    const ratio777 = contrastRatio(gray777, white);
    assert.ok(ratio777 > 4.4 && ratio777 < 4.5, `Expected #777 on #fff ~4.48:1, got ${ratio777}`);

    const composited = compositeOver(halfBlack, white);
    assert.deepEqual(composited, { r: 128, g: 128, b: 128, a: 1 });
    const halfRatio = contrastRatio(halfBlack, white);
    assert.ok(halfRatio > 3.8 && halfRatio < 4.1, `Expected ~3.95:1, got ${halfRatio}`);

    assert.equal(isLargeText(24, 400), true);
    assert.equal(isLargeText(18.66, 700), true);
    assert.equal(isLargeText(18.66, 400), false);
    assert.equal(isLargeText(16, 700), false);

    assert.equal(requiredTextContrast("AA", false), 4.5);
    assert.equal(requiredTextContrast("AA", true), 3.0);
    assert.equal(requiredTextContrast("AAA", false), 7.0);
    assert.equal(requiredTextContrast("AAA", true), 4.5);
  });
});

describe("R2 all 22 WCAG rules: static & rendered true positives and false-positive guards", () => {
  it("triggers all 22 WCAG rules across static HTML/JSX/CSS and Mode A rendered checks", () => {
    // 1. HTML document triggering DOM + inline CSS + viewport + heading + landmark + table + ARIA + contrast + target-size + AAA reduced-motion rules
    const badHtml = [
      `<!doctype html>`,
      `<html>`,
      `<head>`,
      `  <meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no, maximum-scale=1">`,
      `  <style>`,
      `    @keyframes pulse { from { opacity: 0.4; } to { opacity: 1; } }`,
      `    body { font-size: 16px; }`,
      `    .tiny-copy { font-size: 8px; }`,
      `    .clipped-text { height: 14px; overflow: hidden; }`,
      `    button:focus { outline: none; }`,
      `    .mini-btn { width: 16px; height: 16px; }`,
      `    .low-contrast { color: #999999; background-color: #ffffff; }`,
      `    .faint-input { border: 1px solid #e5e5e5; background-color: #ffffff; }`,
      `  </style>`,
      `</head>`,
      `<body>`,
      `  <nav aria-label="Primary"><a href="/a">A</a></nav>`,
      `  <nav><a href="/b">B</a></nav>`,
      `  <nav><a href="/c">C</a></nav>`,
      `  <h1>Main Title</h1>`,
      `  <h3>Skipped Heading</h3>`,
      `  <h2></h2>`,
      `  <img src="/hero.jpg">`,
      `  <img src="/photo.jpg" alt="IMG_2048.jpg">`,
      `  <svg viewBox="0 0 16 16"><path d="M0 0h16v16z"></path></svg>`,
      `  <video src="/promo.mp4" autoplay></video>`,
      `  <audio src="/jingle.mp3" autoplay></audio>`,
      `  <div onclick="openModal()">Trigger</div>`,
      `  <button tabindex="2">Second</button>`,
      `  <button class="mini-btn"></button>`,
      `  <a href="/info">click here</a>`,
      `  <input type="text" placeholder="Full name">`,
      `  <label for="email-input">Email</label>`,
      `  <input id="email-input" type="email" class="faint-input">`,
      `  <p class="low-contrast">Hard to read</p>`,
      `  <p class="tiny-copy">Too small</p>`,
      `  <div role="foobar" aria-bogus="true" aria-describedby="nonexistent-id">Bad ARIA</div>`,
      `  <div role="checkbox" tabindex="0">Missing checked</div>`,
      `  <div aria-hidden="true"><button type="button">Trapped</button></div>`,
      `  <span id="dup-node">First</span>`,
      `  <span id="dup-node">Second</span>`,
      `  <table><tr><td>No header</td></tr></table>`,
      `</body>`,
      `</html>`,
    ].join("\n");

    const staticHtmlFindings = analyzeStaticSource("pages/bad.html", badHtml, { level: "AAA" });
    const renderedHtmlFindings = analyzeRenderedDocument("pages/bad.html", badHtml, [], {
      level: "AAA",
      viewport: "desktop",
    }).findings;

    // Also test JSX static syntax (onClick without onKeyDown, <a> without href)
    const badJsx = [
      `export function BadWidget() {`,
      `  return (`,
      `    <div>`,
      `      <div onClick={() => console.log("hi")}>Click div</div>`,
      `      <a onClick={() => console.log("link")}>Href-less link</a>`,
      `    </div>`,
      `  );`,
      `}`,
    ].join("\n");
    const staticJsxFindings = analyzeStaticSource("src/BadWidget.tsx", badJsx, { level: "AAA" });

    // Standalone CSS check for clipped-text and CSS contrast
    const badCss = [
      `.clipped { height: 12px; overflow: hidden; }`,
      `.low { color: #aaaaaa; background: #ffffff; }`,
      `button:focus { outline: 0; }`,
      `@keyframes spin { to { transform: rotate(360deg); } }`,
    ].join("\n");
    const staticCssFindings = analyzeStaticSource("src/bad.css", badCss, { level: "AAA" });

    const triggeredIds = new Set<string>([
      ...staticHtmlFindings.map((f) => f.ruleId),
      ...renderedHtmlFindings.map((f) => f.ruleId),
      ...staticJsxFindings.map((f) => f.ruleId),
      ...staticCssFindings.map((f) => f.ruleId),
    ]);

    for (const rule of WCAG_RULES) {
      assert.ok(
        triggeredIds.has(rule.ruleId),
        `Expected WCAG rule ${rule.ruleId} to trigger in true-positive suite; got [${Array.from(triggeredIds).join(", ")}]`,
      );
    }
    assert.equal(triggeredIds.size, 22);
  });

  it("enforces false-positive guards (JSX syntax, hidden subtrees, enclosing labels, inline prose links, sprites, :focus-visible)", () => {
    const cleanJsx = [
      `import { useId } from "react";`,
      `export function AccessibleForm({ dynamicLabel }: { dynamicLabel: string }) {`,
      `  const emailId = useId();`,
      `  return (`,
      `    <div>`,
      `      <label htmlFor={emailId}>Work email</label>`,
      `      <input id={emailId} type="email" autoComplete="email" />`,
      `      <div id={dynamicLabel} role="button" tabIndex={0} onClick={() => {}} onKeyDown={() => {}}>`,
      `        Custom Button`,
      `      </div>`,
      `      <svg className="sprite" aria-hidden="true">`,
      `        <defs><symbol id="check-icon"><path d="M0 0" /></symbol></defs>`,
      `      </svg>`,
      `      <svg aria-hidden="true">`,
      `        <defs><symbol id="check-icon"><path d="M0 0" /></symbol></defs>`,
      `      </svg>`,
      `    </div>`,
      `  );`,
      `}`,
    ].join("\n");

    const jsxFindings = analyzeStaticSource("src/AccessibleForm.tsx", cleanJsx, { level: "AAA" });
    assert.equal(
      jsxFindings.length,
      0,
      `Expected 0 findings on clean JSX, got: ${JSON.stringify(jsxFindings, null, 2)}`,
    );

    const cleanCss = [
      `button:focus { outline: none; }`,
      `button:focus-visible { outline: 3px solid #003399; }`,
    ].join("\n");
    const cssFocusFindings = analyzeStaticSource("src/focus-clean.css", cleanCss, { level: "AAA" });
    assert.equal(
      cssFocusFindings.length,
      0,
      `Expected 0 findings when :focus { outline: none } is paired with :focus-visible ring in CSS, got: ${JSON.stringify(cssFocusFindings, null, 2)}`,
    );

    const renderedFocusHtml = [
      `<!doctype html><html lang="en"><head><title>Focus Test</title>`,
      `<style>button:focus { outline: none; } button:focus-visible { outline: 3px solid #003399; }</style>`,
      `</head><body><main id="m"><h1>Focus</h1><button type="button">Action</button></main></body></html>`,
    ].join("\n");
    const renderedFocusRes = analyzeRenderedDocument("pages/focus.html", renderedFocusHtml, [], {
      level: "AA",
      viewport: "desktop",
    });
    assert.equal(
      renderedFocusRes.findings.length,
      0,
      `Expected 0 findings when :focus { outline: none } is paired with :focus-visible ring in rendered HTML, got: ${JSON.stringify(renderedFocusRes.findings, null, 2)}`,
    );

    const compliantAaaHtml = [
      `<!doctype html>`,
      `<html lang="en">`,
      `<head>`,
      `  <meta charset="utf-8">`,
      `  <meta name="viewport" content="width=device-width, initial-scale=1">`,
      `  <title>Compliant AAA Experience</title>`,
      `  <style>`,
      `    body { color: #000000; background-color: #ffffff; font-size: 16px; }`,
      `    .skip-link { position: absolute; left: 8px; top: 8px; padding: 8px 12px; }`,
      `    .hidden-panel { display: none; }`,
      `    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); }`,
      `    .check-wrap { display: inline-flex; min-width: 120px; min-height: 36px; align-items: center; }`,
      `    .check-input { width: 15px; height: 15px; border: 1px solid #333333; background-color: #ffffff; }`,
      `    .inline-link { color: #003399; }`,
      `    button { min-width: 44px; min-height: 44px; color: #000000; background-color: #ffffff; border: 1px solid #111111; }`,
      `    button:focus-visible { outline: 3px solid #003399; }`,
      `    @keyframes fade { from { opacity: 0.9; } to { opacity: 1; } }`,
      `    @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }`,
      `  </style>`,
      `</head>`,
      `<body>`,
      `  <a href="#main-content" class="skip-link">Skip to main content</a>`,
      `  <nav aria-label="Main navigation"><a href="/docs" class="inline-link">Documentation</a></nav>`,
      `  <main id="main-content">`,
      `    <h1>Accessible Platform</h1>`,
      `    <p>Explore our <a href="/guides" class="inline-link">engineering guides</a> in inline prose.</p>`,
      `    <img src="/diagram.svg" alt="Composable architecture diagram" width="600" height="300">`,
      `    <img src="/divider.svg" alt="">`,
      `    <svg role="img" aria-label="Verified badge"><title>Verified badge</title><circle cx="8" cy="8" r="8"/></svg>`,
      `    <video src="/ambient.mp4" autoplay muted loop aria-hidden="true"></video>`,
      `    <form>`,
      `      <label for="user-email">Email address</label>`,
      `      <input id="user-email" type="email" autocomplete="email" style="border: 1px solid #333333; background-color: #ffffff;">`,
      `      <label class="check-wrap">`,
      `        <input type="checkbox" class="check-input"> Subscribe to updates`,
      `      </label>`,
      `      <button type="submit">Save preferences</button>`,
      `    </form>`,
      `    <table>`,
      `      <thead><tr><th scope="col">Feature</th><th scope="col">Status</th></tr></thead>`,
      `      <tbody><tr><td>WCAG 2.2</td><td>Supported</td></tr></tbody>`,
      `    </table>`,
      `    <!-- Hidden subtrees must be skipped -->`,
      `    <div class="hidden-panel" aria-hidden="true">`,
      `      <button type="button"></button>`,
      `      <p style="color: #cccccc; background-color: #ffffff;">Hidden low contrast</p>`,
      `    </div>`,
      `    <div hidden>`,
      `      <a href="/hidden"></a>`,
      `    </div>`,
      `    <div inert>`,
      `      <input type="text">`,
      `    </div>`,
      `    <span class="sr-only" style="color: #dddddd; background-color: #ffffff;">Screen reader note</span>`,
      `  </main>`,
      `</body>`,
      `</html>`,
    ].join("\n");

    const staticAaa = analyzeStaticSource("pages/compliant.html", compliantAaaHtml, { level: "AAA" });
    assert.equal(
      staticAaa.length,
      0,
      `Expected 0 static AAA findings on compliant fixture, got: ${JSON.stringify(staticAaa, null, 2)}`,
    );

    const renderedAaa = analyzeRenderedDocument("pages/compliant.html", compliantAaaHtml, [], {
      level: "AAA",
      viewport: "desktop",
    });
    assert.equal(
      renderedAaa.findings.length,
      0,
      `Expected 0 rendered AAA findings on compliant fixture, got: ${JSON.stringify(renderedAaa.findings, null, 2)}`,
    );
  });
});

describe("R2 rendered evaluation (Mode A CSSOM, ephemeral 127.0.0.1 HTTP, Mode B CDP)", () => {
  it("resolves root-relative /styles.css and CSS custom properties in Mode A directory scans", async () => {
    const tmpDir = makeTempDir("mdg-wcag-modea-");
    try {
      writeFixture(
        tmpDir,
        "styles.css",
        [
          `:root { --muted-ink: #9e9e9e; --surface: #ffffff; }`,
          `.card-copy { color: var(--muted-ink); background-color: var(--surface); }`,
          `.tiny-action { width: 18px; height: 18px; }`,
        ].join("\n"),
      );
      writeFixture(
        tmpDir,
        "sub/index.html",
        [
          `<!doctype html>`,
          `<html lang="en">`,
          `<head>`,
          `  <meta charset="utf-8">`,
          `  <title>Root Stylesheet Test</title>`,
          `  <link rel="stylesheet" href="/styles.css">`,
          `</head>`,
          `<body>`,
          `  <main>`,
          `    <h1>Root CSS Test</h1>`,
          `    <p class="card-copy">Insufficient contrast via root custom property</p>`,
          `    <button type="button" class="tiny-action">Go</button>`,
          `  </main>`,
          `</body>`,
          `</html>`,
        ].join("\n"),
      );

      const res = await scanWcagTargets({
        targets: [tmpDir],
        cwd: tmpDir,
        mode: "rendered",
        browser: false,
        level: "AA",
        viewports: ["desktop"],
      });

      const rules = new Set(res.findings.map((f) => f.ruleId));
      assert.equal(res.browserUsed, false);
      assert.equal(res.renderedTargetCount, 1);
      assert.ok(rules.has("wcag-color-contrast"), "Expected CSS var contrast finding from /styles.css");
      assert.ok(rules.has("wcag-target-size-minimum"), "Expected target size finding from /styles.css");
      for (const f of res.findings) {
        assert.equal(f.file.includes("\\"), false);
        assert.equal(f.sourceMode, "rendered");
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("audits ephemeral 127.0.0.1 HTTP URLs with --mode rendered and handles Windows drive-letter isHttpUrl", async () => {
    assert.equal(isHttpUrl("C:\\github\\site\\index.html"), false);
    assert.equal(isHttpUrl("D:/docs/index.html"), false);
    assert.equal(isHttpUrl("http://127.0.0.1:8080/page.html"), true);
    assert.equal(isHttpUrl("https://example.com/"), true);

    const server = http.createServer((req, res) => {
      if (req.url === "/good.html") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(
          `<!doctype html><html lang="en"><head><title>Good Page</title></head><body><a href="#main">Skip</a><main id="main"><h1>Accessible</h1><p style="color:#111111;background:#ffffff;">Clean contrast</p></main></body></html>`,
        );
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        `<!doctype html><html><head></head><body><img src="/x.png"><button></button></body></html>`,
      );
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address();
    assert.ok(addr && typeof addr !== "string");

    try {
      const goodUrl = `http://127.0.0.1:${addr.port}/good.html`;
      const badUrl = `http://127.0.0.1:${addr.port}/bad.html`;

      const goodScan = await scanWcagTargets({
        targets: [goodUrl],
        mode: "rendered",
        browser: false,
        level: "AA",
        viewports: ["desktop"],
      });
      assert.equal(goodScan.totalFindings, 0, `Expected 0 findings on ${goodUrl}, got ${JSON.stringify(goodScan.findings)}`);

      const badScan = await scanWcagTargets({
        targets: [badUrl],
        mode: "rendered",
        browser: false,
        level: "AA",
        viewports: ["desktop"],
      });
      const badRules = new Set(badScan.findings.map((f) => f.ruleId));
      assert.ok(badRules.has("wcag-document-title-lang"));
      assert.ok(badRules.has("wcag-img-alt"));
      assert.ok(badRules.has("wcag-link-button-name"));
      assert.ok(badRules.has("wcag-landmarks-and-regions"));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("tests Mode B CDP browser evaluation when available and falls back gracefully when unavailable", async () => {
    const tmpDir = makeTempDir("mdg-wcag-cdp-");
    const prevMdgBrowser = process.env.MDG_BROWSER_PATH;
    const prevChromePath = process.env.CHROME_PATH;
    try {
      const htmlPath = writeFixture(
        tmpDir,
        "overflow.html",
        [
          `<!doctype html>`,
          `<html lang="en">`,
          `<head>`,
          `  <meta charset="utf-8">`,
          `  <meta name="viewport" content="width=device-width, initial-scale=1">`,
          `  <title>Viewport Test</title>`,
          `  <style>`,
          `    body { margin: 0; color: #111111; background: #ffffff; }`,
          `    .wide-box { width: 1500px; background: #ffffff; color: #111111; }`,
          `    .small-btn { width: 16px; height: 16px; padding: 0; border: 1px solid #111111; background: #ffffff; color: #111111; }`,
          `  </style>`,
          `</head>`,
          `<body>`,
          `  <main>`,
          `    <h1>Overflow &amp; Target Size</h1>`,
          `    <div class="wide-box">1500px wide block causes horizontal overflow</div>`,
          `    <button type="button" class="small-btn">X</button>`,
          `  </main>`,
          `</body>`,
          `</html>`,
        ].join("\n"),
      );

      // 1. Graceful fallback when MDG_BROWSER_PATH points to a non-executable dummy file
      const fakeBin = writeFixture(tmpDir, "fake-browser.txt", "not-an-executable");
      process.env.MDG_BROWSER_PATH = fakeBin;
      assert.equal(discoverBrowserBinary(), fakeBin);

      const fallbackRes = await scanWcagTargets({
        targets: [htmlPath],
        cwd: tmpDir,
        mode: "rendered",
        browser: true,
        level: "AA",
        viewports: ["desktop", "mobile"],
      });
      assert.equal(fallbackRes.browserUsed, false);
      assert.match(fallbackRes.note, /fell back cleanly to Mode A/i);
      assert.ok(fallbackRes.findings.some((f) => f.ruleId === "wcag-target-size-minimum"));

      // 2. Restore env and run live Mode B CDP across desktop & mobile if Chrome/Edge exists
      if (prevMdgBrowser === undefined) delete process.env.MDG_BROWSER_PATH;
      else process.env.MDG_BROWSER_PATH = prevMdgBrowser;
      if (prevChromePath === undefined) delete process.env.CHROME_PATH;
      else process.env.CHROME_PATH = prevChromePath;

      const realBrowser = discoverBrowserBinary();
      if (realBrowser) {
        const cdpRes = await evaluateModeBCdp({
          targetLabel: "overflow.html",
          htmlFileAbs: htmlPath,
          siteRootAbs: tmpDir,
          level: "AA",
          viewports: ["desktop", "mobile"],
          timeoutMs: 15_000,
        });
        if (cdpRes.available) {
          assert.deepEqual(cdpRes.usedViewports, ["desktop", "mobile"]);
          assert.ok(
            cdpRes.findings.some((f) => f.ruleId === "wcag-text-spacing-zoom"),
            "Expected horizontal overflow finding in Mode B CDP",
          );
          assert.ok(
            cdpRes.findings.some((f) => f.ruleId === "wcag-target-size-minimum"),
            "Expected target size finding in Mode B CDP",
          );
        }
      }
    } finally {
      if (prevMdgBrowser === undefined) delete process.env.MDG_BROWSER_PATH;
      else process.env.MDG_BROWSER_PATH = prevMdgBrowser;
      if (prevChromePath === undefined) delete process.env.CHROME_PATH;
      else process.env.CHROME_PATH = prevChromePath;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("R2 WCAG CLI, --level filtering, Markdown, and SARIF 2.1.0", () => {
  it("supports --help, --mode, --level, --viewport, --format, --output, --fail-on-findings, and SARIF 2.1.0", async () => {
    const tmpDir = makeTempDir("mdg-wcag-cli-");
    try {
      const helpRes = await runWcagScanCli(["--help"]);
      assert.equal(helpRes.exitCode, 0);
      assert.match(helpRes.stdout, /modern-dx-guidance wcag-scan/);
      assert.match(helpRes.stdout, /Siteimprove-style Frontier WCAG 2\.2 Accessibility & Digital Quality Scanner/);
      assert.match(helpRes.stdout, /POUR breakdown/);
      assert.match(helpRes.stdout, /--level/);
      assert.match(helpRes.stdout, /--viewport/);

      // Fixture containing Level A (missing alt), Level AA (low contrast), and Level AAA (un-guarded @keyframes)
      writeFixture(
        tmpDir,
        "sample.html",
        [
          `<!doctype html>`,
          `<html lang="en">`,
          `<head>`,
          `  <title>Level Filter Test</title>`,
          `  <style>`,
          `    @keyframes slide { from { opacity: 0.5; } to { opacity: 1; } }`,
          `    .muted { color: #999999; background-color: #ffffff; }`,
          `  </style>`,
          `</head>`,
          `<body>`,
          `  <main>`,
          `    <h1>Sample</h1>`,
          `    <img src="/logo.png">`,
          `    <p class="muted">Low contrast</p>`,
          `  </main>`,
          `</body>`,
          `</html>`,
        ].join("\n"),
      );

      // Level A: only Level A rules (wcag-img-alt), excludes AA & AAA
      const lvlARes = await runWcagScanCli([
        tmpDir,
        "--mode",
        "static",
        "--level",
        "a",
        "--no-browser",
        "--json",
      ]);
      assert.equal(lvlARes.exitCode, 0, lvlARes.stderr);
      const lvlAJson = JSON.parse(lvlARes.stdout) as {
        level: string;
        findings: Array<{ ruleId: string; level: string }>;
      };
      assert.equal(lvlAJson.level, "A");
      assert.ok(lvlAJson.findings.some((f) => f.ruleId === "wcag-img-alt"));
      assert.equal(lvlAJson.findings.some((f) => f.ruleId === "wcag-color-contrast"), false);
      assert.equal(lvlAJson.findings.some((f) => f.ruleId === "wcag-reduced-motion-guard"), false);

      // Level AA: includes A + AA, excludes AAA
      const lvlAaRes = await runWcagScanCli([
        tmpDir,
        "--mode=rendered",
        "--level=aa",
        "--viewport=desktop",
        "--no-browser",
        "--json",
      ]);
      assert.equal(lvlAaRes.exitCode, 0);
      const lvlAaJson = JSON.parse(lvlAaRes.stdout) as {
        level: string;
        viewports: string[];
        findings: Array<{ ruleId: string }>;
      };
      assert.equal(lvlAaJson.level, "AA");
      assert.deepEqual(lvlAaJson.viewports, ["desktop"]);
      assert.ok(lvlAaJson.findings.some((f) => f.ruleId === "wcag-color-contrast"));
      assert.equal(lvlAaJson.findings.some((f) => f.ruleId === "wcag-reduced-motion-guard"), false);

      // Level AAA: includes A + AA + AAA
      const lvlAaaRes = await runWcagScanCli([
        tmpDir,
        "--mode",
        "all",
        "--level",
        "aaa",
        "--viewport",
        "both",
        "--no-browser",
        "--json",
      ]);
      assert.equal(lvlAaaRes.exitCode, 0);
      const lvlAaaJson = JSON.parse(lvlAaaRes.stdout) as {
        level: string;
        viewports: string[];
        findings: Array<{ ruleId: string }>;
      };
      assert.equal(lvlAaaJson.level, "AAA");
      assert.deepEqual(lvlAaaJson.viewports, ["desktop", "mobile"]);
      assert.ok(lvlAaaJson.findings.some((f) => f.ruleId === "wcag-reduced-motion-guard"));

      // Markdown & SARIF 2.1.0 with --output and --fail-on-findings
      const sarifOut = path.join(tmpDir, "reports", "wcag.sarif");
      const sarifCli = await runWcagScanCli([
        tmpDir,
        "--no-browser",
        "--level",
        "aaa",
        "--format",
        "sarif",
        "--output",
        sarifOut,
        "--fail-on-findings",
      ]);
      assert.equal(sarifCli.exitCode, 1, "--fail-on-findings must exit 1 when findings > 0");
      assert.match(sarifCli.stdout, /Wrote sarif report to/);
      const sarif = JSON.parse(fs.readFileSync(sarifOut, "utf8")) as {
        $schema: string;
        version: string;
        runs: Array<{
          tool: { driver: { name: string; rules: Array<{ id: string }> } };
          results: Array<{
            ruleId: string;
            ruleIndex: number;
            partialFingerprints: { primaryLocationLineHash: string };
            locations: Array<{ physicalLocation: { artifactLocation: { uri: string } } }>;
          }>;
        }>;
      };
      assert.equal(sarif.$schema, "https://json.schemastore.org/sarif-2.1.0.json");
      assert.equal(sarif.version, "2.1.0");
      assert.equal(sarif.runs[0].tool.driver.name, "modern-dx-guidance-wcag-scan");
      assert.equal(sarif.runs[0].tool.driver.rules.length, 22);
      assert.ok(sarif.runs[0].results.length >= 3);
      for (const r of sarif.runs[0].results) {
        assert.equal(sarif.runs[0].tool.driver.rules[r.ruleIndex]?.id, r.ruleId);
        assert.match(r.partialFingerprints.primaryLocationLineHash, /^[0-9a-f]{16}$/);
        assert.equal(
          toPosixPath(r.locations[0].physicalLocation.artifactLocation.uri),
          r.locations[0].physicalLocation.artifactLocation.uri,
        );
      }

      const mdCli = await runWcagScanCli([tmpDir, "--no-browser", "--format", "markdown"]);
      assert.equal(mdCli.exitCode, 0);
      assert.match(mdCli.stdout, /^## Modern DX Guidance — Frontier WCAG 2\.2 Accessibility Audit \(Siteimprove-Style\)/m);
      assert.match(mdCli.stdout, /Accessibility & Quality Score:/);
      assert.match(mdCli.stdout, /Total POUR Findings:/);
      assert.match(mdCli.stdout, /### Summary by WCAG Principle/);

      const textCli = await runWcagScanCli([tmpDir, "--no-browser"]);
      assert.equal(textCli.exitCode, 0);
      assert.match(textCli.stdout, /Siteimprove-style Frontier WCAG 2\.2 Accessibility & Digital Quality scan/);
      assert.match(textCli.stdout, /Accessibility & Quality Score: \d+\/100/);
      assert.match(textCli.stdout, /POUR breakdown/);

      const scanDirect = await scanWcagTargets({ targets: [tmpDir], cwd: tmpDir, browser: false });
      assert.ok(scanDirect.score >= 0 && scanDirect.score <= 100);
      assert.match(formatWcagMarkdownReport(scanDirect), /Conformance Target:\*\* WCAG 2\.2 Level AA/);
      const sarifDirect = JSON.parse(formatWcagSarifReport(scanDirect, "1.0.0")) as { version: string };
      assert.equal(sarifDirect.version, "2.1.0");

      // Invalid flags -> exitCode 1
      assert.equal((await runWcagScanCli([tmpDir, "--mode", "invalid"])).exitCode, 1);
      assert.equal((await runWcagScanCli([tmpDir, "--level", "aaaa"])).exitCode, 1);
      assert.equal((await runWcagScanCli([tmpDir, "--viewport", "tablet"])).exitCode, 1);
      assert.equal((await runWcagScanCli([tmpDir, "--format", "xml"])).exitCode, 1);
      assert.equal((await runWcagScanCli([tmpDir, "--json", "--format", "sarif"])).exitCode, 1);
      assert.equal((await runWcagScanCli([tmpDir, "--output", tmpDir])).exitCode, 1);
      assert.equal((await runWcagScanCli(["http://127.0.0.1:1/x", "--mode", "static"])).exitCode, 1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("flags Siteimprove-style broken/placeholder links while allowing valid anchors and role=button", () => {
    const brokenLinksHtml = [
      `<!doctype html>`,
      `<html lang="en">`,
      `<head><title>Link QA</title></head>`,
      `<body>`,
      `  <a href="#main-content">Skip to main content</a>`,
      `  <main id="main-content">`,
      `    <h1>Link Quality</h1>`,
      `    <a href="#">Hash only</a>`,
      `    <a href="">Empty href</a>`,
      `    <a href="javascript:void(0)">Void link</a>`,
      `    <a href="#" role="button">Modal trigger</a>`,
      `    <a href="/docs">Documentation</a>`,
      `  </main>`,
      `</body>`,
      `</html>`,
    ].join("\n");

    const findings = analyzeStaticSource("pages/links.html", brokenLinksHtml, { level: "AA" });
    const linkFindings = findings.filter((f) => f.ruleId === "wcag-link-button-name");
    assert.equal(linkFindings.length, 3, `Expected 3 broken-link findings, got: ${JSON.stringify(linkFindings)}`);
    assert.ok(linkFindings.every((f) => /Broken or placeholder link target/i.test(f.detail ?? "")));
  });

  it("audits docs/index.html cleanly under Mode A and verifies docs/*.js safety & iframe sandbox", async () => {
    const docsHtmlPath = path.join(REPO_ROOT, "docs", "index.html");
    const docsAudit = await runWcagScanCli([
      docsHtmlPath,
      "--mode",
      "rendered",
      "--level",
      "aa",
      "--no-browser",
      "--json",
    ]);
    assert.equal(docsAudit.exitCode, 0, docsAudit.stderr);
    const parsedAudit = JSON.parse(docsAudit.stdout) as {
      errorCount: number;
      warningCount: number;
      totalFindings: number;
      score: number;
      findings: Array<{ ruleId: string; severity: string; detail?: string }>;
    };
    assert.equal(
      parsedAudit.errorCount,
      0,
      `docs/index.html must have 0 AA errors, got: ${JSON.stringify(parsedAudit.findings, null, 2)}`,
    );
    assert.equal(
      parsedAudit.warningCount,
      0,
      `docs/index.html must have 0 AA warnings, got: ${JSON.stringify(parsedAudit.findings, null, 2)}`,
    );

    const docsDir = path.join(REPO_ROOT, "docs");
    const jsFiles = fs.readdirSync(docsDir).filter((f) => f.endsWith(".js"));
    assert.ok(jsFiles.includes("wcag-studio.js"));
    for (const jsFile of jsFiles) {
      const src = fs.readFileSync(path.join(docsDir, jsFile), "utf8");
      assert.equal(
        /(?:from\s+|import\s*\(?\s*)["']\.[^"']+\.ts["']/.test(src),
        false,
        `docs/${jsFile} must have zero unrewritten .ts imports`,
      );
      if (jsFile !== "legacy-rules.js" && jsFile !== "security-siteimprove-rules.js") {
        assert.equal(
          /\b(?:innerHTML|outerHTML)\b|\bdocument\.write(?:ln)?\b/.test(src),
          false,
          `docs/${jsFile} must have zero innerHTML/outerHTML/document.write sinks`,
        );
      }
    }

    const wcagStudioJs = fs.readFileSync(path.join(docsDir, "wcag-studio.js"), "utf8");
    const wcagStudioNoComments = wcagStudioJs
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    assert.match(wcagStudioNoComments, /sandbox:\s*["']allow-same-origin["']/);
    assert.equal(
      /\ballow-scripts\b/.test(wcagStudioNoComments),
      false,
      "docs/wcag-studio.js iframe sandbox must not enable allow-scripts",
    );
  });
});
