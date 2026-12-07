/* Frontier WCAG 2.2 Accessibility Studio (zero external dependencies, pure DOM construction) */
import { WCAG_RULES } from "./wcag-rules.js";
import { analyzeRenderedDocument, analyzeStaticSource, computeWcagScore } from "./wcag-analyzer.js";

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
:focus-visible { outline: 2px solid #1d4ed8; outline-offset: 2px; }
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

function el(tag, className, content, attrs) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (typeof content === "string") node.textContent = content;
  else if (Array.isArray(content)) node.append(...content);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "type" || k === "id") node[k] = v;
      else node.setAttribute(k, v);
    }
  }
  return node;
}

function clearNode(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function dotClassForSeverity(sev) {
  return sev === "error" ? "dot-fail" : sev === "warning" ? "dot-warn" : "dot-note";
}

function badgeClassForSeverity(sev) {
  return sev === "error" ? "badge-error" : sev === "warning" ? "badge-warning" : "badge-domain";
}

function buildSafeSrcdoc(htmlSource, cssSource) {
  const strippedScripts = (htmlSource || "").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  const cleanCss = (cssSource || "").replace(/<\/style>/gi, "");
  if (/<html[\s>]/i.test(strippedScripts)) {
    if (/<\/head>/i.test(strippedScripts)) {
      return strippedScripts.replace(/<\/head>/i, `<style>${cleanCss}</style></head>`);
    }
    return `<style>${cleanCss}</style>${strippedScripts}`;
  }
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" /><style>body{margin:12px;font-family:system-ui,sans-serif;}${cleanCss}</style></head><body>${strippedScripts}</body></html>`;
}

export function initWcagStudio({ container, onCopy, onOpenGuide, onNotify }) {
  if (!container) return { runLiveDocsAudit: () => {} };

  const st = {
    fixtureId: WCAG_FIXTURES[0].id,
    file: WCAG_FIXTURES[0].file,
    html: WCAG_FIXTURES[0].html,
    css: WCAG_FIXTURES[0].css,
    level: "AA",
    mode: "rendered",
    principle: "all",
    liveDocsStatus: "",
    liveDocsCache: null,
  };

  let debounceTimer = null;

  const scoreValEl = el("strong", "", "100", { id: "wcag-score-value" });
  const scoreGradeEl = el("span", "score-grade", "A+", { id: "wcag-score-grade" });
  const scoreFillEl = el("span", "score-meter-fill", "", { id: "wcag-score-fill" });
  const summaryEl = el("span", "pane-label", "0 findings", { id: "wcag-findings-summary" });
  const metaEl = el("span", "pane-meta", "22 rules", { id: "wcag-rule-count-meta" });
  const principleBarEl = el("div", "wcag-principle-bar", "", { role: "group", "aria-label": "Filter WCAG findings by principle" });
  const findingsListEl = el("div", "live-findings-list scroll-fade-y", "", { id: "wcag-findings-list" });
  const probeStatusEl = el("span", "pane-meta", "Sandboxed DOM probe ready", { id: "wcag-probe-status" });
  const cliCodeEl = el("code", "scanner-cli-code", "", { id: "wcag-cli-cmd" });

  const fileInputEl = el("input", "", "", {
    type: "text",
    id: "wcag-filename",
    spellcheck: "false",
    "aria-label": "Virtual filename for WCAG analysis",
  });
  fileInputEl.value = st.file;

  const htmlEditorEl = el("textarea", "code-editor wcag-code-editor", "", {
    id: "wcag-html-input",
    rows: "8",
    spellcheck: "false",
    placeholder: "Paste HTML, JSX, TSX, Vue, Svelte, or Astro markup...",
    "aria-label": "HTML or JSX source to audit",
  });
  htmlEditorEl.value = st.html;

  const cssEditorEl = el("textarea", "code-editor wcag-css-editor", "", {
    id: "wcag-css-input",
    rows: "5",
    spellcheck: "false",
    placeholder: "Paste stylesheet CSS rules for rendered CSSOM + contrast evaluation...",
    "aria-label": "CSS stylesheet to audit",
  });
  cssEditorEl.value = st.css;

  // Sandboxed preview iframe: allow-same-origin WITHOUT allow-scripts prevents pasted script execution
  const previewFrame = el("iframe", "wcag-preview-frame", "", {
    id: "wcag-preview-frame",
    title: "Sandboxed live WCAG geometry preview",
    sandbox: "allow-same-origin",
  });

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
      const controls = [...doc.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, [role="button"]')];
      let smallTargets = 0;
      for (const node of controls) {
        const rect = node.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && (rect.width < 24 || rect.height < 24)) {
          if (node.tagName === "A" && node.closest("p, li, dd, dt, blockquote, td")) continue;
          smallTargets++;
        }
      }
      const hasOverflow = win ? doc.documentElement.scrollWidth > win.innerWidth + 1 : false;
      probeStatusEl.textContent = `Live probe: ${controls.length} controls · ${smallTargets} < 24px · overflow ${hasOverflow ? "yes" : "0px"}`;
    } catch {
      probeStatusEl.textContent = "Sandboxed preview active";
    }
  }

  previewFrame.addEventListener("load", probeIframeGeometry);

  function evaluateCurrentInputs() {
    const file = (fileInputEl.value || "src/page.html").trim() || "src/page.html";
    let findings = [];
    if (st.mode === "rendered") {
      const cssList = st.css.trim() ? [st.css] : [];
      const res = analyzeRenderedDocument(file, st.html, cssList, { level: st.level, viewport: "desktop" });
      findings = res.findings;
    } else {
      findings = analyzeStaticSource(file, st.html, { level: st.level });
      if (st.css.trim()) {
        findings = findings.concat(analyzeStaticSource("styles/preview.css", st.css, { level: st.level }));
      }
    }
    return findings;
  }

  function renderFindingsAndScore(findings) {
    const scoreData = computeWcagScore(findings);
    scoreValEl.textContent = String(scoreData.score);
    scoreGradeEl.textContent = scoreData.grade;
    if (scoreData.score >= 90) delete scoreGradeEl.dataset.tier;
    else scoreGradeEl.dataset.tier = scoreData.score >= 70 ? "warn" : "fail";

    scoreFillEl.style.transform = `scaleX(${scoreData.score / 100})`;
    scoreFillEl.style.backgroundColor = scoreData.score >= 90 ? "var(--success)" : scoreData.score >= 70 ? "var(--warning)" : "var(--danger)";

    const countsByPrinciple = { all: findings.length, perceivable: 0, operable: 0, understandable: 0, robust: 0 };
    for (const f of findings) {
      if (countsByPrinciple[f.principle] !== undefined) countsByPrinciple[f.principle]++;
    }

    clearNode(principleBarEl);
    for (const p of PRINCIPLES) {
      const active = st.principle === p.id;
      const btn = el("button", `pill-btn${active ? " active" : ""}`, `${p.label} (${countsByPrinciple[p.id] ?? 0})`, {
        type: "button",
        "aria-pressed": active ? "true" : "false",
      });
      btn.addEventListener("click", () => {
        st.principle = p.id;
        renderFindingsAndScore(findings);
      });
      principleBarEl.appendChild(btn);
    }

    const visible = st.principle === "all" ? findings : findings.filter((f) => f.principle === st.principle);
    summaryEl.textContent = `${findings.length} ${findings.length === 1 ? "finding" : "findings"}`;
    metaEl.textContent = st.liveDocsStatus || `${st.level} · ${st.mode}`;

    clearNode(findingsListEl);
    if (visible.length === 0) {
      findingsListEl.appendChild(
        el("div", "finding-clean", [
          el("strong", "", findings.length === 0 ? `Zero WCAG 2.2 ${st.level} findings` : `No ${st.principle} findings`),
          el("p", "", findings.length === 0
            ? "All 22 Perceivable, Operable, Understandable, and Robust checks passed."
            : "Switch principle filter to All to inspect findings in other categories."),
        ]),
      );
      return;
    }

    for (const f of visible) {
      const guideBtn = el("button", "text-btn", "Open WCAG guide →", { type: "button" });
      guideBtn.addEventListener("click", () => onOpenGuide?.(f.guideId || "wcag-accessibility-engineering", guideBtn));

      const metaBadges = el("div", "wcag-finding-meta", [
        el("span", `badge ${badgeClassForSeverity(f.severity)}`, `SC ${f.criterion} · ${f.level}`),
        el("span", "badge", f.principle),
        ...(f.selector ? [el("span", "badge badge-mono", f.selector)] : []),
      ]);

      const children = [
        el("div", "finding-head", [
          el("div", "finding-rule-wrap", [
            el("span", `status-dot ${dotClassForSeverity(f.severity)}`, "", { "aria-hidden": "true" }),
            el("span", "finding-rule-id", f.ruleId),
          ]),
          el("span", "finding-line", `line ${f.line}`),
        ]),
        metaBadges,
        el("p", "finding-msg", f.detail ? `${f.message} (${f.detail})` : f.message),
        el("p", "wcag-remediation", `Fix: ${f.remediation}`),
        el("div", "finding-foot", [
          el("span", "finding-guard", `Drop guard: ${f.dropWhen}`),
          guideBtn,
        ]),
      ];
      findingsListEl.appendChild(el("article", "finding-item", children));
    }
  }

  function runAudit(updatePreview = true) {
    st.liveDocsStatus = "";
    st.file = fileInputEl.value;
    st.html = htmlEditorEl.value;
    st.css = cssEditorEl.value;
    updateCliCommand();
    const findings = evaluateCurrentInputs();
    renderFindingsAndScore(findings);
    if (updatePreview) {
      previewFrame.srcdoc = buildSafeSrcdoc(st.html, st.css);
    }
  }

  async function runLiveDocsAudit() {
    try {
      if (!st.liveDocsCache) {
        const [htmlRes, cssRes] = await Promise.all([fetch("./index.html"), fetch("./styles.css")]);
        if (!htmlRes.ok || !cssRes.ok) throw new Error("Unable to fetch ./index.html and ./styles.css");
        st.liveDocsCache = { html: await htmlRes.text(), css: await cssRes.text() };
      }
      const overflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
      const res = analyzeRenderedDocument("docs/index.html", st.liveDocsCache.html, [st.liveDocsCache.css], {
        level: st.level,
        viewport: window.innerWidth <= 760 ? "mobile" : "desktop",
      });
      st.liveDocsStatus = `Live docs/index.html · ${res.nodeCount} nodes · ${overflowPx}px overflow`;
      fileInputEl.value = "docs/index.html";
      htmlEditorEl.value = st.liveDocsCache.html;
      cssEditorEl.value = st.liveDocsCache.css;
      st.principle = "all";
      renderFindingsAndScore(res.findings);
      previewFrame.srcdoc = buildSafeSrcdoc(st.liveDocsCache.html, st.liveDocsCache.css);
      onNotify?.(`Live docs/index.html WCAG ${st.level} audit: ${res.findings.length} findings, ${overflowPx}px overflow`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onNotify?.(`Live docs audit failed (${msg})`, "error");
    }
  }

  // Build Panel Structure
  const headerRow = el("div", "panel-header-row", [
    el("div", "", [
      el("h2", "panel-heading", "Siteimprove-Style WCAG 2.2 Accessibility & Digital Quality Studio"),
      el("p", "panel-sub", "Zero-dependency static + rendered CSSOM, 0–100 POUR conformance score, AccName 1.2, target size, and link-quality checks."),
    ]),
    el("div", "score-inline", [
      el("div", "score-inline-top", [
        el("span", "score-num", [scoreValEl, el("span", "score-den", "/100")]),
        scoreGradeEl,
      ]),
      el("div", "score-meter", [scoreFillEl], { "aria-hidden": "true" }),
    ], { id: "wcag-score-readout", "aria-live": "polite" }),
  ]);

  const fixtureStrip = el("div", "preset-strip scroll-fade-x", "", { role: "group", "aria-label": "WCAG sample fixtures" });
  function syncFixtureButtons() {
    for (const b of fixtureStrip.querySelectorAll(".pill-btn")) {
      const active = b.dataset.fixtureId === st.fixtureId;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    }
  }
  for (const fx of WCAG_FIXTURES) {
    const active = fx.id === st.fixtureId;
    const btn = el("button", `pill-btn${active ? " active" : ""}`, fx.label, {
      type: "button",
      "aria-pressed": active ? "true" : "false",
    });
    btn.dataset.fixtureId = fx.id;
    btn.addEventListener("click", () => {
      st.fixtureId = fx.id;
      st.principle = "all";
      fileInputEl.value = fx.file;
      htmlEditorEl.value = fx.html;
      cssEditorEl.value = fx.css;
      syncFixtureButtons();
      runAudit(true);
    });
    fixtureStrip.appendChild(btn);
  }

  const levelSwitch = el("div", "segmented-switch", "", { role: "group", "aria-label": "WCAG conformance level" });
  for (const lvl of ["AA", "AAA"]) {
    const active = st.level === lvl;
    const btn = el("button", `seg-btn${active ? " active" : ""}`, `Level ${lvl}`, {
      type: "button",
      "aria-pressed": active ? "true" : "false",
    });
    btn.addEventListener("click", () => {
      st.level = lvl;
      for (const sib of levelSwitch.querySelectorAll(".seg-btn")) {
        const isMe = sib === btn;
        sib.classList.toggle("active", isMe);
        sib.setAttribute("aria-pressed", isMe ? "true" : "false");
      }
      if (st.liveDocsStatus) void runLiveDocsAudit();
      else runAudit(false);
    });
    levelSwitch.appendChild(btn);
  }

  const modeSwitch = el("div", "segmented-switch", "", { role: "group", "aria-label": "WCAG analysis mode" });
  for (const [id, label] of [["rendered", "Rendered DOM+CSSOM"], ["static", "Static Source"]]) {
    const active = st.mode === id;
    const btn = el("button", `seg-btn${active ? " active" : ""}`, label, {
      type: "button",
      "aria-pressed": active ? "true" : "false",
    });
    btn.addEventListener("click", () => {
      st.mode = id;
      for (const sib of modeSwitch.querySelectorAll(".seg-btn")) {
        const isMe = sib === btn;
        sib.classList.toggle("active", isMe);
        sib.setAttribute("aria-pressed", isMe ? "true" : "false");
      }
      runAudit(false);
    });
    modeSwitch.appendChild(btn);
  }

  const liveDocsBtn = el("button", "btn btn-secondary btn-sm", "Audit Live Docs Page (DOM)", {
    type: "button",
    id: "wcag-audit-live-docs",
  });
  liveDocsBtn.addEventListener("click", () => void runLiveDocsAudit());

  const controlsBar = el("div", "wcag-toolbar", [
    fixtureStrip,
    el("div", "wcag-toolbar-group", [modeSwitch, levelSwitch, liveDocsBtn]),
  ]);

  const clearBtn = el("button", "text-btn", "Clear", { type: "button", id: "wcag-clear-code" });
  clearBtn.addEventListener("click", () => {
    st.fixtureId = "";
    syncFixtureButtons();
    htmlEditorEl.value = "";
    cssEditorEl.value = "";
    runAudit(true);
    htmlEditorEl.focus();
  });

  const editorPane = el("div", "scanner-editor-pane", [
    el("div", "pane-bar", [
      el("label", "filename-field", [el("span", "sr-only", "Virtual filename"), fileInputEl]),
      el("div", "pane-bar-actions", [clearBtn]),
    ]),
    el("div", "wcag-editors-stack", [htmlEditorEl, cssEditorEl]),
  ]);

  const resultsPane = el("div", "scanner-results-pane", [
    el("div", "pane-bar", [summaryEl, metaEl]),
    principleBarEl,
    findingsListEl,
  ], { "aria-live": "polite" });

  const workspace = el("div", "wcag-workspace", [editorPane, resultsPane]);

  const previewBox = el("div", "wcag-preview-box", [
    el("div", "pane-bar", [el("span", "pane-label", "Sandboxed Live Preview (no scripts)"), probeStatusEl]),
    previewFrame,
  ]);

  const copyCliBtn = el("button", "btn btn-secondary btn-sm btn-copy", [
    el("span", "copy-state copy-state-idle", "Copy CLI"),
    el("span", "copy-state copy-state-done", "Copied", { "aria-hidden": "true" }),
  ], { type: "button", id: "wcag-copy-cli" });
  copyCliBtn.addEventListener("click", () => void onCopy?.(cliCodeEl.textContent || "", copyCliBtn, "Copied wcag-scan CLI command"));

  const cliBar = el("div", "scanner-cli-bar", [cliCodeEl, copyCliBtn]);

  const rulesListEl = el("div", "editorial-list", WCAG_RULES.map((rule) => {
    const gBtn = el("button", "text-btn", `Open guide: ${rule.guideId} →`, { type: "button" });
    gBtn.addEventListener("click", () => onOpenGuide?.(rule.guideId, gBtn));
    return el("article", "rule-row", [
      el("div", "rule-row-top", [
        el("h3", "rule-row-title", [
          el("span", `status-dot ${dotClassForSeverity(rule.severity)}`, "", { "aria-hidden": "true" }),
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
    ]);
  }));

  const disclosure = el("details", "quiet-disclosure", [
    el("summary", "", `Browse all ${WCAG_RULES.length} WCAG 2.2 checks`),
    el("div", "disclosure-body", [rulesListEl]),
  ], { id: "wcag-rules-disclosure" });

  const scheduleRun = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => runAudit(true), 90);
  };
  htmlEditorEl.addEventListener("input", scheduleRun);
  cssEditorEl.addEventListener("input", scheduleRun);
  fileInputEl.addEventListener("input", scheduleRun);

  clearNode(container);
  container.append(headerRow, controlsBar, workspace, previewBox, cliBar, disclosure);
  runAudit(true);

  return { runLiveDocsAudit };
}
