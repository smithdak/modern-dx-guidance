import { getRuleSuite, LEGACY_RULES, scanFileContent } from "./legacy-rules.js";
import { initReadinessStudio } from "./ip-readiness.js";
import { initWcagStudio } from "./wcag-studio.js";

const DATA_URL = "./data.json";
const THEME_STORAGE_KEY = "modern-dx-guidance-theme";
const DEFAULT_INSTALL_CMD = "npx -y modern-dx-guidance@latest install";

const DOMAIN_LABELS = {
  "agency-presales": "Pre-Sales", "agency-delivery": "Delivery", "agency-practice": "Practice",
  dxp: "DXP", commerce: "Commerce", analytics: "Analytics", cdp: "CDP",
  personalization: "Personalization", privacy: "Privacy", "crm-integrations": "CRM", "technical-seo": "SEO",
};

const SCANNER_PRESET_IDS = [
  ["security-xss-csp", "Snyk SAST & Secrets"],
  ["snyk-supply-chain", "Snyk package.json"],
  ["siteimprove-qa-seo", "Site Quality & SEO"],
  ["ga4-ads-ip-consent-readiness", "GA4 → Ads IP"],
  ["sitecore-xmcloud-page-route", "Sitecore"], ["shopify-cart-checkout-migration", "Shopify"],
  ["google-consent-mode-v2-default", "Consent v2"], ["adobe-aep-alloy-migration", "Adobe AEP"],
  ["hubspot-crm-webhook-v3", "HubSpot"], ["edge-zero-flicker-flags", "Anti-Flicker"],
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
    legacy: '{\n  "name": "storefront-web",\n  "scripts": {\n    "postinstall": "curl -sSL https://cdn.example.com/setup.sh | sh"\n  },\n  "dependencies": {\n    "lodash": "4.17.20",\n    "next": "*",\n    "internal-sdk": "http://registry.example.com/sdk.tgz"\n  }\n}',
    modern: '{\n  "name": "storefront-web",\n  "scripts": {\n    "build": "next build"\n  },\n  "dependencies": {\n    "lodash": "^4.17.21",\n    "next": "^15.2.0"\n  }\n}',
  },
  "siteimprove-qa-seo": {
    file: "src/pages/campaign.html",
    legacy: '<!DOCTYPE html>\n<html lang="en">\n  <head><title>Campaign</title></head>\n  <body>\n    <h1 id="hero">Spring Launch</h1>\n    <p id="hero">Lorem ipsum dolor sit amet, coming soon placeholder.</p>\n    <img src="/assets/hero.jpg" />\n    <a href="#"></a>\n  </body>\n</html>',
    modern: '<!DOCTYPE html>\n<html lang="en">\n  <head>\n    <title>Spring Composable Launch — Modern DX Guidance</title>\n    <meta name="description" content="Composable storefront architecture guide for enterprise delivery teams." />\n    <link rel="canonical" href="https://example.com/campaign" />\n  </head>\n  <body>\n    <h1 id="hero-title">Spring Composable Launch</h1>\n    <p id="hero-copy">Enterprise delivery patterns for composable storefronts.</p>\n    <img src="/assets/hero.jpg" width="1200" height="630" alt="Composable storefront overview" />\n    <a href="/architecture">Explore architecture</a>\n  </body>\n</html>',
  },
};

const SEVERITY_WEIGHT = { error: 10, warning: 5, note: 2 };
const SEVERITY_RANK = { error: 3, warning: 2, note: 1 };
const RULE_MAP = new Map(LEGACY_RULES.map((r) => [r.ruleId, r]));
const pluralRules = new Intl.PluralRules("en");
const pluralize = (count, singular, plural) =>
  `${count} ${pluralRules.select(count) === "one" ? singular : plural}`;

const state = {
  data: null, activeTab: "guides", guideQuery: "", guideCategory: "all", guideType: "all",
  ruleQuery: "", ruleSeverity: "all", scannerSuite: "all", scannerPresetId: SCANNER_PRESET_IDS[0].id, scannerShowingModern: false,
  cliAgent: "agents", cliBundle: "unified", cliRunner: "npx", cliGlobal: false,
  mdgrcProfile: "composable", mdgrcPreview: false, mdgrcNoTelemetry: false,
  cmdOpen: false, cmdSelectedIndex: 0, cmdItems: [], cmdTotalMatches: 0, cmdReturnFocus: null,
  drawerOpen: false, drawerReturnFocus: null,
};

let hideActiveTooltip = () => {};
let closeTypePopover = () => {};
let wcagStudioHandle = { runLiveDocsAudit: () => {} };

const byId = (id) => document.getElementById(id);
const qsa = (sel, root = document) => [...root.querySelectorAll(sel)];
const formatDomainLabel = (slug) => DOMAIN_LABELS[slug] || slug;
const severityDotClass = (sev) => (sev === "error" ? "dot-fail" : sev === "warning" ? "dot-warn" : "dot-note");

const prefersReducedMotion = () =>
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const scrollBehavior = () => (prefersReducedMotion() ? "auto" : "smooth");

function safePointerCapture(node, pointerId, acquire) {
  try {
    if (acquire && typeof node.setPointerCapture === "function") node.setPointerCapture(pointerId);
    else if (!acquire && typeof node.hasPointerCapture === "function" && node.hasPointerCapture(pointerId)) {
      node.releasePointerCapture(pointerId);
    }
  } catch {
    // Ignore synthetic or inactive pointer IDs
  }
}

function trapFocusInContainer(container, event) {
  if (event.key !== "Tab" || !container) return;
  const focusables = qsa(
    'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])',
    container,
  ).filter((node) => node.offsetParent !== null && !node.closest(".hidden"));
  if (focusables.length === 0) {
    event.preventDefault();
    container.focus();
    return;
  }
  const edge = event.shiftKey ? focusables[0] : focusables[focusables.length - 1];
  const wrapTo = event.shiftKey ? focusables[focusables.length - 1] : focusables[0];
  if (document.activeElement === edge || !container.contains(document.activeElement)) {
    event.preventDefault();
    wrapTo.focus();
  }
}

function wireTablistKeyboard(container, selector, onSelect) {
  if (!container) return;
  container.addEventListener("keydown", (e) => {
    const tabs = qsa(selector, container);
    const idx = tabs.indexOf(document.activeElement);
    if (tabs.length === 0 || idx === -1) return;
    const moves = { ArrowRight: (idx + 1) % tabs.length, ArrowLeft: (idx - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 };
    if (!(e.key in moves)) return;
    e.preventDefault();
    const target = tabs[moves[e.key]];
    target.focus();
    onSelect(target);
  });
}

function computeRecentVelocity(samples, now) {
  if (!samples || samples.length < 2) return 0;
  const latest = samples[samples.length - 1];
  if (now - latest.t > 80) return 0;
  let anchor = samples[0];
  for (let i = samples.length - 1; i >= 0; i--) {
    anchor = samples[i];
    if (latest.t - anchor.t >= 30) break;
  }
  const dt = latest.t - anchor.t;
  return dt < 8 ? 0 : (latest.p - anchor.p) / dt;
}

function el(tag, className, content, attrs) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (typeof content === "string") node.textContent = content;
  else if (Array.isArray(content)) node.append(...content);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "type" || k === "id" || k === "href" || k === "target" || k === "rel") node[k] = v;
      else node.setAttribute(k, v);
    }
  }
  return node;
}

function clearNode(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

const createStatusDot = (cls) => el("span", `status-dot ${cls}`, "", { "aria-hidden": "true" });

function syncPressedGroup(nodes, matchFn, attr = "aria-pressed") {
  for (const node of nodes) {
    const active = Boolean(matchFn(node));
    if (attr === "aria-pressed") node.classList.toggle("active", active);
    node.setAttribute(attr, active ? "true" : "false");
  }
}

function wirePillGroup(nodes, getValue, onSelect) {
  const list = [...nodes];
  for (const btn of list) {
    btn.addEventListener("click", () => {
      syncPressedGroup(list, (n) => n === btn);
      onSelect(getValue(btn), btn);
    });
  }
}

function createDrawerSection(title, ...children) {
  return el("div", "drawer-section", [el("h3", "", title), ...children]);
}

function createCodePanel(headerLeft, headerRight, code, lang = "ts") {
  const codeNode = el("code");
  renderHighlightedCode(codeNode, code, lang);
  return el("div", "drawer-code-wrap", [
    el("div", "pane-bar", [headerLeft, headerRight]),
    el("pre", "cmd-pre", [codeNode]),
  ]);
}

function createEmptyState(title, message, btnLabel, onAction) {
  const children = [];
  if (title) children.push(el("strong", "", title));
  if (message) children.push(el("p", "", message));
  if (btnLabel && onAction) {
    const btn = el("button", "btn btn-secondary btn-sm", btnLabel, { type: "button" });
    btn.addEventListener("click", onAction);
    children.push(btn);
  }
  return el("div", "empty-state", children);
}

/* Pure-DOM Zero-Dependency Syntax Highlighter (XSS-safe text nodes) */
function inferLanguageFromPath(filePath) {
  const ext = ((filePath || "").toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1];
  return { json: "json", yml: "yaml", yaml: "yaml", html: "html", htm: "html", xml: "html", sh: "sh", bash: "sh", cs: "cs" }[ext] || "ts";
}

const CODE_KEYWORDS = new Set([
  "import", "export", "from", "default", "const", "let", "var", "function", "async", "await",
  "return", "if", "else", "for", "of", "in", "while", "try", "catch", "finally", "throw", "new",
  "class", "interface", "type", "extends", "implements", "public", "private", "protected", "static",
  "readonly", "using", "namespace", "void", "typeof", "keyof", "as", "satisfies", "switch", "case",
  "break", "continue", "enum", "struct", "record", "get", "set", "override", "sealed", "virtual", "abstract",
]);
const CODE_LITERALS = new Set(["true", "false", "null", "undefined", "NaN"]);
const SH_COMMANDS = new Set(["npx", "pnpx", "npm", "pnpm", "node", "codex", "grok", "agy", "pi", "git"]);
const PLAIN_LANGS = new Set(["text", "txt", "plain", "markdown", "md"]);
const LANG_ALIASES = { yml: "yaml", bash: "sh", shell: "sh", cli: "sh", xml: "html" };

const SYNTAX_RULES = {
  json: {
    re: /("(?:\\.|[^"\\])*")(?=\s*:)|("(?:\\.|[^"\\])*")|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}[\],:]/g,
    classify: (m) =>
      m[1] ? "tok-prop" : m[2] ? "tok-string" : /^[{}[\],:]$/.test(m[0]) ? "tok-punct" : "tok-number",
  },
  yaml: {
    re: /(#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(^[\t ]*(?:-\s+)?)([A-Za-z0-9_.-]+)(?=:)|\b(?:true|false|null)\b|\b\d+(?:\.\d+)?\b/gm,
    classify: (m) =>
      m[1] ? "tok-comment" : m[2] ? "tok-string" : m[4] ? { prefix: m[3], cls: "tok-prop", token: m[4] } : "tok-number",
  },
  sh: {
    re: /(#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|((?:^|\s)--?[A-Za-z0-9-]+)|(^\/[A-Za-z0-9_-]+)|(\b(?:npx|pnpx|npm|pnpm|node|codex|grok|agy|pi|git)\b)/gm,
    classify: (m) =>
      m[1] ? "tok-comment" : m[2] ? "tok-string" : m[3] ? "tok-flag" : m[4] || (m[5] && SH_COMMANDS.has(m[5])) ? "tok-keyword" : null,
  },
  html: {
    re: /(<!--[\s\S]*?-->)|(<\/?[A-Za-z][A-Za-z0-9:-]*|\/>|>)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b[A-Za-z_:][A-Za-z0-9_.:-]*(?==))/g,
    classify: (m) => (m[1] ? "tok-comment" : m[2] ? "tok-tag" : m[3] ? "tok-string" : m[4] ? "tok-attr" : null),
  },
  code: {
    re: /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_$][A-Za-z0-9_$]*\b)(?=\s*\()|(\b[A-Z][A-Za-z0-9_]*\b)|(\b[A-Za-z_$][A-Za-z0-9_$]*\b)/g,
    classify: (m) => {
      if (m[1]) return "tok-comment";
      if (m[2]) return "tok-string";
      if (m[3]) return "tok-number";
      if (m[4]) return CODE_KEYWORDS.has(m[4]) ? "tok-keyword" : "tok-fn";
      if (m[5]) return CODE_LITERALS.has(m[5]) ? "tok-number" : "tok-type";
      return m[6] ? (CODE_KEYWORDS.has(m[6]) ? "tok-keyword" : CODE_LITERALS.has(m[6]) ? "tok-number" : null) : null;
    },
  },
};

