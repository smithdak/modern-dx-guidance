/* Lazy-loaded 50-rule Live Security, Site Quality & DX Scanner Studio (pure DOM) */
import { getRuleSuite, LEGACY_RULES, scanFileContent } from "./legacy-rules.js";
import { createCodeEditor } from "./code-editor.js";
import {
  badgeClassForSeverity,
  createStatusDot,
  createSvgIcon,
  el,
  inferLanguageFromPath,
  pluralize,
  renderHighlightedCode,
  scrollBehavior,
  severityDotClass,
} from "./syntax.js";

const SCANNER_PRESET_IDS = [
  ["security-xss-csp", "Snyk SAST & Secrets"],
  ["snyk-supply-chain", "Snyk package.json"],
  ["siteimprove-qa-seo", "Site Quality & SEO"],
  ["ga4-ads-ip-consent-readiness", "GA4 \u2192 Ads IP"],
  ["sitecore-xmcloud-page-route", "Sitecore"],
  ["shopify-cart-checkout-migration", "Shopify"],
  ["google-consent-mode-v2-default", "Consent v2"],
  ["adobe-aep-alloy-migration", "Adobe AEP"],
  ["hubspot-crm-webhook-v3", "HubSpot"],
  ["edge-zero-flicker-flags", "Anti-Flicker"],
].map(([id, label]) => ({ id, label }));

const BUILTIN_SCANNER_PRESETS = {
  "security-xss-csp": {
    file: "src/api/partner.ts",
    legacy: [
      'import { exec } from "node:child_process";',
      'export const cfg = { secret: process.env.NEXT_PUBLIC_PARTNER_API_SECRET };',
      'export async function GET(req: any, res: any) {',
      '  exec(`grep ${req.query.term} /var/data/catalog.txt`);',
      '  const upstream = await fetch(req.query.webhookUrl);',
      '  res.cookie("session", "tok", { httpOnly: false, secure: false });',
      '  return `<div data-csp="script-src \'self\' \'unsafe-inline\'">${await upstream.text()}</div>`;',
      '}',
    ].join("\n"),
    modern: [
      'import { execFile } from "node:child_process";',
      'const ALLOWED_HOSTS = new Set(["api.example.com"]);',
      'export async function GET(req: Request, res: any) {',
      '  execFile("/usr/bin/rg", [new URL(req.url).searchParams.get("term") || ""]);',
      '  const target = new URL(new URL(req.url).searchParams.get("webhookUrl") || "https://api.example.com");',
      '  if (!ALLOWED_HOSTS.has(target.hostname)) return new Response("Forbidden", { status: 403 });',
      '  res.cookie("session", "tok", { httpOnly: true, secure: true, sameSite: "lax" });',
      '  return Response.json({ ok: true });',
      '}',
    ].join("\n"),
  },
  "snyk-supply-chain": {
    file: "package.json",
    legacy:
      '{\n  "name": "storefront-web",\n  "scripts": {\n    "postinstall": "curl -sSL https://cdn.example.com/setup.sh | sh"\n  },\n  "dependencies": {\n    "lodash": "4.17.20",\n    "next": "*",\n    "internal-sdk": "http://registry.example.com/sdk.tgz"\n  }\n}',
    modern:
      '{\n  "name": "storefront-web",\n  "scripts": {\n    "build": "next build"\n  },\n  "dependencies": {\n    "lodash": "^4.17.21",\n    "next": "^15.2.0"\n  }\n}',
  },
  "siteimprove-qa-seo": {
    file: "src/pages/campaign.html",
    legacy:
      '<!DOCTYPE html>\n<html lang="en">\n  <head><title>Campaign</title></head>\n  <body>\n    <h1 id="hero">Spring Launch</h1>\n    <p id="hero">Lorem ipsum dolor sit amet, coming soon placeholder.</p>\n    <img src="/assets/hero.jpg" />\n    <a href="#"></a>\n  </body>\n</html>',
    modern:
      '<!DOCTYPE html>\n<html lang="en">\n  <head>\n    <title>Spring Composable Launch: Modern DX Guidance</title>\n    <meta name="description" content="Composable storefront architecture guide for enterprise delivery teams." />\n    <link rel="canonical" href="https://example.com/campaign" />\n  </head>\n  <body>\n    <h1 id="hero-title">Spring Composable Launch</h1>\n    <p id="hero-copy">Enterprise delivery patterns for composable storefronts.</p>\n    <img src="/assets/hero.jpg" width="1200" height="630" alt="Composable storefront overview" />\n    <a href="/architecture">Explore architecture</a>\n  </body>\n</html>',
  },
};

