/* Lazy-loaded Frontier WCAG 2.2 Accessibility Studio (pure DOM construction, zero unsafe sinks) */
import { WCAG_RULES } from "./wcag-rules.js";
import { analyzeRenderedDocument, analyzeStaticSource, computeWcagScore } from "./wcag-analyzer.js";
import { createCodeEditor } from "./code-editor.js";
import { badgeClassForSeverity, el, pluralize, scrollBehavior, severityDotClass } from "./syntax.js";

const WCAG_FIXTURES = [
  {
    id: "broken-form-contrast",
    label: "Broken Form & Contrast",
    file: "src/components/checkout.html",
    html: `<!DOCTYPE html>
<html lang="en">
  <head><title>Checkout Form</title></head>
  <body>
    <main id="main">
      <h1>Express Checkout</h1>
      <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='24' viewBox='0 0 96 24'%3E%3Crect width='96' height='24' rx='4' fill='%23111113'/%3E%3Ctext x='48' y='16' fill='%23ffffff' font-family='sans-serif' font-size='11' text-anchor='middle'%3ECARD%3C/text%3E%3C/svg%3E" />
      <p class="muted-note">Shipping calculated at next step.</p>
      <form>
        <input id="email" type="email" placeholder="you@example.com" />
        <button class="tiny-btn" type="submit">Pay</button>
      </form>
    </main>
  </body>
</html>`,
    css: `.muted-note { color: #9a9aa6; background-color: #ffffff; font-size: 14px; }
.tiny-btn { width: 18px; height: 18px; color: #ffffff; background-color: #111113; }
input:focus { outline: none; }
@media (prefers-reduced-motion: reduce) { * { animation-duration: 0.01ms; } }`,
  },
  {
    id: "interactive-div-landmarks",
    label: "Interactive Div & Landmarks",
    file: "src/pages/landing.html",
    html: `<html>
  <head></head>
  <body>
    <nav aria-label="Primary"><a href="/pricing">Pricing</a></nav>
    <h1>Welcome</h1>
    <h3>Why Composable</h3>
    <div id="cta" onclick="submitLead()">Get Started</div>
    <a id="cta" href="/docs">click here</a>
    <table>
      <tr><td>Starter</td><td>$0</td></tr>
    </table>
  </body>
</html>`,
    css: `body { color: #111113; background-color: #ffffff; font-size: 16px; }
@media (prefers-reduced-motion: reduce) { * { animation-duration: 0.01ms; } }`,
  },
  {
    id: "accessible-pattern",
    label: "Accessible Pattern",
    file: "src/pages/accessible.html",
    html: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Accessible Checkout Pattern</title>
  </head>
  <body>
    <a class="skip-link" href="#main">Skip to main content</a>
    <main id="main">
      <h1>Express Checkout</h1>
      <p class="helper-copy">All fields support keyboard navigation and autofill.</p>
      <form>
        <label for="checkout-email">Email address</label>
        <input id="checkout-email" type="email" autocomplete="email" />
        <button class="primary-btn" type="submit">Continue to payment</button>
      </form>
    </main>
  </body>
</html>`,
    css: `body { color: #111113; background-color: #ffffff; font-size: 16px; }
.helper-copy { color: #4a4a55; background-color: #ffffff; }
input { border: 1px solid #585862; min-height: 36px; padding: 6px 10px; }
.primary-btn { min-height: 36px; padding: 8px 14px; color: #ffffff; background-color: #111113; }
:focus-visible { outline: 2px solid #0f5c6e; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }`,
  },
];

const PRINCIPLES = [
  { id: "all", label: "All" },
  { id: "perceivable", label: "Perceivable" },
  { id: "operable", label: "Operable" },
  { id: "understandable", label: "Understandable" },
  { id: "robust", label: "Robust" },
];

const WCAG_COORDS = new Map(WCAG_RULES.map((r, i) => [r.ruleId, `W-${String(i + 1).padStart(2, "0")}`]));

function buildSafeSrcdoc(htmlSource, cssSource, isSelfAudit = false) {
  const strippedScripts = (htmlSource || "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<link\b[^>]*href=["']\.\/styles\.css["'][^>]*>/gi, "");
  const cleanCss = (cssSource || "").replace(/<\/style>/gi, "");
  const theme = document.documentElement.dataset.theme || "light";
  const baseUrl = new URL("./", window.location.href).href;
  const baseTag = isSelfAudit ? `<base href="${baseUrl}" />` : "";
  const themeStyle = isSelfAudit ? "" : "body{margin:12px;}";

  if (/<html[\s>]/i.test(strippedScripts)) {
    const withTheme = strippedScripts.replace(
      /<html([^>]*)>/i,
      (_m, attrs) => `<html${attrs} data-theme="${theme}">`,
    );
    if (/<head[^>]*>/i.test(withTheme)) {
      return withTheme.replace(/<\/head>/i, `${baseTag}<style>${themeStyle}${cleanCss}</style></head>`);
    }
    return `${baseTag}<style>${themeStyle}${cleanCss}</style>${withTheme}`;
  }
  return `<!DOCTYPE html><html lang="en" data-theme="${theme}"><head><meta charset="utf-8" />${baseTag}<style>body{margin:12px;font-family:system-ui,sans-serif;}${cleanCss}</style></head><body>${strippedScripts}</body></html>`;
}

export function initWcagStudio({ container, onCopy, onOpenGuide, onNotify, onStateChange }) {
  if (!container) {
    return {
      runLiveDocsAudit: () => {},
      jumpToRule: () => {},
      onShow: () => {},
      syncState: () => {},
      getState: () => ({ level: "AA", mode: "rendered", fixtureId: WCAG_FIXTURES[0].id }),
      focusWorkspace: () => {},
    };
  }

  const st = {
    fixtureId: WCAG_FIXTURES[0].id,
    file: WCAG_FIXTURES[0].file,
    html: WCAG_FIXTURES[0].html,
    css: WCAG_FIXTURES[0].css,
    level: "AA",
    mode: "rendered",
    principle: "all",
    activeBuffer: "html",
    selfAuditActive: false,
    liveDocsStatus: "",
    liveDocsCache: null,
  };

  let debounceTimer = null;
  let lastFindings = [];

  const headingEl = el("h2", "panel-heading", "Frontier WCAG 2.2 Accessibility Studio", {
    id: "wcag-heading",
    tabindex: "-1",
  });
  const scoreValEl = el("strong", "", "100", { id: "wcag-score-value" });
  const scoreGradeEl = el("span", "score-grade", "A+", { id: "wcag-score-grade" });
  const scoreFillEl = el("span", "score-meter-fill", "", { id: "wcag-score-fill" });
  const summaryEl = el("span", "pane-label", "0 findings", { id: "wcag-findings-summary" });
  const metaEl = el("span", "pane-meta", `${WCAG_RULES.length} checks`, { id: "wcag-rule-count-meta" });
  const principleBarEl = el("div", "wcag-principle-bar", "", {
    role: "group",
    "aria-label": "Filter WCAG findings by principle",
  });
  const findingsListEl = el("div", "live-findings-list", "", { id: "wcag-findings-list" });
  const probeStatusEl = el("span", "pane-meta", "Measuring preview...", { id: "wcag-probe-status" });
  const cliCodeEl = el("code", "scanner-cli-code", "", { id: "wcag-cli-cmd" });

  const fileInputEl = el("input", "", "", {
    type: "text",
    id: "wcag-filename",
    spellcheck: "false",
    "aria-label": "Virtual filename for WCAG analysis",
  });
  fileInputEl.value = st.file;

  const scheduleRun = () => {
    st.selfAuditActive = false;
    st.liveDocsStatus = "";
    syncSelfAuditBanner();
    syncBufferTabLabels();
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => runAudit(true), 90);
  };

  const htmlEditor = createCodeEditor({
    id: "wcag-html-input",
    ariaLabel: "HTML or JSX source to audit",
    placeholder: "Paste HTML, JSX, TSX, Vue, Svelte, or Astro markup...",
    initialValue: st.html,
    minLines: 18,
    onInput: scheduleRun,
  });

  const cssEditor = createCodeEditor({
    id: "wcag-css-input",
    ariaLabel: "CSS stylesheet to audit",
    placeholder: "Paste CSS stylesheet rules for rendered CSSOM and contrast evaluation...",
    initialValue: st.css,
    minLines: 18,
    onInput: scheduleRun,
  });

  // Sandboxed preview iframe: allow-same-origin WITHOUT allow-scripts prevents pasted script execution
  const previewFrame = el("iframe", "wcag-preview-frame", "", {
    id: "wcag-preview-frame",
    title: "Sandboxed live WCAG geometry preview",
    sandbox: "allow-same-origin",
  });

  const bufferButtons = new Map();
  const fixtureButtons = new Map();
  const principleButtons = new Map();
  const modeButtons = new Map();
  const levelButtons = new Map();

  const selfAuditBannerText = el("span", "", "");
  const exitSelfAuditBtn = el("button", "text-btn", "Return to scratchpad", { type: "button" });
  const selfAuditBanner = el("div", "suite-notice hidden", [selfAuditBannerText, exitSelfAuditBtn], {
    id: "wcag-self-audit-banner",
  });

  function syncBufferTabLabels() {
    const htmlLines = htmlEditor.getLineCount();
    const cssLines = cssEditor.getLineCount();
    const htmlBtn = bufferButtons.get("html");
    const cssBtn = bufferButtons.get("css");
    if (htmlBtn) htmlBtn.textContent = `HTML / JSX (${htmlLines} lines)`;
    if (cssBtn) cssBtn.textContent = `CSS Stylesheet (${cssLines} lines)`;
  }

  function setBufferTab(buf) {
    st.activeBuffer = buf === "css" ? "css" : "html";
    for (const [id, btn] of bufferButtons.entries()) {
      const active = id === st.activeBuffer;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    }
    htmlEditor.root.classList.toggle("hidden", st.activeBuffer !== "html");
    cssEditor.root.classList.toggle("hidden", st.activeBuffer !== "css");
    requestAnimationFrame(() => {
      (st.activeBuffer === "html" ? htmlEditor : cssEditor).syncScroll();
    });
  }

  function syncSelfAuditBanner() {
    selfAuditBanner.classList.toggle("hidden", !st.selfAuditActive);
    liveDocsBtn.setAttribute("aria-pressed", st.selfAuditActive ? "true" : "false");
    liveDocsBtn.classList.toggle("active", st.selfAuditActive);
    if (st.selfAuditActive) {
      selfAuditBannerText.textContent = `Self-Audit active: ${st.liveDocsStatus || "docs/index.html"} (scratchpad preserved).`;
    }
  }

  function syncFixtureButtons() {
    for (const [id, b] of fixtureButtons.entries()) {
      const active = !st.selfAuditActive && id === st.fixtureId;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    }
  }

  function syncModeAndLevelButtons() {
    for (const [id, b] of modeButtons.entries()) {
      const active = id === st.mode;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    }
    for (const [lvl, b] of levelButtons.entries()) {
      const active = lvl === st.level;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    }
  }

  function updateCliCommand() {
    const modeFlag = st.mode === "static" ? "static" : "rendered";
    const levelFlag = st.level.toLowerCase();
    cliCodeEl.textContent = `npx -y modern-dx-guidance@latest wcag-scan . --mode ${modeFlag} --level ${levelFlag} --format markdown`;
  }

  function probeIframeGeometry() {
    try {
      const doc = previewFrame.contentDocument;
      const win = previewFrame.contentWindow;
      if (!doc || !doc.body) {
        probeStatusEl.textContent = "Preview unavailable";
        return;
      }
      const controls = [
        ...doc.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, [role="button"]'),
      ];
      let measured = 0;
      let smallTargets = 0;
      for (const node of controls) {
        const rect = node.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          measured++;
          if (rect.width < 24 || rect.height < 24) {
            if (node.tagName === "A" && node.closest("p, li, dd, dt, blockquote, td")) continue;
            smallTargets++;
          }
        }
      }
      if (controls.length > 0 && measured === 0) {
        probeStatusEl.textContent = "Awaiting visible frame";
        return;
      }
      const hasOverflow = win ? doc.documentElement.scrollWidth > win.innerWidth + 1 : false;
      probeStatusEl.textContent = `Live probe: ${controls.length} controls · ${smallTargets} < 24px · overflow ${hasOverflow ? "yes" : "0px"}`;
    } catch {
      probeStatusEl.textContent = "Sandboxed preview active";
    }
  }

  previewFrame.addEventListener("load", () => {
    requestAnimationFrame(probeIframeGeometry);
  });

  function isCssFinding(f) {
    if ((f.file || "").endsWith(".css")) return true;
    const cssText = st.selfAuditActive ? st.liveDocsCache?.css || "" : st.css;
    if (f.sourceMode === "rendered" && ["wcag-focus-visible-suppressed", "wcag-reduced-motion-guard"].includes(f.ruleId)) {
      return cssText.length > 0 && f.line <= cssText.split("\n").length;
    }
    return false;
  }

  function evaluateCurrentInputs() {
    const file = (fileInputEl.value || "src/page.html").trim() || "src/page.html";
    if (st.mode === "rendered") {
      const cssList = st.css.trim() ? [st.css] : [];
      return analyzeRenderedDocument(file, st.html, cssList, { level: st.level, viewport: "desktop" }).findings;
    }
    let findings = analyzeStaticSource(file, st.html, { level: st.level });
    if (st.css.trim()) {
      findings = findings.concat(analyzeStaticSource("styles/preview.css", st.css, { level: st.level }));
    }
    return findings;
  }

  function renderFindingsAndScore(findings) {
    lastFindings = findings;
    const scoreData = computeWcagScore(findings);
    scoreValEl.textContent = String(scoreData.score);
    scoreGradeEl.textContent = scoreData.grade;
    if (scoreData.score >= 90) delete scoreGradeEl.dataset.tier;
    else scoreGradeEl.dataset.tier = scoreData.score >= 70 ? "warn" : "fail";

    scoreFillEl.style.transform = `scaleX(${scoreData.score / 100})`;
    scoreFillEl.style.backgroundColor =
      scoreData.score >= 90 ? "var(--success)" : scoreData.score >= 70 ? "var(--warning)" : "var(--danger)";

    const htmlMarkers = [];
    const cssMarkers = [];
    const countsByPrinciple = { all: findings.length, perceivable: 0, operable: 0, understandable: 0, robust: 0 };
    for (const f of findings) {
      if (countsByPrinciple[f.principle] !== undefined) countsByPrinciple[f.principle]++;
      if (isCssFinding(f)) cssMarkers.push({ line: f.line, severity: f.severity });
      else htmlMarkers.push({ line: f.line, severity: f.severity });
    }
    if (!st.selfAuditActive) {
      htmlEditor.setMarkers(htmlMarkers);
      cssEditor.setMarkers(cssMarkers);
    }

    // Fix F5: patch POUR filter buttons in place so focused button is never unmounted
    for (const p of PRINCIPLES) {
      const btn = principleButtons.get(p.id);
      if (!btn) continue;
      const active = st.principle === p.id;
      btn.textContent = `${p.label} (${countsByPrinciple[p.id] ?? 0})`;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    }

    const visible = st.principle === "all" ? findings : findings.filter((f) => f.principle === st.principle);
    summaryEl.textContent = pluralize(findings.length, "finding", "findings");
    metaEl.textContent = st.selfAuditActive ? st.liveDocsStatus || "docs/index.html" : `Level ${st.level} · ${st.mode}`;

    if (visible.length === 0) {
      findingsListEl.replaceChildren(
        el("div", "finding-clean", [
          el(
            "strong",
            "",
            findings.length === 0 ? `Zero WCAG 2.2 ${st.level} findings` : `No ${st.principle} findings`,
          ),
          el(
            "p",
            "",
            findings.length === 0
              ? `All ${WCAG_RULES.length} Perceivable, Operable, Understandable, and Robust checks passed.`
              : "Switch principle filter to All to inspect findings in other categories.",
          ),
        ]),
      );
      return;
    }

    const frag = document.createDocumentFragment();
    for (const f of visible) {
      const cssTarget = isCssFinding(f);
      const coord = WCAG_COORDS.get(f.ruleId) || "W-00";
      const guideBtn = el("button", "text-btn", "Open WCAG guide \u2192", { type: "button" });
      guideBtn.addEventListener("click", () => onOpenGuide?.(f.guideId || "wcag-accessibility-engineering", guideBtn));

      let lineControl;
      if (!st.selfAuditActive) {
        lineControl = el(
          "button",
          "finding-line-btn",
          `${coord} · ${cssTarget ? "CSS" : "HTML"} L${f.line}`,
          {
            type: "button",
            title: `Jump to line ${f.line} in ${cssTarget ? "CSS" : "HTML"} buffer`,
          },
        );
        lineControl.addEventListener("click", () => {
          const targetBuf = cssTarget ? "css" : "html";
          setBufferTab(targetBuf);
          (targetBuf === "css" ? cssEditor : htmlEditor).highlightLine(f.line, f.severity);
        });
      } else {
        lineControl = el("span", "finding-line", `${coord} · ${cssTarget ? "CSS" : "HTML"} L${f.line}`);
      }

      const metaBadges = el("div", "wcag-finding-meta", [
        el("span", `badge ${badgeClassForSeverity(f.severity)}`, `SC ${f.criterion} · ${f.level}`),
        el("span", "badge", f.principle),
        ...(f.selector ? [el("span", "badge badge-mono", f.selector)] : []),
      ]);

      frag.appendChild(
        el("article", "finding-item", [
          el("div", "finding-head", [
            el("div", "finding-rule-wrap", [
              el("span", `status-dot ${severityDotClass(f.severity)}`, "", { "aria-hidden": "true" }),
              el("span", "finding-rule-id", f.ruleId),
            ]),
            lineControl,
          ]),
          metaBadges,
          el("p", "finding-msg", f.detail ? `${f.message} (${f.detail})` : f.message),
          el("p", "wcag-remediation", `Fix: ${f.remediation}`),
          el("div", "finding-foot", [el("span", "finding-guard", `Drop guard: ${f.dropWhen}`), guideBtn]),
        ]),
      );
    }
    findingsListEl.replaceChildren(frag);
  }

  function runAudit(updatePreview = true) {
    st.html = htmlEditor.getValue();
    st.css = cssEditor.getValue();
    st.file = fileInputEl.value;
    updateCliCommand();
    syncBufferTabLabels();
    const findings = evaluateCurrentInputs();
    renderFindingsAndScore(findings);
    if (updatePreview) {
      previewFrame.srcdoc = buildSafeSrcdoc(st.html, st.css, false);
    }
  }

  async function runLiveDocsAudit() {
    try {
      if (!st.liveDocsCache) {
        const [htmlRes, cssRes] = await Promise.all([fetch("./index.html"), fetch("./styles.css")]);
        if (!htmlRes.ok || !cssRes.ok) throw new Error("Unable to fetch ./index.html and ./styles.css");
        st.liveDocsCache = { html: await htmlRes.text(), css: await cssRes.text() };
      }
      st.selfAuditActive = true;
      st.principle = "all";
      const overflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
      const viewport = window.innerWidth <= 760 ? "mobile" : "desktop";
      let findings = [];
      let nodeCount = 0;

      if (st.mode === "rendered") {
        const res = analyzeRenderedDocument("docs/index.html", st.liveDocsCache.html, [st.liveDocsCache.css], {
          level: st.level,
          viewport,
        });
        findings = res.findings;
        nodeCount = res.nodeCount;
      } else {
        findings = analyzeStaticSource("docs/index.html", st.liveDocsCache.html, { level: st.level }).concat(
          analyzeStaticSource("docs/styles.css", st.liveDocsCache.css, { level: st.level }),
        );
      }

      st.liveDocsStatus = `docs/index.html (${st.level} · ${st.mode}${nodeCount ? ` · ${nodeCount} nodes` : ""} · ${overflowPx}px overflow)`;
      syncFixtureButtons();
      syncSelfAuditBanner();
      updateCliCommand();
      renderFindingsAndScore(findings);
      previewFrame.srcdoc = buildSafeSrcdoc(st.liveDocsCache.html, st.liveDocsCache.css, true);
      onNotify?.(`Live docs/index.html WCAG ${st.level} audit: ${pluralize(findings.length, "finding", "findings")}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onNotify?.(`Live docs audit failed (${msg})`, "error");
    }
  }

  exitSelfAuditBtn.addEventListener("click", () => {
    st.selfAuditActive = false;
    st.liveDocsStatus = "";
    syncFixtureButtons();
    syncSelfAuditBanner();
    runAudit(true);
    htmlEditor.focus();
  });

  // Create persistent POUR filter buttons once
  for (const p of PRINCIPLES) {
    const active = st.principle === p.id;
    const btn = el("button", `pill-btn${active ? " active" : ""}`, `${p.label} (0)`, {
      type: "button",
      "aria-pressed": active ? "true" : "false",
    });
    btn.dataset.principle = p.id;
    btn.addEventListener("click", () => {
      st.principle = p.id;
      renderFindingsAndScore(lastFindings);
    });
    principleButtons.set(p.id, btn);
    principleBarEl.appendChild(btn);
  }

  const headerRow = el("div", "panel-header-row", [
    el("div", "", [
      headingEl,
      el(
        "p",
        "panel-sub",
        `Static + rendered DOM/CSSOM audit with 0-100 POUR conformance score, contrast, target size, and AccName 1.2 checks across ${WCAG_RULES.length} rules.`,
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
      { id: "wcag-score-readout", "aria-live": "polite" },
    ),
  ]);

  const fixtureStrip = el("div", "preset-strip", "", {
    role: "group",
    "aria-label": "WCAG sample fixtures",
  });
  for (const fx of WCAG_FIXTURES) {
    const active = fx.id === st.fixtureId;
    const btn = el("button", `pill-btn${active ? " active" : ""}`, fx.label, {
      type: "button",
      "aria-pressed": active ? "true" : "false",
    });
    btn.dataset.fixtureId = fx.id;
    btn.addEventListener("click", () => {
      st.selfAuditActive = false;
      st.liveDocsStatus = "";
      st.fixtureId = fx.id;
      st.principle = "all";
      fileInputEl.value = fx.file;
      htmlEditor.setValue(fx.html);
      cssEditor.setValue(fx.css);
      syncFixtureButtons();
      syncSelfAuditBanner();
      runAudit(true);
      onStateChange?.();
    });
    fixtureButtons.set(fx.id, btn);
    fixtureStrip.appendChild(btn);
  }

  const levelSwitch = el("div", "segmented-switch", "", {
    role: "group",
    "aria-label": "WCAG conformance level",
  });
  for (const lvl of ["AA", "AAA"]) {
    const active = st.level === lvl;
    const btn = el("button", `seg-btn${active ? " active" : ""}`, `Level ${lvl}`, {
      type: "button",
      "aria-pressed": active ? "true" : "false",
    });
    btn.addEventListener("click", () => {
      st.level = lvl;
      syncModeAndLevelButtons();
      if (st.selfAuditActive) void runLiveDocsAudit();
      else runAudit(false);
      onStateChange?.();
    });
    levelButtons.set(lvl, btn);
    levelSwitch.appendChild(btn);
  }

  const modeSwitch = el("div", "segmented-switch", "", {
    role: "group",
    "aria-label": "WCAG analysis mode",
  });
  for (const [id, label] of [
    ["rendered", "Rendered DOM+CSSOM"],
    ["static", "Static Source"],
  ]) {
    const active = st.mode === id;
    const btn = el("button", `seg-btn${active ? " active" : ""}`, label, {
      type: "button",
      "aria-pressed": active ? "true" : "false",
    });
    btn.addEventListener("click", () => {
      st.mode = id;
      syncModeAndLevelButtons();
      if (st.selfAuditActive) void runLiveDocsAudit();
      else runAudit(false);
      onStateChange?.();
    });
    modeButtons.set(id, btn);
    modeSwitch.appendChild(btn);
  }

  const liveDocsBtn = el("button", "btn btn-secondary btn-sm", "Audit Live Docs Page", {
    type: "button",
    id: "wcag-audit-live-docs",
    "aria-pressed": "false",
  });
  liveDocsBtn.addEventListener("click", () => void runLiveDocsAudit());

  const controlsBar = el("div", "wcag-toolbar", [
    fixtureStrip,
    el("div", "wcag-toolbar-group", [modeSwitch, levelSwitch, liveDocsBtn]),
  ]);

  const bufferSwitch = el("div", "segmented-switch", "", {
    role: "tablist",
    "aria-label": "WCAG source buffers",
  });
  for (const [id, label] of [
    ["html", "HTML / JSX"],
    ["css", "CSS Stylesheet"],
  ]) {
    const active = id === st.activeBuffer;
    const btn = el("button", `seg-btn${active ? " active" : ""}`, label, {
      type: "button",
      role: "tab",
      "aria-selected": active ? "true" : "false",
    });
    btn.addEventListener("click", () => setBufferTab(id));
    bufferButtons.set(id, btn);
    bufferSwitch.appendChild(btn);
  }

  const clearBtn = el("button", "text-btn", "Clear", { type: "button", id: "wcag-clear-code" });
  clearBtn.addEventListener("click", () => {
    st.selfAuditActive = false;
    st.liveDocsStatus = "";
    st.fixtureId = "";
    syncFixtureButtons();
    syncSelfAuditBanner();
    htmlEditor.setValue("");
    cssEditor.setValue("");
    runAudit(true);
    setBufferTab("html");
    htmlEditor.focus();
  });

  const editorPane = el("div", "scanner-editor-pane", [
    el("div", "pane-bar pane-bar-wrap", [
      bufferSwitch,
      el("div", "pane-bar-actions", [
        el("label", "filename-field", [el("span", "sr-only", "Virtual filename"), fileInputEl]),
        clearBtn,
      ]),
    ]),
    htmlEditor.root,
    cssEditor.root,
  ]);

  const previewBox = el("div", "wcag-preview-box", [
    el("div", "pane-bar", [el("span", "pane-label", "Sandboxed Live Preview (no scripts)"), probeStatusEl]),
    previewFrame,
  ]);

  const resultsPane = el("div", "scanner-results-pane", [
    el("div", "pane-bar", [summaryEl, metaEl]),
    selfAuditBanner,
    principleBarEl,
    findingsListEl,
  ]);

  const rightStack = el("div", "wcag-right-col", [resultsPane, previewBox]);
  const workspace = el("div", "wcag-workspace", [editorPane, rightStack]);

  const copyCliBtn = el(
    "button",
    "btn btn-secondary btn-sm btn-copy",
    [
      el("span", "copy-state copy-state-idle", "Copy CLI"),
      el("span", "copy-state copy-state-done", "Copied", { "aria-hidden": "true" }),
    ],
    { type: "button", id: "wcag-copy-cli" },
  );
  copyCliBtn.addEventListener("click", () =>
    void onCopy?.(cliCodeEl.textContent || "", copyCliBtn, "Copied wcag-scan CLI command"),
  );

  const cliBar = el("div", "scanner-cli-bar", [cliCodeEl, copyCliBtn]);

  const rulesListEl = el(
    "div",
    "atlas-list",
    WCAG_RULES.map((rule) => {
      const coord = WCAG_COORDS.get(rule.ruleId) || "W-00";
      const gBtn = el("button", "text-btn", `Open guide: ${rule.guideId} \u2192`, { type: "button" });
      gBtn.addEventListener("click", () => onOpenGuide?.(rule.guideId, gBtn));
      return el("article", "rule-row", [
        el("div", "rule-row-top", [
          el("h3", "rule-row-title", [
            el("span", "coord-chip", coord),
            el("span", `status-dot ${severityDotClass(rule.severity)}`, "", { "aria-hidden": "true" }),
            document.createTextNode(rule.ruleId),
          ]),
          el("div", "badge-row", [
            el("span", `badge ${badgeClassForSeverity(rule.severity)}`, `${rule.severity} · SC ${rule.criterion} (${rule.level})`),
            el("span", "badge", rule.principle),
          ]),
        ]),
        el("p", "rule-row-desc", `${rule.message} Remediation: ${rule.remediation}`),
        el("div", "rule-row-guards", [
          el("div", "", [el("strong", "", "Keep when: "), document.createTextNode(rule.keepWhen)]),
          el("div", "", [el("strong", "", "Drop when: "), document.createTextNode(rule.dropWhen)]),
        ]),
        el("div", "rule-row-actions", [gBtn]),
      ], { id: `wcag-rule-${rule.ruleId}`, tabindex: "-1" });
    }),
  );

  const disclosure = el(
    "details",
    "atlas-disclosure",
    [
      el("summary", "", `Browse all ${WCAG_RULES.length} WCAG 2.2 checks`),
      el("div", "disclosure-body", [rulesListEl]),
    ],
    { id: "wcag-rules-disclosure" },
  );

  container.replaceChildren(headerRow, controlsBar, workspace, cliBar, disclosure);
  setBufferTab("html");
  syncFixtureButtons();
  syncModeAndLevelButtons();
  syncSelfAuditBanner();
  runAudit(true);

  return {
    runLiveDocsAudit,
    jumpToRule(ruleId) {
      disclosure.open = true;
      requestAnimationFrame(() => {
        const target = document.getElementById(`wcag-rule-${ruleId}`);
        target?.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
        target?.focus({ preventScroll: true });
      });
    },
    onShow() {
      requestAnimationFrame(() => {
        probeIframeGeometry();
        (st.activeBuffer === "html" ? htmlEditor : cssEditor).syncScroll();
      });
    },
    syncState(opts = {}) {
      let changed = false;
      if (opts.fixtureId && fixtureButtons.has(opts.fixtureId) && opts.fixtureId !== st.fixtureId) {
        const fx = WCAG_FIXTURES.find((f) => f.id === opts.fixtureId);
        if (fx) {
          st.selfAuditActive = false;
          st.liveDocsStatus = "";
          st.fixtureId = fx.id;
          fileInputEl.value = fx.file;
          htmlEditor.setValue(fx.html);
          cssEditor.setValue(fx.css);
          changed = true;
        }
      }
      if ((opts.level === "AA" || opts.level === "AAA") && opts.level !== st.level) {
        st.level = opts.level;
        changed = true;
      }
      if ((opts.mode === "rendered" || opts.mode === "static") && opts.mode !== st.mode) {
        st.mode = opts.mode;
        changed = true;
      }
      if (changed) {
        syncFixtureButtons();
        syncModeAndLevelButtons();
        syncSelfAuditBanner();
        runAudit(true);
      }
    },
    getState() {
      return {
        fixtureId: st.selfAuditActive ? "" : st.fixtureId,
        level: st.level,
        mode: st.mode,
      };
    },
    focusWorkspace() {
      headingEl.focus();
    },
  };
}