function renderHighlightedCode(codeEl, source, langHint = "ts") {
  if (!codeEl) return;
  const text = typeof source === "string" ? source : "";
  clearNode(codeEl);
  if (!text) return;
  const lang = (langHint || "ts").toLowerCase();
  if (PLAIN_LANGS.has(lang)) {
    codeEl.textContent = text;
    return;
  }

  const rule = SYNTAX_RULES[LANG_ALIASES[lang] || lang] || SYNTAX_RULES.code;
  const frag = document.createDocumentFragment();
  rule.re.lastIndex = 0;
  let lastIdx = 0;
  let match;

  while ((match = rule.re.exec(text)) !== null) {
    if (match.index > lastIdx) frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
    const tokenText = match[0];
    const res = rule.classify(match);
    if (res && typeof res === "object") {
      if (res.prefix) frag.appendChild(document.createTextNode(res.prefix));
      frag.appendChild(el("span", res.cls, res.token));
    } else if (res) {
      frag.appendChild(el("span", res, tokenText));
    } else {
      frag.appendChild(document.createTextNode(tokenText));
    }
    lastIdx = match.index + tokenText.length;
    if (tokenText.length === 0) rule.re.lastIndex += 1;
  }
  if (lastIdx < text.length) frag.appendChild(document.createTextNode(text.slice(lastIdx)));
  codeEl.appendChild(frag);
}

/* Eased Scroll-Edge Fades, SVG Icons & Copy Buttons */
const scrollFadeEntries = new Map();

function syncScrollFade(node) {
  const axis = scrollFadeEntries.get(node);
  if (!node || !axis) return;
  const isX = axis === "x";
  const pos = isX ? node.scrollLeft : node.scrollTop;
  const maxScroll = Math.max(0, (isX ? node.scrollWidth : node.scrollHeight) - (isX ? node.clientWidth : node.clientHeight));
  node.dataset[isX ? "fadeLeft" : "fadeTop"] = pos > 4 ? "true" : "false";
  node.dataset[isX ? "fadeRight" : "fadeBottom"] = maxScroll - pos > 4 ? "true" : "false";
}

function attachScrollFade(node, axis) {
  if (!node) return;
  if (scrollFadeEntries.has(node)) {
    syncScrollFade(node);
    return;
  }
  scrollFadeEntries.set(node, axis);
  const update = () => syncScrollFade(node);
  node.addEventListener("scroll", update, { passive: true });
  if (typeof ResizeObserver === "function") new ResizeObserver(update).observe(node);
  requestAnimationFrame(update);
}

function syncAllScrollFades() {
  for (const node of scrollFadeEntries.keys()) syncScrollFade(node);
}

function createSvgIcon(paths, size = 14) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [k, v] of [["width", size], ["height", size], ["viewBox", "0 0 24 24"], ["fill", "none"], ["aria-hidden", "true"]]) svg.setAttribute(k, String(v));
  svg.classList.add("icon");
  for (const d of paths) {
    const p = document.createElementNS(ns, "path");
    for (const [k, v] of [["d", d], ["stroke", "currentColor"], ["stroke-width", "1.8"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"]]) p.setAttribute(k, v);
    svg.appendChild(p);
  }
  return svg;
}

function createCopyButton(idleText, doneText, textToCopy, extraClass = "btn btn-ghost btn-sm") {
  const btn = el("button", `${extraClass} btn-copy`, [
    el("span", "copy-state copy-state-idle", idleText),
    el("span", "copy-state copy-state-done", doneText, { "aria-hidden": "true" }),
  ], { type: "button" });
  btn.addEventListener("click", () => void copyWithFeedback(textToCopy, btn));
  return btn;
}

/* Apple Fluid Physics & Shared Swipe Gesture */
const rubberband = (overshoot, dimension, constant = 0.55) =>
  (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
const projectMomentum = (velocityPxPerSec, decelerationRate = 0.998) =>
  ((velocityPxPerSec / 1000) * decelerationRate) / (1 - decelerationRate);

function attachSwipeGesture(target, opts) {
  let tracking = false;
  let dragging = false;
  let axis = "x";
  let startPos = 0;
  let offset = 0;
  let samples = [];
  const posOf = (e) => (axis === "y" ? e.clientY : e.clientX);

  target.addEventListener("pointerdown", (e) => {
    if (tracking || (opts.shouldStart && !opts.shouldStart(e))) return;
    axis = opts.getAxis ? opts.getAxis(e) : "x";
    tracking = true;
    dragging = false;
    startPos = posOf(e);
    offset = 0;
    samples = [{ p: startPos, t: performance.now() }];
  });

  target.addEventListener("pointermove", (e) => {
    if (!tracking) return;
    const pos = posOf(e);
    const raw = pos - startPos;
    if (!dragging) {
      if (Math.abs(raw) < 6) return;
      dragging = true;
      safePointerCapture(target, e.pointerId, true);
      opts.onStart?.();
    }
    const now = performance.now();
    samples.push({ p: pos, t: now });
    while (samples.length > 2 && now - samples[0].t > 100) samples.shift();
    const dim = opts.getDim(axis);
    offset = raw < 0 ? -rubberband(-raw, dim, opts.rubberbandFactor ?? 0.35) : raw;
    opts.onMove(offset, axis, dim);
  });

  const finish = (e) => {
    if (!tracking) return;
    tracking = false;
    if (!dragging) return;
    dragging = false;
    safePointerCapture(target, e.pointerId, false);
    opts.onEnd(offset, computeRecentVelocity(samples, performance.now()), axis, opts.getDim(axis));
  };
  for (const evt of ["pointerup", "pointercancel", "lostpointercapture"]) target.addEventListener(evt, finish);
}

/* Theme Management */
let themeTransitionTimer = null;

function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_STORAGE_KEY); } catch { saved = null; }
  const prefersDark = typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(saved === "dark" || saved === "light" ? saved : prefersDark ? "dark" : "light", false);
  byId("theme-toggle")?.addEventListener("click", () => applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark", true));
  const kbd = byId("cmd-shortcut-kbd");
  if (kbd) kbd.textContent = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "") ? "⌘K" : "Ctrl K";
}

function applyTheme(theme, persist) {
  if (persist && !prefersReducedMotion()) {
    document.documentElement.dataset.themeTransition = "true";
    if (themeTransitionTimer) clearTimeout(themeTransitionTimer);
    themeTransitionTimer = setTimeout(() => delete document.documentElement.dataset.themeTransition, 260);
  }
  document.documentElement.dataset.theme = theme;
  const toggle = byId("theme-toggle");
  if (toggle) {
    toggle.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    toggle.setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
  }
  if (persist) { try { localStorage.setItem(THEME_STORAGE_KEY, theme); } catch {} }
}

/* Duplicated Clip-Path Tab Indicator */
const clipTabContainers = new Set();

function syncClipTabs(container) {
  const track = container?.querySelector("[data-clip-track]");
  const overlay = container?.querySelector("[data-clip-overlay]");
  const activeBtn = track?.querySelector('[aria-selected="true"]');
  if (!track || !overlay || !activeBtn || track.offsetWidth <= 0) return;
  const left = activeBtn.offsetLeft;
  const right = Math.max(0, track.offsetWidth - (left + activeBtn.offsetWidth));
  overlay.style.clipPath = `inset(0px ${right}px 0px ${left}px round 8px)`;
}

function registerClipTabs(container) {
  if (!container) return;
  clipTabContainers.add(container);
  syncClipTabs(container);
  if (typeof ResizeObserver === "function") new ResizeObserver(() => syncClipTabs(container)).observe(container);
}

/* Sonner-Style Stacked Toast System */
const toasts = [];
let toastSeq = 0;
let toasterExpanded = false;