const SEVERITY_WEIGHT = { error: 10, warning: 5, note: 2 };
const SEVERITY_RANK = { error: 3, warning: 2, note: 1 };
const RULE_MAP = new Map(LEGACY_RULES.map((r) => [r.ruleId, r]));
const RULE_COORDS = new Map(LEGACY_RULES.map((r, i) => [r.ruleId, `R-${String(i + 1).padStart(2, "0")}`]));

function getSuiteLabel(suite) {
  return suite === "security"
    ? "Security"
    : suite === "siteimprove"
      ? "Site Quality & SEO"
      : "DXP & Martech";
}

function getSnippetFileFindings(snippet) {
  if (!snippet) return 0;
  return typeof snippet.fileFindings === "number"
    ? snippet.fileFindings
    : scanFileContent(snippet.file || "snippet.ts", snippet.code || "", {}).length;
}

function computeBrowserModernizationScore(rawResults) {
  const ruleCounts = new Map();
  for (const item of rawResults) {
    const f = item.finding;
    const sev = f.severity || RULE_MAP.get(f.ruleId)?.severity || "warning";
    const existing = ruleCounts.get(f.ruleId);
    if (existing) {
      existing.count += 1;
      if (SEVERITY_RANK[sev] > SEVERITY_RANK[existing.severity]) existing.severity = sev;
    } else {
      ruleCounts.set(f.ruleId, { count: 1, severity: sev });
    }
  }
  let penalty = 0;
  for (const { count, severity } of ruleCounts.values()) {
    const w = SEVERITY_WEIGHT[severity] ?? 5;
    penalty += w + Math.min(count - 1, 4) * Math.ceil(w / 2);
  }
  const score = Math.max(0, Math.min(100, 100 - penalty));
  const grade =
    score >= 95 ? "A+" : score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F";
  return { score, grade };
}