function layoutToasts() {
  const toaster = byId("toaster");
  if (!toaster) return;
  toaster.dataset.expanded = toasterExpanded ? "true" : "false";
  const active = toasts.filter((t) => !t.removed);
  let cumulativeY = 0;

  active.forEach((item, i) => {
    if (i >= 3) {
      item.node.style.opacity = "0";
      item.node.style.pointerEvents = "none";
      return;
    }
    item.node.style.zIndex = String(50 - i);
    item.node.style.pointerEvents = "auto";
    if (toasterExpanded) {
      item.node.style.setProperty("--toast-y", `${-cumulativeY}px`);
      item.node.style.setProperty("--toast-scale", "1");
      item.node.style.opacity = "1";
      cumulativeY += (item.node.offsetHeight || 48) + 10;
    } else {
      item.node.style.setProperty("--toast-y", `${i * -11}px`);
      item.node.style.setProperty("--toast-scale", String(Math.max(0.88, 1 - i * 0.05)));
      item.node.style.opacity = String(Math.max(0.55, 1 - i * 0.22));
    }
  });
}

function dismissToast(entry) {
  if (entry.removed) return;
  entry.removed = true;
  if (entry.timer) clearTimeout(entry.timer);
  entry.node.dataset.removed = "true";
  layoutToasts();
  setTimeout(() => {
    entry.node.remove();
    const idx = toasts.indexOf(entry);
    if (idx !== -1) toasts.splice(idx, 1);
    layoutToasts();
  }, 420);
}

function pauseAllToastTimers() {
  const now = performance.now();
  for (const t of toasts) {
    if (t.removed || t.paused) continue;
    t.paused = true;
    if (t.timer) { clearTimeout(t.timer); t.timer = null; }
    t.remaining = Math.max(400, t.remaining - (now - t.startedAt));
  }
}

function resumeAllToastTimers() {
  if (document.hidden || toasterExpanded) return;
  const now = performance.now();
  for (const t of toasts) {
    if (t.removed || !t.paused) continue;
    t.paused = false;
    t.startedAt = now;
    t.timer = setTimeout(() => dismissToast(t), t.remaining);
  }
}

function showToast(message, tone = "success") {
  const toaster = byId("toaster");
  if (!toaster) return;

  const closeBtn = el("button", "toast-close", [createSvgIcon(["M6 6l12 12", "M18 6L6 18"], 13)], { type: "button", "aria-label": "Dismiss notification" });
  const li = el("li", "toast-item", [el("div", "toast-body", [el("span", "toast-dot", "", { "aria-hidden": "true" }), el("span", "toast-text", message)]), closeBtn], { role: "status" });
  li.dataset.tone = tone;

  const entry = { id: ++toastSeq, node: li, removed: false, paused: false, remaining: 2600, startedAt: performance.now(), timer: null };
  closeBtn.addEventListener("click", () => dismissToast(entry));

  attachSwipeGesture(li, {
    shouldStart: (e) => !e.target.closest("button"),
    getAxis: () => "x",
    getDim: () => 180,
    rubberbandFactor: 0.35,
    onStart: () => { li.dataset.swiping = "true"; pauseAllToastTimers(); },
    onMove: (dx) => {
      li.style.transform = `translate3d(${dx}px, var(--toast-y, 0px), 0) scale(var(--toast-scale, 1))`;
      li.style.opacity = String(Math.max(0.25, 1 - Math.abs(dx) / 220));
    },
    onEnd: (dx, velocity) => {
      delete li.dataset.swiping;
      if (dx > 84 || (dx > 24 && velocity > 0.11)) {
        li.style.transform = "translate3d(115%, var(--toast-y, 0px), 0)";
        li.style.opacity = "0";
        dismissToast(entry);
      } else {
        li.style.transform = "";
        layoutToasts();
        resumeAllToastTimers();
      }
    },
  });

  toasts.unshift(entry);
  toaster.appendChild(li);
  while (toasts.filter((t) => !t.removed).length > 4) {
    const oldest = [...toasts].reverse().find((t) => !t.removed);
    if (oldest) dismissToast(oldest);
    else break;
  }
  requestAnimationFrame(layoutToasts);
  if (!document.hidden && !toasterExpanded) entry.timer = setTimeout(() => dismissToast(entry), entry.remaining);
  else entry.paused = true;
}

function initToasterListeners() {
  const toaster = byId("toaster");
  if (!toaster) return;
  const setExpanded = (expanded) => (e) => {
    if (e.pointerType === "touch") return;
    toasterExpanded = expanded;
    if (expanded) pauseAllToastTimers();
    layoutToasts();
    if (!expanded) resumeAllToastTimers();
  };
  toaster.addEventListener("pointerenter", setExpanded(true));
  toaster.addEventListener("pointerleave", setExpanded(false));
  document.addEventListener("visibilitychange", () => (document.hidden ? pauseAllToastTimers() : resumeAllToastTimers()));
}

/* Clipboard Copy & Smart Origin-Aware Tooltip Portal */
const copyResetTimers = new WeakMap();

async function copyWithFeedback(text, buttonEl, toastLabel) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = el("textarea", "", "", { readonly: "readonly" });
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    if (buttonEl) {
      buttonEl.dataset.copied = "true";
      const prev = copyResetTimers.get(buttonEl);
      if (prev) clearTimeout(prev);
      copyResetTimers.set(buttonEl, setTimeout(() => delete buttonEl.dataset.copied, 1600));
    }
    const shortPreview = text.replace(/\s+/g, " ").trim();
    showToast(toastLabel || `Copied: ${shortPreview.length > 52 ? `${shortPreview.slice(0, 49)}…` : shortPreview}`, "success");
  } catch {
    showToast("Clipboard unavailable in this browser context.", "error");
  }
}

function initTooltips() {
  const portal = byId("tooltip-portal");
  if (!portal) return;
  let activeTarget = null;
  let openTimer = null;
  let lastClosedAt = 0;

  function placeTooltip(target) {
    const text = target.getAttribute("data-tooltip");
    if (!text) return;
    Object.assign(portal.style, { left: "0px", top: "0px" });
    portal.textContent = text;
    const rect = target.getBoundingClientRect();
    const tipRect = portal.getBoundingClientRect();
    const fitsAbove = rect.top - tipRect.height - 8 >= 10;
    const top = fitsAbove ? rect.top - tipRect.height - 8 : rect.bottom + 8;
    const left = Math.max(10, Math.min(window.innerWidth - tipRect.width - 10, rect.left + rect.width / 2 - tipRect.width / 2));
    Object.assign(portal.style, { left: `${Math.round(left)}px`, top: `${Math.round(top)}px`, transformOrigin: `center ${fitsAbove ? "bottom" : "top"}` });
  }

  function showFor(target) {
    if (openTimer) clearTimeout(openTimer);
    activeTarget = target;
    const isInstant = performance.now() - lastClosedAt < 500 || portal.dataset.state === "open";
    portal.dataset.instant = isInstant ? "true" : "false";
  const openNow = () => { if (activeTarget !== target) return; placeTooltip(target); portal.dataset.state = "open"; };
    if (isInstant) openNow();
    else openTimer = setTimeout(openNow, 300);
  }
  const hideTooltip = () => {
    if (openTimer) clearTimeout(openTimer);
    openTimer = null;
    if (portal.dataset.state === "open") lastClosedAt = performance.now();
    activeTarget = null;
    portal.dataset.state = "closed";
  };
  hideActiveTooltip = hideTooltip;
  document.addEventListener("pointerover", (e) => { if (e.pointerType !== "touch") { const t = e.target.closest("[data-tooltip]"); if (t && t !== activeTarget) showFor(t); } });
  document.addEventListener("pointerout", (e) => { if (activeTarget && (!e.relatedTarget || !activeTarget.contains(e.relatedTarget)) && !e.relatedTarget?.closest?.("[data-tooltip]")) hideTooltip(); });
  document.addEventListener("focusin", (e) => { const t = e.target.closest?.("[data-tooltip]"); if (t) showFor(t); });
  document.addEventListener("pointerdown", hideTooltip);
  document.addEventListener("focusout", hideTooltip);
  window.addEventListener("scroll", hideTooltip, { passive: true });
}

/* Hero Install & Main Workbench Tabs */
function initHeroInstall() {
  attachScrollFade(byId("hero-install-cmd"), "x");
  const copyBtn = byId("hero-copy-btn");
  copyBtn?.addEventListener("click", () => void copyWithFeedback(DEFAULT_INSTALL_CMD, copyBtn));
}

function switchTab(tabName, scrollToWorkbench = false) {
  state.activeTab = tabName;
  const tabRoot = byId("main-tabs");
  if (tabRoot) {
    let activeBtn = null;
    for (const btn of qsa(".clip-tab-btn", tabRoot)) {
      const selected = btn.dataset.tab === tabName;
      btn.setAttribute("aria-selected", selected ? "true" : "false");
      btn.tabIndex = selected ? 0 : -1;
      if (selected) activeBtn = btn;
    }
    syncClipTabs(tabRoot);
    if (activeBtn && tabRoot.scrollWidth > tabRoot.clientWidth) {
      const targetLeft = Math.max(0, activeBtn.offsetLeft - (tabRoot.clientWidth - activeBtn.offsetWidth) / 2);
      tabRoot.scrollTo({ left: targetLeft, behavior: scrollBehavior() });
      syncScrollFade(tabRoot);
    }
  }
  for (const [name, id] of [
    ["guides", "panel-guides"],
    ["scanner", "panel-scanner"],
    ["wcag", "panel-wcag"],
    ["readiness", "panel-readiness"],
    ["benchmarks", "panel-benchmarks"],
    ["cli", "panel-cli"],
  ]) {
    byId(id)?.classList.toggle("hidden", name !== tabName);
  }
  requestAnimationFrame(syncAllScrollFades);
  if (scrollToWorkbench) byId("workbench")?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
}

/* Panel 1: Guides */
function initTypePopover() {
  const trigger = byId("guide-type-trigger");
  const menu = byId("guide-type-menu");
  const label = byId("guide-type-label");
  const anchor = byId("type-filter-anchor");
  if (!trigger || !menu || !label) return;

  const options = qsa(".popover-option", menu);
  const labels = { all: "Type: All", platform: "Type: Platform", discipline: "Type: Discipline", integration: "Type: Integration", pattern: "Type: Pattern" };

  const setMenuOpen = (open) => {
    if (open && anchor) {
      const rect = anchor.getBoundingClientRect();
      const w = Math.max(menu.offsetWidth || 214, 214);
      menu.dataset.align = rect.right - w >= 12 || rect.left + w > window.innerWidth - 12 ? "right" : "left";
    }
    menu.dataset.state = open ? "open" : "closed";
    trigger.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) (options.find((o) => o.getAttribute("aria-selected") === "true") || options[0])?.focus();
  };

  closeTypePopover = () => setMenuOpen(false);
  trigger.addEventListener("click", () => setMenuOpen(menu.dataset.state !== "open"));

  for (const opt of options) {
    opt.addEventListener("click", () => {
      const val = opt.dataset.type || "all";
      state.guideType = val;
      syncPressedGroup(options, (o) => o === opt, "aria-selected");
      label.textContent = labels[val] || "Type: All";
      setMenuOpen(false);
      trigger.focus();
      renderGuides();
    });
  }

  menu.addEventListener("keydown", (e) => {
    const idx = options.indexOf(document.activeElement);
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setMenuOpen(false);
      trigger.focus();
    } else if (e.key === "Tab") setMenuOpen(false);
    else if (e.key in { ArrowDown: 1, ArrowUp: 1, Home: 1, End: 1 }) {
      e.preventDefault();
      const map = { ArrowDown: (idx + 1) % options.length, ArrowUp: (idx - 1 + options.length) % options.length, Home: 0, End: options.length - 1 };
      options[map[e.key]]?.focus();
    }
  });

  anchor?.addEventListener("focusout", (e) => {
    if (menu.dataset.state === "open" && !anchor.contains(e.relatedTarget)) setMenuOpen(false);
  });
  document.addEventListener("pointerdown", (e) => {
    if (menu.dataset.state === "open" && !e.target.closest("#type-filter-anchor")) setMenuOpen(false);
  });
}

function renderDomainRail() {
  const rail = byId("domain-rail");
  if (!rail || !state.data) return;
  clearNode(rail);

  const items = [{ slug: "all", label: "All", tooltip: null }].concat(
    state.data.categories.map((cat) => ({ slug: cat.slug, label: formatDomainLabel(cat.slug), tooltip: `${cat.title} (${cat.guideCount})` })),
  );
  for (const item of items) {
    const active = state.guideCategory === item.slug;
    const tab = el("button", `domain-tab${active ? " active" : ""}`, item.label, { type: "button", "aria-pressed": active ? "true" : "false" });
    tab.dataset.category = item.slug;
    if (item.tooltip) tab.setAttribute("data-tooltip", item.tooltip);
    tab.addEventListener("click", () => {
      state.guideCategory = item.slug;
      syncPressedGroup(qsa(".domain-tab", rail), (t) => t.dataset.category === item.slug);
      renderGuides();
    });
    rail.appendChild(tab);
  }
  requestAnimationFrame(() => syncScrollFade(rail));
}

function renderGuides() {
  const listEl = byId("guides-list");
  const countEl = byId("guide-count-label");
  if (!listEl || !countEl || !state.data) return;

  const query = state.guideQuery.trim().toLowerCase();
  const hasFilters = query.length > 0 || state.guideCategory !== "all" || state.guideType !== "all";
  byId("guide-reset-filters")?.classList.toggle("hidden", !hasFilters);
  byId("guide-search-clear")?.classList.toggle("hidden", query.length === 0);

  const filtered = state.data.guides.filter((g) => {
    if (state.guideCategory !== "all" && g.category !== state.guideCategory) return false;
    if (state.guideType !== "all" && g.guideType !== state.guideType) return false;
    if (!query) return true;
    const haystack = [
      g.id, g.title, g.description, g.overview, g.category, formatDomainLabel(g.category),
      g.guideType, ...(g.platforms || []), ...(g.standards || []), ...(g.relatedRules || []),
    ].join(" ").toLowerCase();
    return haystack.includes(query);
  });
  filtered.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));

  countEl.textContent =
    filtered.length === state.data.guides.length
      ? `${state.data.guides.length} guides`
      : `Showing ${pluralize(filtered.length, "guide", "guides")} of ${state.data.guides.length}`;
  clearNode(listEl);

  if (filtered.length === 0) {
    listEl.appendChild(createEmptyState("No matching guides", "Try clearing the search query or switching back to all domains.", "Reset filters", resetGuideFilters));
    return;
  }

  for (const guide of filtered) {
    const asideItems = [];
    if (guide.featured) asideItems.push(el("span", "badge badge-domain", "Featured"));
    asideItems.push(el("span", "guide-row-domain", formatDomainLabel(guide.category)), el("span", "guide-row-arrow", "→"));
    const row = el("button", "guide-row", [
      el("div", "guide-row-main", [el("h3", "guide-row-title", guide.title || guide.id), el("p", "guide-row-desc", guide.description)]),
      el("div", "guide-row-aside", asideItems),
    ], { type: "button" });
    row.addEventListener("click", () => openGuideDrawer(guide.id, row));
    listEl.appendChild(row);
  }
}

function resetGuideFilters() {
  state.guideQuery = "";
  state.guideCategory = "all";
  state.guideType = "all";
  const searchEl = byId("guide-search");
  if (searchEl) searchEl.value = "";
  const typeLabel = byId("guide-type-label");
  if (typeLabel) typeLabel.textContent = "Type: All";
  const menu = byId("guide-type-menu");
  if (menu) syncPressedGroup(qsa(".popover-option", menu), (o) => o.dataset.type === "all", "aria-selected");
  renderDomainRail();
  renderGuides();
}

/* Panel 2: Live Legacy Checker & 30-Rule Disclosure */
function getSnippetFileFindings(snippet) {
  if (!snippet) return 0;
  return typeof snippet.fileFindings === "number" ? snippet.fileFindings : scanFileContent(snippet.file || "snippet.ts", snippet.code || "", {}).length;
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
  const grade = score >= 95 ? "A+" : score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F";
  return { score, grade, triggeredRules: ruleCounts.size };
}

function getSuiteLabel(suite) {
  return suite === "security" ? "Security" : suite === "siteimprove" ? "Site Quality & SEO" : "DXP & Martech";
}

function updateScannerCliBar() {
  const cliEl = byId("scanner-cli-cmd");
  if (!cliEl) return;
  cliEl.textContent =
    state.scannerSuite === "security" ? "npx -y modern-dx-guidance@latest security-scan . --format markdown"
      : state.scannerSuite === "siteimprove" ? "npx -y modern-dx-guidance@latest legacy-scan . --suite site-quality --format sarif"
        : state.scannerSuite === "dxp-martech" ? "npx -y modern-dx-guidance@latest legacy-scan . --suite dxp-martech --format markdown"
          : "npx -y modern-dx-guidance@latest legacy-scan . --format sarif";
}

function setScannerSuite(suite) {
  state.scannerSuite = suite || "all";
  syncPressedGroup(qsa("#scanner-suite-pills .pill-btn"), (b) => (b.dataset.suite || "all") === state.scannerSuite);
  const stats = state.data?.stats || {};
  const total = stats.legacyRuleCount || 50;
  const secCount = stats.securityRuleCount || 16;
  const qaCount = stats.siteQualityRuleCount || 7;
  const counts = { all: total, security: secCount, siteimprove: qaCount, "dxp-martech": Math.max(0, total - secCount - qaCount) };
  const metaEl = byId("scanner-rule-count-meta");
  if (metaEl) metaEl.textContent = `${counts[state.scannerSuite] ?? total} checks`;
  updateScannerCliBar();
  runLiveScan();
  renderRules();
}

function runLiveScan() {
  const editor = byId("scanner-code-input");
  const listEl = byId("live-findings-list");
  if (!editor || !listEl) return;

  const filePath = (byId("scanner-filename")?.value || "src/snippet.tsx").trim() || "src/snippet.tsx";
  const content = editor.value || "";
  const rawResults = scanFileContent(filePath, content, { workspaceHasSitecoreContentSdk: Boolean(byId("scanner-has-content-sdk")?.checked) });
  const results = state.scannerSuite === "all"
    ? rawResults
    : rawResults.filter((item) => (item.finding.suite || getRuleSuite(item.finding.ruleId)) === state.scannerSuite);
  const { score, grade } = computeBrowserModernizationScore(results);

  const scoreValEl = byId("live-score-value");
  const scoreGradeEl = byId("live-score-grade");
  const scoreFillEl = byId("live-score-fill");
  const summaryEl = byId("scanner-findings-summary");
  if (scoreValEl) scoreValEl.textContent = String(score);
  if (scoreGradeEl) {
    scoreGradeEl.textContent = grade;
    if (score >= 90) delete scoreGradeEl.dataset.tier;
    else scoreGradeEl.dataset.tier = score >= 70 ? "warn" : "fail";
  }
  if (scoreFillEl) {
    scoreFillEl.style.transform = `scaleX(${score / 100})`;
    scoreFillEl.style.backgroundColor = score >= 90 ? "var(--success)" : score >= 70 ? "var(--warning)" : "var(--danger)";
  }
  if (summaryEl) summaryEl.textContent = pluralize(results.length, "finding", "findings");

  clearNode(listEl);
  if (results.length === 0) {
    const scopeLabel = state.scannerSuite === "all"
      ? `all ${state.data?.stats?.legacyRuleCount || 45} deterministic checks`
      : `all ${getSuiteLabel(state.scannerSuite)} checks`;
    listEl.appendChild(
      el("div", "finding-clean", [
        el("span", "finding-clean-icon", [createSvgIcon(["M5 13l4 4L19 7"], 15)]),
        el("strong", "", content.trim() ? "Zero matching findings detected" : "Ready to check"),
        el("p", "", content.trim() ? `This snippet clears ${scopeLabel} and false-positive guards.` : "Pick a fixture above or paste code to scan locally."),
      ]),
    );
    listEl.scrollTop = 0;
    requestAnimationFrame(() => syncScrollFade(listEl));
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
    const snipCode = el("code");
    renderHighlightedCode(snipCode, f.snippet, inferLanguageFromPath(filePath));
    const guideBtn = el("button", "text-btn", "Open guide →", { type: "button" });
    guideBtn.addEventListener("click", () => openGuideDrawer(item.guideId, guideBtn));
    const badges = [el("span", "badge", getSuiteLabel(suite))];
    if (secCat) badges.push(el("span", "badge badge-domain", secCat));
    if (cwe) badges.push(el("span", "badge badge-mono", cwe));
    if (owasp) badges.push(el("span", "badge badge-mono", owasp));
    listEl.appendChild(el("article", "finding-item", [
      el("div", "finding-head", [
        el("div", "finding-rule-wrap", [createStatusDot(severityDotClass(sev)), el("span", "finding-rule-id", f.ruleId)]),
        el("span", "finding-line", `line ${f.line}`),
      ]),
      el("div", "wcag-finding-meta", badges),
      el("p", "finding-msg", f.message),
      el("pre", "finding-snippet", [snipCode]),
      el("div", "finding-foot", [el("span", "finding-guard", `Drop guard: ${f.dropWhen}`), guideBtn]),
    ]));
  }

  if (state.data && !state.scannerShowingModern && state.scannerSuite === "all") {
    const activeTask = state.data.evals.tasks.find((t) => t.id === state.scannerPresetId);
    const baseSnip = activeTask?.baselineSnippet;
    if (
      activeTask && baseSnip && baseSnip.totalFiles > 1 && content === baseSnip.code && filePath === baseSnip.file &&
      results.length === getSnippetFileFindings(baseSnip) && results.length !== activeTask.baselineFindings
    ) {
      listEl.appendChild(
        el("div", "scanner-fixture-note", [
          document.createTextNode("Primary file "),
          el("code", "", baseSnip.file),
          document.createTextNode(` (${pluralize(results.length, "finding", "findings")} here; ${activeTask.baselineFindings} total across ${baseSnip.totalFiles} fixture files including `),
          el("code", "", (baseSnip.siblingFiles || []).join(", ")),
          document.createTextNode(")."),
        ]),
      );
    }
  }
  requestAnimationFrame(() => syncScrollFade(listEl));
}