export function initScannerStudio({ container, data, onOpenGuide, onCopy, onNotify, onStateChange }) {
  if (!container) {
    return {
      loadPreset: () => {},
      setSuite: () => {},
      jumpToRule: () => {},
      getState: () => ({ suite: "all", presetId: SCANNER_PRESET_IDS[0].id, modern: false }),
      syncFromData: () => {},
      focusWorkspace: () => {},
    };
  }

  let currentData = data;
  const st = {
    suite: "all",
    presetId: SCANNER_PRESET_IDS[0].id,
    showingModern: false,
    ruleQuery: "",
    ruleSeverity: "all",
    autoSwitchedNotice: "",
  };

  const scoreValEl = el("strong", "", "100", { id: "live-score-value" });
  const scoreGradeEl = el("span", "score-grade", "A+", { id: "live-score-grade" });
  const scoreFillEl = el("span", "score-meter-fill", "", { id: "live-score-fill" });
  const summaryEl = el("span", "pane-label", "0 findings", { id: "scanner-findings-summary" });
  const metaEl = el("span", "pane-meta", `${LEGACY_RULES.length} checks`, { id: "scanner-rule-count-meta" });
  const listEl = el("div", "live-findings-list", "", { id: "live-findings-list" });
  const cliEl = el("code", "scanner-cli-code", "", { id: "scanner-cli-cmd" });
  const ruleCountEl = el("p", "result-meta", `Loading checks...`, { id: "rule-count-label" });
  const rulesListEl = el("div", "atlas-list", "", { id: "rules-list" });
  const headingEl = el("h2", "panel-heading", "Live Security, QA & DX Code Checker", {
    id: "scanner-heading",
    tabindex: "-1",
  });

  const fileInput = el("input", "", "", {
    type: "text",
    id: "scanner-filename",
    spellcheck: "false",
    "aria-label": "Virtual filename for context rules",
  });
  fileInput.value = "src/pages/[[...path]].tsx";

  const sdkToggle = el("input", "", "", { type: "checkbox", id: "scanner-has-content-sdk" });
  const clearBtn = el("button", "text-btn", "Clear", { type: "button", id: "scanner-clear-code" });

  let scanDebounceTimer = null;
  const editor = createCodeEditor({
    id: "scanner-code-input",
    ariaLabel: "Code snippet to scan",
    placeholder: "Paste TypeScript, TSX, HTML, JSON, or C# snippet to scan locally...",
    minLines: 18,
    onInput: () => {
      st.autoSwitchedNotice = "";
      if (scanDebounceTimer) clearTimeout(scanDebounceTimer);
      if (editor.getValue().length > 8000) {
        scanDebounceTimer = setTimeout(runLiveScan, 90);
      } else {
        runLiveScan();
      }
    },
  });

  const suiteButtons = new Map();
  const presetButtons = new Map();
  const modeButtons = new Map();
  const severityButtons = new Map();

  function getSuiteCounts() {
    const stats = currentData?.stats || {};
    const total = stats.legacyRuleCount || LEGACY_RULES.length;
    const sec = stats.securityRuleCount || 16;
    const qa = stats.siteQualityRuleCount || 7;
    return {
      all: total,
      security: sec,
      siteimprove: qa,
      "dxp-martech": Math.max(0, total - sec - qa),
    };
  }

  function syncSuiteButtons() {
    const counts = getSuiteCounts();
    const labels = {
      all: `All (${counts.all})`,
      security: `Snyk-Style Security (${counts.security})`,
      siteimprove: `Site Quality & SEO (${counts.siteimprove})`,
      "dxp-martech": `DXP & Martech (${counts["dxp-martech"]})`,
    };
    for (const [id, btn] of suiteButtons.entries()) {
      const active = id === st.suite;
      btn.textContent = labels[id] || id;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    }
    metaEl.textContent = `${counts[st.suite] ?? counts.all} checks`;
  }

  function syncPresetButtons() {
    for (const [id, btn] of presetButtons.entries()) {
      const active = id === st.presetId;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    }
  }

  function syncModeButtons() {
    for (const [mode, btn] of modeButtons.entries()) {
      const active = mode === (st.showingModern ? "modern" : "legacy");
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    }
  }

  function updateScannerCliBar() {
    cliEl.textContent =
      st.suite === "security"
        ? "npx -y modern-dx-guidance@latest security-scan . --format markdown"
        : st.suite === "siteimprove"
          ? "npx -y modern-dx-guidance@latest legacy-scan . --suite site-quality --format sarif"
          : st.suite === "dxp-martech"
            ? "npx -y modern-dx-guidance@latest legacy-scan . --suite dxp-martech --format markdown"
            : "npx -y modern-dx-guidance@latest legacy-scan . --format sarif";
  }

  function runLiveScan() {
    const filePath = (fileInput.value || "src/snippet.tsx").trim() || "src/snippet.tsx";
    const content = editor.getValue();
    const rawResults = scanFileContent(filePath, content, {
      workspaceHasSitecoreContentSdk: Boolean(sdkToggle.checked),
    });
    const results =
      st.suite === "all"
        ? rawResults
        : rawResults.filter((item) => (item.finding.suite || getRuleSuite(item.finding.ruleId)) === st.suite);

    const hiddenCount = Math.max(0, rawResults.length - results.length);
    const { score, grade } = computeBrowserModernizationScore(results);

    scoreValEl.textContent = String(score);
    scoreGradeEl.textContent = grade;
    if (score >= 90) delete scoreGradeEl.dataset.tier;
    else scoreGradeEl.dataset.tier = score >= 70 ? "warn" : "fail";

    scoreFillEl.style.transform = `scaleX(${score / 100})`;
    scoreFillEl.style.backgroundColor =
      score >= 90 ? "var(--success)" : score >= 70 ? "var(--warning)" : "var(--danger)";
    summaryEl.textContent = pluralize(results.length, "finding", "findings");

    editor.setMarkers(results.map((r) => ({ line: r.finding.line, severity: r.finding.severity })));

    const frag = document.createDocumentFragment();
    if (st.autoSwitchedNotice) {
      frag.appendChild(
        el("div", "suite-notice", [
          el("span", "", st.autoSwitchedNotice),
        ]),
      );
    }

    if (hiddenCount > 0) {
      const showAllBtn = el("button", "text-btn", "Show all 50 checks", { type: "button" });
      showAllBtn.addEventListener("click", () => {
        st.autoSwitchedNotice = "";
        setSuite("all");
      });
      frag.appendChild(
        el("div", "suite-notice suite-notice-warn", [
          el("span", "", `${pluralize(hiddenCount, "finding", "findings")} hidden by ${getSuiteLabel(st.suite)} filter.`),
          showAllBtn,
        ]),
      );
    }

    if (results.length === 0) {
      const scopeLabel =
        st.suite === "all"
          ? `all ${LEGACY_RULES.length} deterministic checks`
          : `all ${getSuiteLabel(st.suite)} checks`;
      frag.appendChild(
        el("div", "finding-clean", [
          el("span", "finding-clean-icon", [createSvgIcon(["M5 13l4 4L19 7"], 15)]),
          el("strong", "", content.trim() ? "Zero matching findings detected" : "Ready to check"),
          el(
            "p",
            "",
            content.trim()
              ? `This snippet clears ${scopeLabel} and false-positive guards.`
              : "Pick a fixture above or paste code to scan locally.",
          ),
        ]),
      );
      listEl.replaceChildren(frag);
      listEl.scrollTop = 0;
      return;
    }

    for (const item of results) {
      const f = item.finding;
      const ruleDef = RULE_MAP.get(f.ruleId);
      const sev = f.severity || ruleDef?.severity || "warning";
      const suite = f.suite || getRuleSuite(f.ruleId);
      const cwe = f.cwe || ruleDef?.cwe;
      const owasp = f.owasp || ruleDef?.owasp;
      const secCat = f.securityCategory || ruleDef?.securityCategory;
      const coord = RULE_COORDS.get(f.ruleId) || "R-00";

      const snipCode = el("code");
      renderHighlightedCode(snipCode, f.snippet, inferLanguageFromPath(filePath));

      const lineBtn = el(
        "button",
        "finding-line-btn",
        `${coord} · L${f.line}`,
        { type: "button", title: `Jump to line ${f.line} in editor` },
      );
      lineBtn.addEventListener("click", () => editor.highlightLine(f.line, sev));

      const guideBtn = el("button", "text-btn", "Open guide \u2192", { type: "button" });
      guideBtn.addEventListener("click", () => onOpenGuide?.(item.guideId, guideBtn));

      const badges = [el("span", "badge", getSuiteLabel(suite))];
      if (secCat) badges.push(el("span", "badge badge-domain", secCat));
      if (cwe) badges.push(el("span", "badge badge-mono", cwe));
      if (owasp) badges.push(el("span", "badge badge-mono", owasp));

      frag.appendChild(
        el("article", "finding-item", [
          el("div", "finding-head", [
            el("div", "finding-rule-wrap", [
              createStatusDot(severityDotClass(sev)),
              el("span", "finding-rule-id", f.ruleId),
            ]),
            lineBtn,
          ]),
          el("div", "wcag-finding-meta", badges),
          el("p", "finding-msg", f.message),
          el("pre", "finding-snippet", [snipCode]),
          el("div", "finding-foot", [
            el("span", "finding-guard", `Drop guard: ${f.dropWhen}`),
            guideBtn,
          ]),
        ]),
      );
    }

    if (currentData && !st.showingModern && st.suite === "all") {
      const activeTask = currentData.evals?.tasks?.find((t) => t.id === st.presetId);
      const baseSnip = activeTask?.baselineSnippet;
      if (
        activeTask &&
        baseSnip &&
        baseSnip.totalFiles > 1 &&
        content === baseSnip.code &&
        filePath === baseSnip.file &&
        results.length === getSnippetFileFindings(baseSnip) &&
        results.length !== activeTask.baselineFindings
      ) {
        frag.appendChild(
          el("div", "scanner-fixture-note", [
            document.createTextNode("Primary file "),
            el("code", "", baseSnip.file),
            document.createTextNode(
              ` (${pluralize(results.length, "finding", "findings")} here; ${activeTask.baselineFindings} total across ${baseSnip.totalFiles} fixture files including `,
            ),
            el("code", "", (baseSnip.siblingFiles || []).join(", ")),
            document.createTextNode(")."),
          ]),
        );
      }
    }

    listEl.replaceChildren(frag);
  }

  function renderRules() {
    const rules = currentData?.rules || LEGACY_RULES;
    const query = st.ruleQuery.trim().toLowerCase();
    const filtered = rules.filter((r) => {
      const suite = r.suite || getRuleSuite(r.ruleId);
      if (st.suite !== "all" && suite !== st.suite) return false;
      if (st.ruleSeverity !== "all" && r.severity !== st.ruleSeverity) return false;
      if (!query) return true;
      return [r.ruleId, r.guideId, r.severity, suite, r.message, r.keepWhen, r.dropWhen]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });

    ruleCountEl.textContent =
      filtered.length === rules.length
        ? `${rules.length} deterministic checks`
        : `Showing ${pluralize(filtered.length, "check", "checks")} of ${rules.length}`;

    if (filtered.length === 0) {
      rulesListEl.replaceChildren(el("div", "empty-state", [el("p", "", "No checks match your filter.")]));
      return;
    }

    const frag = document.createDocumentFragment();
    for (const rule of filtered) {
      const badgeCls = badgeClassForSeverity(rule.severity);
      const suite = rule.suite || getRuleSuite(rule.ruleId);
      const coord = RULE_COORDS.get(rule.ruleId) || "R-00";
      const guideBtn = el("button", "text-btn", `Open guide: ${rule.guideId} \u2192`, { type: "button" });
      guideBtn.addEventListener("click", () => onOpenGuide?.(rule.guideId, guideBtn));
      const actions = [guideBtn];

      const matchingTask = currentData?.evals?.tasks?.find((t) =>
        (t.disallowedLegacyRules || []).includes(rule.ruleId),
      );
      if (matchingTask) {
        const testBtn = el("button", "text-btn", "Load fixture in scanner", { type: "button" });
        testBtn.addEventListener("click", () => {
          loadPreset(matchingTask.id, false);
          editor.focus();
          container.querySelector(".scanner-workspace")?.scrollIntoView({ behavior: scrollBehavior(), block: "nearest" });
        });
        actions.push(testBtn);
      }

      const rowBadges = [el("span", "badge", getSuiteLabel(suite))];
      if (rule.securityCategory) rowBadges.push(el("span", "badge badge-domain", rule.securityCategory));
      if (rule.cwe) rowBadges.push(el("span", "badge badge-mono", rule.cwe));
      if (rule.owasp) rowBadges.push(el("span", "badge badge-mono", rule.owasp));
      rowBadges.push(el("span", `badge ${badgeCls}`, rule.severity));

      frag.appendChild(
        el("article", "rule-row", [
          el("div", "rule-row-top", [
            el("h3", "rule-row-title", [
              el("span", "coord-chip", coord),
              createStatusDot(severityDotClass(rule.severity)),
              document.createTextNode(rule.ruleId),
            ]),
            el("div", "badge-row", rowBadges),
          ]),
          el("p", "rule-row-desc", rule.message),
          el("div", "rule-row-guards", [
            el("div", "", [el("strong", "", "Keep when: "), document.createTextNode(rule.keepWhen)]),
            el("div", "", [el("strong", "", "Drop when: "), document.createTextNode(rule.dropWhen)]),
          ]),
          el("div", "rule-row-actions", actions),
        ], { id: `rule-${rule.ruleId}`, tabindex: "-1" }),
      );
    }
    rulesListEl.replaceChildren(frag);
  }

  function setSuite(suite, suppressNotify = false) {
    st.suite = suite || "all";
    syncSuiteButtons();
    updateScannerCliBar();
    runLiveScan();
    renderRules();
    if (!suppressNotify) onStateChange?.();
  }

  function loadPreset(presetId, useModern = false, suppressNotify = false) {
    const builtin = BUILTIN_SCANNER_PRESETS[presetId];
    const task = !builtin ? currentData?.evals?.tasks?.find((t) => t.id === presetId) : null;
    if (!builtin && !task) return;

    st.presetId = presetId;
    st.showingModern = useModern;
    st.autoSwitchedNotice = "";

    const nextCode = builtin
      ? useModern
        ? builtin.modern
        : builtin.legacy
      : (useModern ? task.goldenSnippet : task.baselineSnippet)?.code || "";
    const nextFile = builtin
      ? builtin.file
      : (useModern ? task.goldenSnippet : task.baselineSnippet)?.file || "src/snippet.ts";

    fileInput.value = nextFile;
    editor.setValue(nextCode);

    // Fix F17: never silently display 100/100 on broken legacy code when suite filter hides all findings
    if (!useModern && st.suite !== "all") {
      const raw = scanFileContent(nextFile, nextCode, {
        workspaceHasSitecoreContentSdk: Boolean(sdkToggle.checked),
      });
      const inSuite = raw.filter(
        (item) => (item.finding.suite || getRuleSuite(item.finding.ruleId)) === st.suite,
      );
      if (raw.length > 0 && inSuite.length === 0) {
        const prevLabel = getSuiteLabel(st.suite);
        st.suite = "all";
        st.autoSwitchedNotice = `Suite switched from ${prevLabel} to All (${LEGACY_RULES.length}) to show ${pluralize(raw.length, "finding", "findings")} for this preset.`;
        syncSuiteButtons();
        updateScannerCliBar();
        renderRules();
      }
    }

    syncPresetButtons();
    syncModeButtons();
    runLiveScan();
    if (!suppressNotify) onStateChange?.();
  }

  // Build Panel DOM once
  const headerRow = el("div", "panel-header-row", [
    el("div", "", [
      headingEl,
      el(
        "p",
        "panel-sub",
        `Runs all ${LEGACY_RULES.length} deterministic SAST, secrets, config, supply-chain, site quality/SEO, and DXP/Martech checks locally.`,
      ),
    ]),
    el(
      "div",
      "score-inline",
      [
        el("div", "score-inline-top", [
          el("span", "score-num", [scoreValEl, el("span", "score-den", "/100")]),
          scoreGradeEl,
        ]),
        el("div", "score-meter", [scoreFillEl], { "aria-hidden": "true" }),
      ],
      { id: "live-score-readout", "aria-live": "polite" },
    ),
  ]);

  const suitePillBar = el("div", "suite-pill-bar", "", {
    id: "scanner-suite-pills",
    role: "group",
    "aria-label": "Filter scanner checks by suite",
  });
  for (const id of ["all", "security", "siteimprove", "dxp-martech"]) {
    const btn = el("button", `pill-btn${id === st.suite ? " active" : ""}`, id, {
      type: "button",
      "aria-pressed": id === st.suite ? "true" : "false",
    });
    btn.dataset.suite = id;
    btn.addEventListener("click", () => {
      st.autoSwitchedNotice = "";
      setSuite(id);
    });
    suiteButtons.set(id, btn);
    suitePillBar.appendChild(btn);
  }

  const presetStrip = el("div", "preset-strip", "", {
    id: "scanner-presets",
    role: "group",
    "aria-label": "Sample code fixtures",
  });
  for (const p of SCANNER_PRESET_IDS) {
    const btn = el("button", `pill-btn${p.id === st.presetId ? " active" : ""}`, p.label, {
      type: "button",
      "aria-pressed": p.id === st.presetId ? "true" : "false",
    });
    btn.dataset.presetId = p.id;
    btn.addEventListener("click", () => loadPreset(p.id, false));
    presetButtons.set(p.id, btn);
    presetStrip.appendChild(btn);
  }

  const modeSwitch = el("div", "segmented-switch", "", {
    id: "scanner-mode-toggle",
    role: "group",
    "aria-label": "Fixture state",
  });
  for (const [id, label] of [
    ["legacy", "Legacy"],
    ["modern", "Modern"],
  ]) {
    const active = id === "legacy";
    const btn = el("button", `seg-btn${active ? " active" : ""}`, label, {
      type: "button",
      "aria-pressed": active ? "true" : "false",
    });
    btn.dataset.scannerMode = id;
    btn.addEventListener("click", () => loadPreset(st.presetId, id === "modern"));
    modeButtons.set(id, btn);
    modeSwitch.appendChild(btn);
  }

  const controlsRow = el("div", "scanner-controls-row", [presetStrip, modeSwitch]);

  const editorPane = el("div", "scanner-editor-pane", [
    el("div", "pane-bar", [
      el("label", "filename-field", [el("span", "sr-only", "Virtual filename"), fileInput]),
      el("div", "pane-bar-actions", [
        el(
          "label",
          "toggle-inline",
          [sdkToggle, el("span", "", "SitecoreAI SDK")],
          { "data-tooltip": "Simulates @sitecore-content-sdk/* in workspace" },
        ),
        clearBtn,
      ]),
    ]),
    editor.root,
  ]);

  const resultsPane = el("div", "scanner-results-pane", [
    el("div", "pane-bar", [summaryEl, metaEl]),
    listEl,
  ]);

  const workspace = el("div", "scanner-workspace", [editorPane, resultsPane]);

  const copyCliBtn = el(
    "button",
    "btn btn-secondary btn-sm btn-copy",
    [
      el("span", "copy-state copy-state-idle", "Copy CLI"),
      el("span", "copy-state copy-state-done", "Copied", { "aria-hidden": "true" }),
    ],
    { type: "button", id: "scanner-copy-cli" },
  );
  copyCliBtn.addEventListener("click", () =>
    void onCopy?.(cliEl.textContent || "", copyCliBtn, "Copied scanner CLI command"),
  );
  const cliBar = el("div", "scanner-cli-bar", [cliEl, copyCliBtn]);

  const ruleSearchInput = el("input", "", "", {
    id: "rule-search",
    type: "search",
    placeholder: "Filter checks by rule ID, CWE, OWASP, or message...",
    autocomplete: "off",
  });
  ruleSearchInput.addEventListener("input", () => {
    st.ruleQuery = ruleSearchInput.value;
    renderRules();
  });

  const severityPills = el("div", "pill-group", "", {
    id: "rule-severity-pills",
    role: "group",
    "aria-label": "Filter checks by severity",
  });
  for (const [id, label] of [
    ["all", "All"],
    ["error", "Error"],
    ["warning", "Warning"],
    ["note", "Note"],
  ]) {
    const active = id === "all";
    const btn = el("button", `pill-btn${active ? " active" : ""}`, label, {
      type: "button",
      "aria-pressed": active ? "true" : "false",
    });
    btn.dataset.severity = id;
    btn.addEventListener("click", () => {
      st.ruleSeverity = id;
      for (const [sid, b] of severityButtons.entries()) {
        b.classList.toggle("active", sid === id);
        b.setAttribute("aria-pressed", sid === id ? "true" : "false");
      }
      renderRules();
    });
    severityButtons.set(id, btn);
    severityPills.appendChild(btn);
  }

  const disclosure = el(
    "details",
    "atlas-disclosure",
    [
      el("summary", "", `Browse all ${LEGACY_RULES.length} deterministic checks`, {
        id: "rules-disclosure-summary",
      }),
      el("div", "disclosure-body", [
        el("div", "controls-bar", [
          el("label", "search-wrap", [
            el("span", "sr-only", "Filter deterministic checks"),
            createSvgIcon(["M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z", "M20 20l-3.5-3.5"], 15),
            ruleSearchInput,
          ]),
          severityPills,
        ]),
        ruleCountEl,
        rulesListEl,
      ]),
    ],
    { id: "rules-disclosure" },
  );

  fileInput.addEventListener("input", runLiveScan);
  sdkToggle.addEventListener("change", runLiveScan);
  clearBtn.addEventListener("click", () => {
    st.autoSwitchedNotice = "";
    editor.setValue("");
    runLiveScan();
    editor.focus();
  });

  container.replaceChildren(headerRow, suitePillBar, controlsRow, workspace, cliBar, disclosure);

  syncSuiteButtons();
  updateScannerCliBar();
  const tasks = currentData?.evals?.tasks || [];
  const initialPreset =
    SCANNER_PRESET_IDS.find((p) => BUILTIN_SCANNER_PRESETS[p.id] || tasks.some((t) => t.id === p.id)) ||
    SCANNER_PRESET_IDS[0];
  loadPreset(initialPreset.id, false, true);
  renderRules();

  return {
    loadPreset,
    setSuite,
    jumpToRule(ruleId) {
      st.ruleQuery = ruleId;
      st.ruleSeverity = "all";
      st.suite = "all";
      ruleSearchInput.value = ruleId;
      for (const [sid, b] of severityButtons.entries()) {
        b.classList.toggle("active", sid === "all");
        b.setAttribute("aria-pressed", sid === "all" ? "true" : "false");
      }
      syncSuiteButtons();
      updateScannerCliBar();
      disclosure.open = true;
      renderRules();
      requestAnimationFrame(() => {
        const target = document.getElementById(`rule-${ruleId}`);
        target?.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
        target?.focus({ preventScroll: true });
      });
    },
    getState() {
      return {
        suite: st.suite,
        presetId: st.presetId,
        modern: st.showingModern,
      };
    },
    syncFromData(nextData) {
      currentData = nextData;
      syncSuiteButtons();
      loadPreset(st.presetId, st.showingModern, true);
      renderRules();
    },
    focusWorkspace() {
      headingEl.focus();
    },
  };
}