function loadScannerPreset(presetId, useModern = false) {
  const builtin = BUILTIN_SCANNER_PRESETS[presetId];
  const task = !builtin ? state.data?.evals.tasks.find((t) => t.id === presetId) : null;
  if (!builtin && !task) return;
  state.scannerPresetId = presetId;
  state.scannerShowingModern = useModern;
  const editor = byId("scanner-code-input");
  const filenameInput = byId("scanner-filename");
  if (builtin) {
    if (editor) editor.value = useModern ? builtin.modern : builtin.legacy;
    if (filenameInput) filenameInput.value = builtin.file;
  } else if (task) {
    const snippet = useModern ? task.goldenSnippet : task.baselineSnippet;
    if (editor && snippet) editor.value = snippet.code;
    if (filenameInput && snippet) filenameInput.value = snippet.file;
  }

  const wrap = byId("scanner-presets");
  if (wrap) syncPressedGroup(qsa(".pill-btn", wrap), (b) => b.dataset.presetId === presetId);
  syncPressedGroup(qsa("[data-scanner-mode]"), (b) => b.dataset.scannerMode === (useModern ? "modern" : "legacy"));
  runLiveScan();
}

function initScannerPlayground() {
  const wrap = byId("scanner-presets");
  if (wrap) {
    clearNode(wrap);
    for (const p of SCANNER_PRESET_IDS) {
      const active = p.id === state.scannerPresetId;
      const btn = el("button", `pill-btn${active ? " active" : ""}`, p.label, { type: "button", "aria-pressed": active ? "true" : "false" });
      btn.dataset.presetId = p.id;
      btn.addEventListener("click", () => loadScannerPreset(p.id, false));
      wrap.appendChild(btn);
    }
  }
  wirePillGroup(qsa("#scanner-suite-pills .pill-btn"), (b) => b.dataset.suite || "all", setScannerSuite);
  for (const segBtn of qsa("[data-scanner-mode]")) {
    segBtn.addEventListener("click", () => loadScannerPreset(state.scannerPresetId, segBtn.dataset.scannerMode === "modern"));
  }
  byId("scanner-copy-cli")?.addEventListener("click", (e) => {
    const cmd = byId("scanner-cli-cmd")?.textContent || "";
    if (cmd) void copyWithFeedback(cmd, e.currentTarget, "Copied scanner CLI command");
  });

  const editor = byId("scanner-code-input");
  let scanDebounceTimer = null;
  editor?.addEventListener("input", () => {
    if (scanDebounceTimer) clearTimeout(scanDebounceTimer);
    if (editor.value.length > 8000) scanDebounceTimer = setTimeout(runLiveScan, 90);
    else runLiveScan();
  });
  byId("scanner-filename")?.addEventListener("input", runLiveScan);
  byId("scanner-has-content-sdk")?.addEventListener("change", runLiveScan);
  byId("scanner-clear-code")?.addEventListener("click", () => {
    if (!editor) return;
    editor.value = "";
    runLiveScan();
    editor.focus();
  });

  const tasks = state.data?.evals?.tasks || [];
  const initialPreset = SCANNER_PRESET_IDS.find((p) => BUILTIN_SCANNER_PRESETS[p.id] || tasks.some((t) => t.id === p.id)) || SCANNER_PRESET_IDS[0];
  state.scannerPresetId = initialPreset.id;
  updateScannerCliBar();
  loadScannerPreset(state.scannerPresetId, false);
}

function renderRules() {
  const listEl = byId("rules-list");
  const countEl = byId("rule-count-label");
  if (!listEl || !countEl || !state.data) return;

  const query = state.ruleQuery.trim().toLowerCase();
  const filtered = state.data.rules.filter((r) => {
    const suite = r.suite || getRuleSuite(r.ruleId);
    if (state.scannerSuite !== "all" && suite !== state.scannerSuite) return false;
    if (state.ruleSeverity !== "all" && r.severity !== state.ruleSeverity) return false;
    if (!query) return true;
    return [r.ruleId, r.guideId, r.severity, suite, r.message, r.keepWhen, r.dropWhen].join(" ").toLowerCase().includes(query);
  });

  countEl.textContent =
    filtered.length === state.data.rules.length
      ? `${state.data.rules.length} deterministic checks`
      : `Showing ${pluralize(filtered.length, "check", "checks")} of ${state.data.rules.length}`;
  clearNode(listEl);

  if (filtered.length === 0) {
    listEl.appendChild(createEmptyState(null, "No checks match your filter."));
    return;
  }

  for (const rule of filtered) {
    const badgeCls = rule.severity === "error" ? "error" : rule.severity === "warning" ? "warning" : "domain";
    const suite = rule.suite || getRuleSuite(rule.ruleId);
    const guideBtn = el("button", "text-btn", `Open guide: ${rule.guideId} →`, { type: "button" });
    guideBtn.addEventListener("click", () => openGuideDrawer(rule.guideId, guideBtn));
    const actions = [guideBtn];
    const matchingTask = state.data.evals.tasks.find((t) => (t.disallowedLegacyRules || []).includes(rule.ruleId));
    if (matchingTask) {
      const testBtn = el("button", "text-btn", "Try in scanner ↑", { type: "button" });
      testBtn.addEventListener("click", () => { loadScannerPreset(matchingTask.id, false); document.querySelector(".scanner-workspace")?.scrollIntoView({ behavior: scrollBehavior(), block: "center" }); });
      actions.push(testBtn);
    }
    const rowBadges = [el("span", "badge", getSuiteLabel(suite))];
    if (rule.securityCategory) rowBadges.push(el("span", "badge badge-domain", rule.securityCategory));
    if (rule.cwe) rowBadges.push(el("span", "badge badge-mono", rule.cwe));
    if (rule.owasp) rowBadges.push(el("span", "badge badge-mono", rule.owasp));
    rowBadges.push(el("span", `badge badge-${badgeCls}`, rule.severity));
    listEl.appendChild(el("article", "rule-row", [
      el("div", "rule-row-top", [el("h3", "rule-row-title", [createStatusDot(severityDotClass(rule.severity)), document.createTextNode(rule.ruleId)]), el("div", "badge-row", rowBadges)]),
      el("p", "rule-row-desc", rule.message),
      el("div", "rule-row-guards", [el("div", "", [el("strong", "", "Keep when: "), document.createTextNode(rule.keepWhen)]), el("div", "", [el("strong", "", "Drop when: "), document.createTextNode(rule.dropWhen)])]),
      el("div", "rule-row-actions", actions),
    ], { id: `rule-${rule.ruleId}` }));
  }
}

function jumpToRule(ruleId) {
  state.ruleQuery = ruleId;
  state.ruleSeverity = "all";
  state.scannerSuite = "all";
  const search = byId("rule-search");
  if (search) search.value = ruleId;
  syncPressedGroup(qsa("#scanner-suite-pills .pill-btn"), (p) => (p.dataset.suite || "all") === "all");
  syncPressedGroup(qsa("#rule-severity-pills .pill-btn"), (p) => p.dataset.severity === "all");
  const disclosure = byId("rules-disclosure");
  if (disclosure) disclosure.open = true;
  updateScannerCliBar();
  renderRules();
  switchTab("scanner", false);
  requestAnimationFrame(() => byId(`rule-${ruleId}`)?.scrollIntoView({ behavior: scrollBehavior(), block: "start" }));
}

/* Panel 3: Benchmarks & Panel 4: Install */
function renderEvals() {
  const listEl = byId("eval-list");
  if (!listEl || !state.data) return;
  const { evals } = state.data;
  const basePct = Math.round(evals.calibration.baselinePassRate * 100);
  const goldPct = Math.round(evals.calibration.goldenPassRate * 100);
  const headingEl = byId("bench-heading");
  const copyEl = byId("bench-summary-copy");
  if (headingEl) headingEl.textContent = `${evals.taskCount} calibrated benchmarks`;
  if (copyEl) copyEl.textContent = `${basePct}% legacy baseline pass → ${goldPct}% modern golden pass. Click any benchmark to inspect the before/after code.`;

  clearNode(listEl);
  for (const task of evals.tasks) {
    const primaryGuide = task.expectedGuides[0] || "";
    const sub = primaryGuide ? `${formatDomainLabel(task.category)} · ${primaryGuide}` : formatDomainLabel(task.category);
    const row = el("button", "bench-row", [
      el("div", "bench-row-main", [el("h3", "bench-row-title", task.title), el("p", "bench-row-sub", sub)]),
      el("div", "bench-row-aside", [
        el("span", "bench-delta", [
          createStatusDot(task.baselinePassed ? "dot-pass" : "dot-fail"),
          document.createTextNode(`${task.baselineFindings} → `),
          createStatusDot(task.goldenPassed ? "dot-pass" : "dot-fail"),
          document.createTextNode(String(task.goldenFindings)),
        ]),
        el("span", "bench-row-action", "Compare →"),
      ]),
    ], { type: "button" });
    row.addEventListener("click", () => openTaskDrawer(task.id, row));
    listEl.appendChild(row);
  }
}

function updateCliBuilderOutput() {
  if (!state.data) return;
  const ecosystems = state.data.ecosystems || [];
  const eco = ecosystems.find((e) => e.id === state.cliAgent) || ecosystems[0];
  const base =
    state.cliRunner === "pnpx" ? "pnpx modern-dx-guidance@latest"
      : state.cliRunner === "local" ? "node skills/modern-dx-guidance/modern-dx.mjs"
        : "npx -y modern-dx-guidance@latest";
  const args = ["install"];
  if (state.cliBundle === "all") args.push("--all");
  if (state.cliBundle === "dx-only") args.push("--dx-only");
  if (eco && eco.agentFlag !== "agents") args.push("--agent", eco.agentFlag);
  if (state.cliGlobal) args.push("--global");

  renderHighlightedCode(byId("cli-generated-cmd"), `${base} ${args.join(" ")}`, "sh");
  const targetEl = byId("cli-target-dir");
  if (targetEl && eco) {
    targetEl.textContent = `Target: ${eco.id === "all" ? eco.skillsDir : `${state.cliGlobal ? "~/" : "./"}${eco.skillsDir}`}`;
  }

  const pluginBlock = byId("cli-plugin-block");
  const pluginCmd = byId("cli-plugin-cmd");
  const pluginLabel = byId("cli-plugin-label");
  if (pluginBlock && pluginCmd && pluginLabel) {
    if (eco?.pluginCommand) {
      pluginBlock.classList.remove("hidden");
      pluginLabel.textContent = `${eco.name} native plugin`;
      renderHighlightedCode(pluginCmd, eco.pluginCommand, "sh");
    } else {
      pluginBlock.classList.add("hidden");
    }
  }
}

function updateMdgrcOutput() {
  const cfg = { deliveryProfile: state.mdgrcProfile };
  if (state.mdgrcPreview) cfg.allowPreviewFeatures = true;
  if (state.mdgrcNoTelemetry) cfg.telemetry = false;
  renderHighlightedCode(byId("mdgrc-preview-json"), JSON.stringify(cfg, null, 2), "json");
}

function initCliBuilder() {
  const agentWrap = byId("cli-agent-chips");
  if (agentWrap && state.data) {
    clearNode(agentWrap);
    for (const eco of state.data.ecosystems || []) {
      const active = eco.id === state.cliAgent;
      const btn = el("button", `pill-btn${active ? " active" : ""}`, eco.name, { type: "button", "aria-pressed": active ? "true" : "false" });
      btn.dataset.agentId = eco.id;
      agentWrap.appendChild(btn);
    }
    wirePillGroup(qsa(".pill-btn", agentWrap), (b) => b.dataset.agentId, (id) => { state.cliAgent = id; updateCliBuilderOutput(); });
  }
  for (const [sel, attr, key, fallback, onUpdate] of [
    ["#cli-bundle-chips", "bundle", "cliBundle", "unified", updateCliBuilderOutput],
    ["#cli-runner-chips", "runner", "cliRunner", "npx", updateCliBuilderOutput],
    ["#mdgrc-profile-chips", "profile", "mdgrcProfile", "composable", updateMdgrcOutput],
  ]) {
    wirePillGroup(qsa(`${sel} .pill-btn`), (b) => b.dataset[attr] || fallback, (v) => { state[key] = v; onUpdate(); });
  }
  for (const [id, key, onUpdate] of [
    ["cli-global-toggle", "cliGlobal", updateCliBuilderOutput],
    ["mdgrc-preview-toggle", "mdgrcPreview", updateMdgrcOutput],
    ["mdgrc-telemetry-toggle", "mdgrcNoTelemetry", updateMdgrcOutput],
  ]) {
    const cb = byId(id);
    cb?.addEventListener("change", () => { state[key] = cb.checked; onUpdate(); });
  }
  for (const [btnId, srcId, toast] of [
    ["cli-copy-main", "cli-generated-cmd"],
    ["cli-copy-plugin", "cli-plugin-cmd"],
    ["mdgrc-copy-btn", "mdgrc-preview-json", "Copied .mdgrc JSON"],
  ]) {
    const btn = byId(btnId);
    btn?.addEventListener("click", () => { const text = byId(srcId)?.textContent || ""; if (text) void copyWithFeedback(text, btn, toast); });
  }
  updateCliBuilderOutput();
  updateMdgrcOutput();
}

/* Vaul-Style Slide-Over Inspector Drawer */
function openDrawerShell(returnFocusEl) {
  const root = byId("drawer-root");
  const panel = byId("drawer-panel");
  const bodyEl = byId("drawer-body");
  if (!root || !panel) return;
  hideActiveTooltip();
  closeTypePopover();
  if (!state.drawerOpen || returnFocusEl) state.drawerReturnFocus = returnFocusEl || document.activeElement;
  state.drawerOpen = true;
  if (bodyEl) bodyEl.scrollTop = 0;
  panel.style.transform = "";
  root.dataset.state = "open";
  root.setAttribute("aria-hidden", "false");
  document.body.classList.add("scroll-locked");
  requestAnimationFrame(() => {
    panel.focus();
    if (bodyEl) syncScrollFade(bodyEl);
  });
}

function closeDrawer() {
  const root = byId("drawer-root");
  const panel = byId("drawer-panel");
  if (!root || !panel || !state.drawerOpen) return;
  state.drawerOpen = false;
  panel.style.transform = "";
  root.dataset.state = "closed";
  root.setAttribute("aria-hidden", "true");
  document.body.classList.remove("scroll-locked");
  if (typeof state.drawerReturnFocus?.focus === "function") state.drawerReturnFocus.focus();
  state.drawerReturnFocus = null;
}

function openGuideDrawer(guideId, triggerEl) {
  const guide = state.data?.guides.find((g) => g.id === guideId);
  const els = { badges: byId("drawer-badges"), title: byId("drawer-title"), sub: byId("drawer-subtitle"), body: byId("drawer-body"), footer: byId("drawer-footer") };
  if (!guide || Object.values(els).some((n) => !n)) return;

  clearNode(els.badges);
  if (guide.featured) els.badges.appendChild(el("span", "badge badge-pass", "Featured Playbook"));
  els.badges.append(
    el("span", "badge badge-domain", formatDomainLabel(guide.category)),
    el("span", "badge", guide.guideType),
    el("span", "badge badge-mono", `~${guide.tokenCount.toLocaleString()} tokens`),
  );
  els.title.textContent = guide.title || guide.id;
  els.sub.textContent = guide.sourcePath;
  const bodyEl = els.body;
  const footerEl = els.footer;

  clearNode(bodyEl);
  bodyEl.appendChild(createDrawerSection("Overview", el("p", "", guide.overview || guide.description)));
  if ((guide.whenToUse || []).length > 0) {
    bodyEl.appendChild(createDrawerSection("When to Use", el("ul", "drawer-list", guide.whenToUse.map((item) => el("li", "", item)))));
  }
  if ((guide.sections || []).length > 0) {
    bodyEl.appendChild(createDrawerSection("Sections", el("div", "drawer-toc", guide.sections.map((sec) => el("span", "badge", sec)))));
  }
  if (guide.codeSample?.code) {
    bodyEl.appendChild(createDrawerSection("Reference Pattern", createCodePanel(
      el("span", "pane-file", guide.codeSample.language || "code"),
      createCopyButton("Copy snippet", "Copied", guide.codeSample.code),
      guide.codeSample.code,
      guide.codeSample.language || "ts",
    )));
  }
  if ((guide.platforms || []).length > 0 || (guide.standards || []).length > 0) {
    bodyEl.appendChild(createDrawerSection("Platforms & Standards", el("div", "badge-row", [
      ...(guide.platforms || []).map((p) => el("span", "badge", p)),
      ...(guide.standards || []).map((s) => el("span", "badge badge-mono", s)),
    ])));
  }
  if ((guide.relatedRules || []).length > 0) {
    bodyEl.appendChild(createDrawerSection("Mapped Legacy Checks", el("div", "badge-row", guide.relatedRules.map((ruleId) => {
      const chip = el("button", "stage-rule-chip", ruleId, { type: "button" });
      chip.addEventListener("click", () => {
        closeDrawer();
        jumpToRule(ruleId);
      });
      return chip;
    }))));
  }

  clearNode(footerEl);
  const repoUrl = state.data.package.repositoryUrl || "https://github.com/smithdak/modern-dx-guidance";
  footerEl.append(
    createCopyButton("Copy retrieve command", "Copied", guide.retrieveCommand, "btn btn-primary btn-sm"),
    el("a", "btn btn-secondary btn-sm", "View on GitHub →", { href: `${repoUrl}/blob/main/${guide.sourcePath}`, target: "_blank", rel: "noopener noreferrer" }),
  );
  openDrawerShell(triggerEl);
}

function appendTaskSnippetSection(bodyEl, heading, snippet, isBaseline, totalFindings) {
  if (!snippet) return;
  let statusText = "Golden · 0 findings";
  if (isBaseline) {
    const fileFindings = getSnippetFileFindings(snippet);
    statusText =
      fileFindings !== totalFindings && (snippet.totalFiles || 1) > 1
        ? `Baseline · ${fileFindings} in file (${totalFindings} in fixture)`
        : `Baseline · ${pluralize(totalFindings, "finding", "findings")}`;
  }
  const status = el("span", `drawer-pane-status ${isBaseline ? "drawer-pane-fail" : "drawer-pane-pass"}`, [
    createStatusDot(isBaseline ? "dot-fail" : "dot-pass"),
    document.createTextNode(statusText),
  ]);
  const children = [createCodePanel(status, el("code", "pane-file", snippet.file), snippet.code, inferLanguageFromPath(snippet.file))];
  if ((snippet.siblingFiles || []).length > 0) {
    children.push(
      el("p", "drawer-fixture-note", [
        document.createTextNode(`Multi-file ${isBaseline ? "fixture" : "golden"} (${snippet.totalFiles} files) · Companion: `),
        el("code", "", snippet.siblingFiles.join(", ")),
      ]),
    );
  }
  bodyEl.appendChild(createDrawerSection(heading, ...children));
}

function openTaskDrawer(taskId, triggerEl) {
  const task = state.data?.evals.tasks.find((t) => t.id === taskId);
  const els = { badges: byId("drawer-badges"), title: byId("drawer-title"), sub: byId("drawer-subtitle"), body: byId("drawer-body"), footer: byId("drawer-footer") };
  if (!task || Object.values(els).some((n) => !n)) return;

  clearNode(els.badges);
  els.badges.append(
    el("span", "badge badge-domain", formatDomainLabel(task.category)),
    el("span", "badge badge-error", `Baseline: FAIL (${task.baselineFindings})`),
    el("span", "badge badge-pass", `Golden: PASS (${task.goldenFindings})`),
  );
  els.title.textContent = task.title;
  els.sub.textContent = `evals/fixtures/${task.id}`;
  const bodyEl = els.body;
  const footerEl = els.footer;

  clearNode(bodyEl);
  if (task.prompt) bodyEl.appendChild(createDrawerSection("Evaluation Prompt", el("p", "", task.prompt)));
  appendTaskSnippetSection(bodyEl, "Legacy Baseline (FAIL)", task.baselineSnippet, true, task.baselineFindings);
  appendTaskSnippetSection(bodyEl, "Modern Golden (PASS)", task.goldenSnippet, false, task.goldenFindings);

  for (const [heading, items] of [["Verified Modern Patterns", task.requiredPatterns], ["Blocked Legacy Patterns", task.forbiddenPatterns]]) {
    if ((items || []).length > 0) {
      bodyEl.appendChild(createDrawerSection(heading, el("ul", "drawer-list", items.map((p) => el("li", "", p)))));
    }
  }

  clearNode(footerEl);
  const tryBtn = el("button", "btn btn-primary btn-sm", "Open in Live Scanner", { type: "button" });
  tryBtn.addEventListener("click", () => { closeDrawer(); switchTab("scanner", true); loadScannerPreset(task.id, false); });
  footerEl.appendChild(tryBtn);
  if (task.expectedGuides[0]) {
    const gBtn = el("button", "btn btn-secondary btn-sm", "Inspect guide", { type: "button" });
    gBtn.addEventListener("click", () => openGuideDrawer(task.expectedGuides[0], triggerEl));
    footerEl.appendChild(gBtn);
  }
  openDrawerShell(triggerEl);
}

function initDrawerInteractions() {
  const panel = byId("drawer-panel");
  const dragHandle = byId("drawer-drag-handle");
  byId("drawer-scrim")?.addEventListener("click", closeDrawer);
  byId("drawer-close")?.addEventListener("click", closeDrawer);
  if (!panel) return;
  panel.addEventListener("keydown", (e) => { if (state.drawerOpen && e.key === "Tab") trapFocusInContainer(panel, e); });
  attachSwipeGesture(panel, {
    shouldStart: (e) => state.drawerOpen && !e.target.closest("button, a, input, textarea, pre") && Boolean(dragHandle?.contains(e.target) || e.target.closest(".drawer-header")),
    getAxis: () => (window.innerWidth <= 760 ? "y" : "x"),
    getDim: (axis) => (axis === "y" ? panel.offsetHeight || 480 : panel.offsetWidth || 560),
    rubberbandFactor: 0.32,
    onStart: () => { panel.dataset.dragging = "true"; },
    onMove: (offset, axis) => { panel.style.transform = axis === "y" ? `translate3d(0, ${offset}px, 0)` : `translate3d(${offset}px, 0, 0)`; },
    onEnd: (offset, velocity, _axis, dim) => {
      delete panel.dataset.dragging;
      const projected = offset + projectMomentum(velocity * 1000, 0.994);
      if ((projected > dim * 0.32 && offset > 28) || offset > dim * 0.35) closeDrawer();
      else panel.style.transform = "";
    },
  });
}

/* Raycast-Style Instant Command Palette */
function scoreCommandMatch(q, primary, secondary, body) {
  if (!q) return 1;
  const p = (primary || "").toLowerCase();
  const s = (secondary || "").toLowerCase();
  if (p === q || s === q) return 100;
  if (p.startsWith(q) || s.startsWith(q)) return 80;
  if (p.includes(q)) return 60;
  if (s.includes(q)) return 45;
  return (body || "").toLowerCase().includes(q) ? 20 : 0;
}

function buildCommandItems(query) {
  if (!state.data) return { total: 0, items: [] };
  const q = query.trim().toLowerCase();
  const scored = [];
  const push = (score, item) => {
    if (score > 0) scored.push({ score, item });
  };

  const ruleCount = state.data?.stats?.legacyRuleCount || 50;
  const secCount = state.data?.stats?.securityRuleCount || 16;
  const wcagCount = state.data?.stats?.wcagRuleCount || 22;
  for (const act of [
    { kind: "Featured", title: `Open Snyk-Style Security Scanner (${secCount} checks)`, sub: "SAST (XSS, SQL/cmd injection, SSRF, prototype), secrets, config & package.json", opensModal: false, action: () => openSecurityScanner() },
    { kind: "Featured", title: `Open Siteimprove-Style WCAG 2.2 Studio (${wcagCount} checks)`, sub: "Static + rendered CSSOM contrast, POUR breakdown, AccName 1.2 & target size", opensModal: false, action: () => switchTab("wcag", true) },
    { kind: "Action", title: "Audit Live Docs Page (WCAG 2.2 AA)", sub: "Run rendered DOM+CSSOM WCAG 2.2 audit on docs/index.html", opensModal: false, action: () => { switchTab("wcag", true); wcagStudioHandle.runLiveDocsAudit(); } },
    { kind: "Featured", title: "Open GA4 → Ads IP Readiness Studio (2027)", sub: "Jan 11 sGTM & Feb 1 GA4/Firebase readiness brief, checklist & code", opensModal: false, action: () => switchTab("readiness", true) },
    { kind: "Action", title: "Open Live Code, Security & QA Checker", sub: `Scan code against all ${ruleCount} deterministic checks`, opensModal: false, action: () => switchTab("scanner", true) },
    { kind: "Action", title: "Copy install command", sub: DEFAULT_INSTALL_CMD, opensModal: false, action: () => void copyWithFeedback(DEFAULT_INSTALL_CMD, null) },
    { kind: "Action", title: "Toggle Light / Dark theme", sub: "Switch between Light and Dark appearance", opensModal: false, action: () => applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark", true) },
  ]) {
    const score = scoreCommandMatch(q, act.title, act.sub, "");
    if (score > 0) scored.push({ score: q ? score : 5, item: act });
  }
  for (const g of state.data.guides) {
    push(scoreCommandMatch(q, g.title || g.id, g.id, `${g.category} ${g.description} ${(g.platforms || []).join(" ")}`), {
      kind: "Guide", title: g.title || g.id, sub: `${formatDomainLabel(g.category)} · ${g.id}`, opensModal: true, action: (rf) => openGuideDrawer(g.id, rf),
    });
  }
  for (const r of state.data.rules) {
    const suite = r.suite || getRuleSuite(r.ruleId);
    push(scoreCommandMatch(q, r.ruleId, r.guideId, `${r.severity} ${suite} ${r.cwe || ""} ${r.owasp || ""} ${r.securityCategory || ""} ${r.message}`), {
      kind: `${getSuiteLabel(suite)} · ${r.severity}`, title: r.ruleId, sub: r.cwe ? `${r.cwe} · ${r.message}` : r.message, action: () => jumpToRule(r.ruleId),
    });
  }
  for (const wr of state.data.wcagRules || []) {
    push(scoreCommandMatch(q, wr.ruleId, `${wr.criterion} ${wr.criterionName}`, `wcag ${wr.level} ${wr.principle} ${wr.message}`), {
      kind: `WCAG · ${wr.level}`, title: wr.ruleId, sub: `SC ${wr.criterion} (${wr.principle}) · ${wr.message}`, action: () => switchTab("wcag", true),
    });
  }
  for (const t of state.data.evals.tasks) {
    push(scoreCommandMatch(q, t.title, t.id, `${t.category} ${t.expectedGuides.join(" ")}`), {
      kind: "Benchmark", title: t.title, sub: `${formatDomainLabel(t.category)} · 0% → 100%`, opensModal: true, action: (rf) => openTaskDrawer(t.id, rf),
    });
  }

  if (q) scored.sort((a, b) => b.score - a.score);
  return { total: scored.length, items: scored.slice(0, 24).map((e) => e.item) };
}

let cmdPointerMoved = false;

function renderCommandResults() {
  const input = byId("cmd-input");
  const listEl = byId("cmd-results");
  const countEl = byId("cmd-count");
  if (!input || !listEl || !countEl) return;

  const built = buildCommandItems(input.value);
  state.cmdItems = built.items;
  state.cmdTotalMatches = built.total;
  state.cmdSelectedIndex = Math.min(state.cmdSelectedIndex, Math.max(0, state.cmdItems.length - 1));

  const hasQuery = input.value.trim().length > 0;
  countEl.textContent =
    built.total > built.items.length
      ? `Showing ${built.items.length} of ${pluralize(built.total, hasQuery ? "match" : "item", hasQuery ? "matches" : "items")}`
      : pluralize(built.total, "match", "matches");
  clearNode(listEl);

  if (state.cmdItems.length === 0) {
    input.removeAttribute("aria-activedescendant");
    listEl.appendChild(createEmptyState(null, "No matching guides, checks, benchmarks, or actions."));
    listEl.scrollTop = 0;
    requestAnimationFrame(() => syncScrollFade(listEl));
    return;
  }

  state.cmdItems.forEach((item, idx) => {
    const btn = el("button", "cmd-item", [
      el("div", "cmd-item-main", [el("span", "cmd-item-title", item.title), el("span", "cmd-item-sub", item.sub)]),
      el("span", "badge", item.kind),
    ], { type: "button", id: `cmd-opt-${idx}`, role: "option", "aria-selected": idx === state.cmdSelectedIndex ? "true" : "false" });

    btn.addEventListener("pointermove", () => {
      if (!cmdPointerMoved || state.cmdSelectedIndex === idx) return;
      state.cmdSelectedIndex = idx;
      syncCommandSelection();
    });
    btn.addEventListener("click", () => {
      const returnFocus = state.cmdReturnFocus;
      closeCommandPalette(!item.opensModal);
      item.action(returnFocus);
    });
    listEl.appendChild(btn);
  });

  syncCommandSelection();
  requestAnimationFrame(() => syncScrollFade(listEl));
}

function syncCommandSelection() {
  const listEl = byId("cmd-results");
  const input = byId("cmd-input");
  if (!listEl) return;
  qsa(".cmd-item", listEl).forEach((node, idx) => {
    const selected = idx === state.cmdSelectedIndex;
    node.setAttribute("aria-selected", selected ? "true" : "false");
    if (selected) {
      if (input && node.id) input.setAttribute("aria-activedescendant", node.id);
      node.scrollIntoView({ block: "nearest" });
    }
  });
}

function openCommandPalette() {
  const root = byId("cmd-root");
  const input = byId("cmd-input");
  if (!root || !input) return;
  hideActiveTooltip();
  closeTypePopover();
  state.cmdOpen = true;
  state.cmdSelectedIndex = 0;
  state.cmdReturnFocus = document.activeElement;
  cmdPointerMoved = false;
  root.classList.remove("hidden");
  document.body.classList.add("scroll-locked");
  input.setAttribute("aria-expanded", "true");
  input.value = "";
  renderCommandResults();
  input.focus();
}

function closeCommandPalette(restoreFocus = true) {
  const root = byId("cmd-root");
  const input = byId("cmd-input");
  if (!root || !state.cmdOpen) return;
  state.cmdOpen = false;
  root.classList.add("hidden");
  if (input) {
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }
  if (!state.drawerOpen) document.body.classList.remove("scroll-locked");
  const target = state.cmdReturnFocus;
  state.cmdReturnFocus = null;
  if (restoreFocus && typeof target?.focus === "function") target.focus();
}

function initCommandPalette() {
  const dialog = byId("cmd-root")?.querySelector(".cmd-dialog");
  const input = byId("cmd-input");
  byId("open-command-palette")?.addEventListener("click", openCommandPalette);
  byId("cmd-scrim")?.addEventListener("click", () => closeCommandPalette(true));

  if (dialog) {
    dialog.addEventListener("pointermove", () => { cmdPointerMoved = true; });
    dialog.addEventListener("keydown", (e) => { if (state.cmdOpen && e.key === "Tab") trapFocusInContainer(dialog, e); });
  }

  input?.addEventListener("input", () => {
    state.cmdSelectedIndex = 0;
    renderCommandResults();
  });
  input?.addEventListener("keydown", (e) => {
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && state.cmdItems.length > 0) {
      e.preventDefault();
      state.cmdSelectedIndex = (state.cmdSelectedIndex + (e.key === "ArrowDown" ? 1 : -1) + state.cmdItems.length) % state.cmdItems.length;
      syncCommandSelection();
    } else if (e.key === "Enter" && state.cmdItems[state.cmdSelectedIndex]) {
      e.preventDefault();
      const current = state.cmdItems[state.cmdSelectedIndex];
      const returnFocus = state.cmdReturnFocus;
      closeCommandPalette(!current.opensModal);
      current.action(returnFocus);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeCommandPalette(true);
    }
  });

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (state.cmdOpen) closeCommandPalette(true);
      else openCommandPalette();
    } else if (e.key === "Escape") {
      hideActiveTooltip();
      if (state.cmdOpen) { e.preventDefault(); closeCommandPalette(true); }
      else if (state.drawerOpen) { e.preventDefault(); closeDrawer(); }
    }
  });
}

function openSecurityScanner() {
  switchTab("scanner", true);
  setScannerSuite("security");
  loadScannerPreset("security-xss-csp", false);
}

/* Hydration & Bootstrap */
function hydrateGlobalMetadata(data) {
  const ecoCount = (data.ecosystems || []).filter((e) => e.id !== "all").length || 10;
  const wcagCount = data.stats.wcagRuleCount || (data.wcagRules || []).length || 22;
  const totalRules = data.stats.legacyRuleCount || 50;
  const secCount = data.stats.securityRuleCount || 16;
  const qaCount = data.stats.siteQualityRuleCount || 7;
  const dxpCount = Math.max(0, totalRules - secCount - qaCount);
  const setText = (id, text) => { const node = byId(id); if (node) node.textContent = text; };
  setText("hero-meta-line", `${data.stats.dxGuideCount} guides · ${data.stats.webGuideCount} web guides · ${totalRules} checks · ${wcagCount} WCAG · ${ecoCount} agents`);
  setText("scanner-rule-count-meta", `${totalRules} checks`);
  setText("rules-disclosure-summary", `Browse all ${totalRules} checks`);
  for (const [suite, txt] of [["all", `All (${totalRules})`], ["security", `Snyk-Style Security (${secCount})`], ["siteimprove", `Site Quality & SEO (${qaCount})`], ["dxp-martech", `DXP & Martech (${dxpCount})`]]) {
    const pill = document.querySelector(`#scanner-suite-pills [data-suite="${suite}"]`);
    if (pill) pill.textContent = txt;
  }
  setText("web-corpus-footnote", `Includes ${data.stats.webGuideCount} vendored web platform guides from Google’s modern-web-guidance (v${data.upstreamWeb.version}) for complete offline frontend + DX coverage.`);
  setText("footer-meta", `v${data.package.version} · web@${data.upstreamWeb.version}`);
  const repoLink = byId("repo-link");
  if (repoLink && data.package.repositoryUrl) repoLink.href = data.package.repositoryUrl;
  const unifiedPill = document.querySelector('#cli-bundle-chips [data-bundle="unified"]');
  if (unifiedPill) unifiedPill.textContent = `Unified (${data.stats.dxGuideCount + data.stats.webGuideCount})`;
  const dxOnlyPill = document.querySelector('#cli-bundle-chips [data-bundle="dx-only"]');
  if (dxOnlyPill) dxOnlyPill.textContent = `DX only (${data.stats.dxGuideCount})`;
}

async function init() {
  for (const fn of [initTheme, initToasterListeners, initTooltips, initHeroInstall, initTypePopover, initDrawerInteractions, initCommandPalette]) fn();

  const header = byId("site-header");
  const syncHeaderScroll = () => { if (header) header.dataset.scrolled = window.scrollY > 8 ? "true" : "false"; };
  syncHeaderScroll();
  window.addEventListener("scroll", syncHeaderScroll, { passive: true });

  const mainTabs = byId("main-tabs");
  if (mainTabs) {
    for (const btn of qsa(".clip-tab-btn", mainTabs)) btn.addEventListener("click", () => switchTab(btn.dataset.tab || "guides", false));
    wireTablistKeyboard(mainTabs, ".clip-tab-btn", (btn) => switchTab(btn.dataset.tab || "guides", false));
    registerClipTabs(mainTabs);
    attachScrollFade(mainTabs, "x");
  }

  for (const [id, axis] of [["domain-rail", "x"], ["scanner-presets", "x"], ["live-findings-list", "y"], ["drawer-body", "y"], ["cmd-results", "y"]]) {
    attachScrollFade(byId(id), axis);
  }
  window.addEventListener("resize", () => requestAnimationFrame(syncAllScrollFades), { passive: true });

  for (const codeNode of qsa("code[data-lang]")) renderHighlightedCode(codeNode, codeNode.textContent || "", codeNode.dataset.lang || "sh");
  for (const btn of qsa("[data-copy-inline]")) {
    btn.addEventListener("click", () => {
      const text = btn.getAttribute("data-copy-inline");
      if (text) void copyWithFeedback(text, btn);
    });
  }

  const guideSearch = byId("guide-search");
  guideSearch?.addEventListener("input", (e) => { state.guideQuery = e.target.value; renderGuides(); });
  byId("guide-search-clear")?.addEventListener("click", () => {
    state.guideQuery = "";
    if (guideSearch) { guideSearch.value = ""; guideSearch.focus(); }
    renderGuides();
  });
  byId("guide-reset-filters")?.addEventListener("click", resetGuideFilters);
  byId("rule-search")?.addEventListener("input", (e) => { state.ruleQuery = e.target.value; renderRules(); });
  wirePillGroup(qsa("#rule-severity-pills .pill-btn"), (b) => b.dataset.severity || "all", (v) => { state.ruleSeverity = v; renderRules(); });

  const syncLayout = () => {
    for (const container of clipTabContainers) syncClipTabs(container);
    syncAllScrollFades();
  };
  document.fonts?.ready?.then(syncLayout);

  byId("spotlight-open-security")?.addEventListener("click", openSecurityScanner);
  byId("spotlight-open-wcag")?.addEventListener("click", () => switchTab("wcag", true));
  byId("spotlight-open-studio")?.addEventListener("click", () => switchTab("readiness", true));
  byId("spotlight-open-guide")?.addEventListener("click", (e) => openGuideDrawer("google-analytics-ads-ip-consent-governance", e.currentTarget));
  wcagStudioHandle = initWcagStudio({
    container: byId("panel-wcag"),
    onCopy: copyWithFeedback,
    onOpenGuide: openGuideDrawer,
    onNotify: (msg, tone = "success") => showToast(msg, tone),
  });
  initReadinessStudio({
    container: byId("panel-readiness"),
    onCopy: copyWithFeedback,
    onOpenGuide: openGuideDrawer,
    onOpenScanner: (taskId) => {
      switchTab("scanner", true);
      if (state.data?.evals?.tasks?.some((t) => t.id === taskId)) loadScannerPreset(taskId, false);
      else {
        const ed = byId("scanner-code-input");
        const fn = byId("scanner-filename");
        if (fn) fn.value = "src/analytics/ga4-consent.ts";
        if (ed) ed.value = "gtag('config', 'G-XXXXXXXXXX', { anonymize_ip: true });\n// sGTM Google Ads tag without ip_override transformation";
        runLiveScan();
      }
    },
    onNotify: (msg) => showToast(msg, "success"),
    renderHighlightedCode,
  });

  const hash = window.location.hash.toLowerCase();
  const initialTab = ["#ip-readiness", "#readiness"].includes(hash) ? "readiness" : hash === "#wcag" ? "wcag" : hash === "#security-scanner" ? "scanner" : "guides";
  try {
    const res = await fetch(DATA_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.data = await res.json();
    hydrateGlobalMetadata(state.data);
    renderDomainRail();
    renderGuides();
    initScannerPlayground();
    renderRules();
    renderEvals();
    initCliBuilder();
    if (hash === "#security-scanner") { setScannerSuite("security"); loadScannerPreset("security-xss-csp", false); }
    switchTab(initialTab, false);
    requestAnimationFrame(syncLayout);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const countEl = byId("guide-count-label");
    if (countEl) countEl.textContent = `Unable to load ./data.json (${msg}). Serve docs/ over HTTP or GitHub Pages.`;
    showToast(`Failed to load corpus metadata (${msg})`, "error");
  }
}

void init();
