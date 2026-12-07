import { LEGACY_RULES, scanFileContent } from "./legacy-rules.js";

const DATA_URL = "./data.json";
const THEME_STORAGE_KEY = "modern-dx-guidance-theme";
const DEFAULT_INSTALL_CMD = "npx -y modern-dx-guidance@latest install";

const DOMAIN_LABELS = {
  "agency-presales": "Pre-Sales",
  "agency-delivery": "Delivery",
  "agency-practice": "Practice",
  dxp: "DXP",
  commerce: "Commerce",
  analytics: "Analytics",
  cdp: "CDP",
  personalization: "Personalization",
  privacy: "Privacy",
  "crm-integrations": "CRM",
  "technical-seo": "SEO",
};

const SCANNER_PRESET_IDS = [
  { id: "sitecore-xmcloud-page-route", label: "Sitecore" },
  { id: "shopify-cart-checkout-migration", label: "Shopify" },
  { id: "google-consent-mode-v2-default", label: "Consent v2" },
  { id: "adobe-aep-alloy-migration", label: "Adobe AEP" },
  { id: "hubspot-crm-webhook-v3", label: "HubSpot" },
  { id: "edge-zero-flicker-flags", label: "Anti-Flicker" },
];

const SEVERITY_WEIGHT = { error: 10, warning: 5, note: 2 };
const SEVERITY_RANK = { error: 3, warning: 2, note: 1 };
const RULE_MAP = new Map(LEGACY_RULES.map((r) => [r.ruleId, r]));

const pluralRules = new Intl.PluralRules("en");
function pluralize(count, singular, plural) {
  return `${count} ${pluralRules.select(count) === "one" ? singular : plural}`;
}

const state = {
  data: null,
  activeTab: "guides",
  guideQuery: "",
  guideCategory: "all",
  guideType: "all",
  ruleQuery: "",
  ruleSeverity: "all",
  scannerPresetId: SCANNER_PRESET_IDS[0].id,
  scannerShowingModern: false,
  cliAgent: "agents",
  cliBundle: "unified",
  cliRunner: "npx",
  cliGlobal: false,
  mdgrcProfile: "composable",
  mdgrcPreview: false,
  mdgrcNoTelemetry: false,
  cmdOpen: false,
  cmdSelectedIndex: 0,
  cmdItems: [],
  cmdTotalMatches: 0,
  cmdReturnFocus: null,
  drawerOpen: false,
  drawerReturnFocus: null,
};

let hideActiveTooltip = () => {};
let closeTypePopover = () => {};

function prefersReducedMotion() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function scrollBehavior() {
  return prefersReducedMotion() ? "auto" : "smooth";
}

function safeSetPointerCapture(node, pointerId) {
  try {
    if (typeof node.setPointerCapture === "function") {
      node.setPointerCapture(pointerId);
    }
  } catch {
    // Ignore synthetic or inactive pointer IDs
  }
}

function safeReleasePointerCapture(node, pointerId) {
  try {
    if (typeof node.hasPointerCapture === "function" && node.hasPointerCapture(pointerId)) {
      node.releasePointerCapture(pointerId);
    }
  } catch {
    // Ignore capture release errors
  }
}

function getFocusableElements(container) {
  if (!container) return [];
  const selector = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "textarea:not([disabled])",
    "select:not([disabled])",
    '[tabindex]:not([tabindex="-1"])',
  ].join(",");
  return [...container.querySelectorAll(selector)].filter(
    (node) => node.offsetParent !== null && !node.closest(".hidden"),
  );
}

function trapFocusInContainer(container, event) {
  if (event.key !== "Tab") return;
  const focusables = getFocusableElements(container);
  if (focusables.length === 0) {
    event.preventDefault();
    container.focus();
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (event.shiftKey) {
    if (document.activeElement === first || !container.contains(document.activeElement)) {
      event.preventDefault();
      last.focus();
    }
  } else if (document.activeElement === last || !container.contains(document.activeElement)) {
    event.preventDefault();
    first.focus();
  }
}

function wireTablistKeyboard(container, selector, onSelect) {
  if (!container) return;
  container.addEventListener("keydown", (e) => {
    const tabs = [...container.querySelectorAll(selector)];
    if (tabs.length === 0) return;
    const idx = tabs.indexOf(document.activeElement);
    if (idx === -1) return;

    let nextIdx = -1;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = tabs.length - 1;
    if (nextIdx === -1) return;

    e.preventDefault();
    const target = tabs[nextIdx];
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
  if (dt < 8) return 0;
  return (latest.p - anchor.p) / dt;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (typeof text === "string") node.textContent = text;
  return node;
}

function clearNode(node) {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

/* ============================================================================
   PURE-DOM ZERO-DEPENDENCY SYNTAX HIGHLIGHTER (XSS-safe text nodes)
   ============================================================================ */
function inferLanguageFromPath(filePath) {
  const lower = (filePath || "").toLowerCase();
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".yml") || lower.endsWith(".yaml")) return "yaml";
  if (lower.endsWith(".html") || lower.endsWith(".htm") || lower.endsWith(".xml")) return "html";
  if (lower.endsWith(".sh") || lower.endsWith(".bash")) return "sh";
  if (lower.endsWith(".cs")) return "cs";
  return "ts";
}

function appendTokensByRegex(frag, text, regex, classify) {
  regex.lastIndex = 0;
  let lastIdx = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
    }
    const tokenText = match[0];
    const cls = classify(match);
    if (cls) {
      frag.appendChild(el("span", cls, tokenText));
    } else {
      frag.appendChild(document.createTextNode(tokenText));
    }
    lastIdx = match.index + tokenText.length;
    if (tokenText.length === 0) {
      regex.lastIndex += 1;
    }
  }
  if (lastIdx < text.length) {
    frag.appendChild(document.createTextNode(text.slice(lastIdx)));
  }
}

const CODE_KEYWORDS = new Set([
  "import", "export", "from", "default", "const", "let", "var", "function",
  "async", "await", "return", "if", "else", "for", "of", "in", "while",
  "try", "catch", "finally", "throw", "new", "class", "interface", "type",
  "extends", "implements", "public", "private", "protected", "static",
  "readonly", "using", "namespace", "void", "typeof", "keyof", "as",
  "satisfies", "switch", "case", "break", "continue", "enum", "struct",
  "record", "get", "set", "override", "sealed", "virtual", "abstract",
]);

const CODE_LITERALS = new Set(["true", "false", "null", "undefined", "NaN"]);

const SH_COMMANDS = new Set([
  "npx", "pnpx", "npm", "pnpm", "node", "codex", "grok", "agy", "pi", "git",
]);

function renderHighlightedCode(codeEl, source, langHint = "ts") {
  if (!codeEl) return;
  const text = typeof source === "string" ? source : "";
  clearNode(codeEl);
  if (!text) return;

  const lang = (langHint || "ts").toLowerCase();
  if (lang === "text" || lang === "txt" || lang === "plain" || lang === "markdown" || lang === "md") {
    codeEl.textContent = text;
    return;
  }
  const frag = document.createDocumentFragment();

  if (lang === "json") {
    const re = /("(?:\\.|[^"\\])*")(?=\s*:)|("(?:\\.|[^"\\])*")|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}[\],:]/g;
    appendTokensByRegex(frag, text, re, (m) => {
      if (m[1]) return "tok-prop";
      if (m[2]) return "tok-string";
      if (/^[{}[\],:]$/.test(m[0])) return "tok-punct";
      return "tok-number";
    });
  } else if (lang === "yaml" || lang === "yml") {
    const re = /(#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(^[\t ]*(?:-\s+)?)([A-Za-z0-9_.-]+)(?=:)|\b(?:true|false|null)\b|\b\d+(?:\.\d+)?\b/gm;
    re.lastIndex = 0;
    let lastIdx = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > lastIdx) frag.appendChild(document.createTextNode(text.slice(lastIdx, m.index)));
      if (m[1]) {
        frag.appendChild(el("span", "tok-comment", m[1]));
      } else if (m[2]) {
        frag.appendChild(el("span", "tok-string", m[2]));
      } else if (m[4]) {
        if (m[3]) frag.appendChild(document.createTextNode(m[3]));
        frag.appendChild(el("span", "tok-prop", m[4]));
      } else {
        frag.appendChild(el("span", "tok-number", m[0]));
      }
      lastIdx = m.index + m[0].length;
    }
    if (lastIdx < text.length) frag.appendChild(document.createTextNode(text.slice(lastIdx)));
  } else if (lang === "sh" || lang === "bash" || lang === "shell" || lang === "cli") {
    const re = /(#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|((?:^|\s)--?[A-Za-z0-9-]+)|(^\/[A-Za-z0-9_-]+)|(\b(?:npx|pnpx|npm|pnpm|node|codex|grok|agy|pi|git)\b)/gm;
    appendTokensByRegex(frag, text, re, (m) => {
      if (m[1]) return "tok-comment";
      if (m[2]) return "tok-string";
      if (m[3]) return "tok-flag";
      if (m[4]) return "tok-keyword";
      if (m[5] && SH_COMMANDS.has(m[5])) return "tok-keyword";
      return null;
    });
  } else if (lang === "html" || lang === "xml") {
    const re = /(<!--[\s\S]*?-->)|(<\/?[A-Za-z][A-Za-z0-9:-]*|\/>|>)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b[A-Za-z_:][A-Za-z0-9_.:-]*(?==))/g;
    appendTokensByRegex(frag, text, re, (m) => {
      if (m[1]) return "tok-comment";
      if (m[2]) return "tok-tag";
      if (m[3]) return "tok-string";
      if (m[4]) return "tok-attr";
      return null;
    });
  } else {
    const re =
      /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_$][A-Za-z0-9_$]*\b)(?=\s*\()|(\b[A-Z][A-Za-z0-9_]*\b)|(\b[A-Za-z_$][A-Za-z0-9_$]*\b)/g;
    appendTokensByRegex(frag, text, re, (m) => {
      if (m[1]) return "tok-comment";
      if (m[2]) return "tok-string";
      if (m[3]) return "tok-number";
      if (m[4]) {
        if (CODE_KEYWORDS.has(m[4])) return "tok-keyword";
        return "tok-fn";
      }
      if (m[5]) {
        if (CODE_LITERALS.has(m[5])) return "tok-number";
        return "tok-type";
      }
      if (m[6]) {
        if (CODE_KEYWORDS.has(m[6])) return "tok-keyword";
        if (CODE_LITERALS.has(m[6])) return "tok-number";
      }
      return null;
    });
  }

  codeEl.appendChild(frag);
}

/* ============================================================================
   EASED SCROLL-EDGE FADES
   ============================================================================ */
const scrollFadeEntries = new Map();

function syncScrollFade(node) {
  const axis = scrollFadeEntries.get(node);
  if (!node || !axis) return;
  if (axis === "x") {
    const maxScroll = Math.max(0, node.scrollWidth - node.clientWidth);
    node.dataset.fadeLeft = node.scrollLeft > 4 ? "true" : "false";
    node.dataset.fadeRight = maxScroll - node.scrollLeft > 4 ? "true" : "false";
  } else {
    const maxScroll = Math.max(0, node.scrollHeight - node.clientHeight);
    node.dataset.fadeTop = node.scrollTop > 4 ? "true" : "false";
    node.dataset.fadeBottom = maxScroll - node.scrollTop > 4 ? "true" : "false";
  }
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
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(update);
    ro.observe(node);
  }
  requestAnimationFrame(update);
}

function syncAllScrollFades() {
  for (const node of scrollFadeEntries.keys()) {
    syncScrollFade(node);
  }
}

function createSvgIcon(paths, size = 14) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("icon");
  for (const d of paths) {
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", d);
    p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "1.8");
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    svg.appendChild(p);
  }
  return svg;
}

function createCopyButton(idleText, doneText, textToCopy, extraClass = "btn btn-ghost btn-sm") {
  const btn = el("button", `${extraClass} btn-copy`);
  btn.type = "button";

  const idleSpan = el("span", "copy-state copy-state-idle", idleText);
  const doneSpan = el("span", "copy-state copy-state-done", doneText);
  doneSpan.setAttribute("aria-hidden", "true");

  btn.append(idleSpan, doneSpan);
  btn.addEventListener("click", () => {
    void copyWithFeedback(textToCopy, btn);
  });
  return btn;
}

/* ============================================================================
   APPLE FLUID PHYSICS HELPERS (Rubber-banding + Momentum Projection)
   ============================================================================ */
function rubberband(overshoot, dimension, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

function projectMomentum(velocityPxPerSec, decelerationRate = 0.998) {
  return ((velocityPxPerSec / 1000) * decelerationRate) / (1 - decelerationRate);
}

/* ============================================================================
   THEME MANAGEMENT
   ============================================================================ */
let themeTransitionTimer = null;

function initTheme() {
  const saved = (() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      return null;
    }
  })();

  const prefersDark =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = saved === "dark" || saved === "light" ? saved : prefersDark ? "dark" : "light";
  applyTheme(theme, false);

  const toggle = document.getElementById("theme-toggle");
  if (toggle) {
    toggle.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      applyTheme(next, true);
    });
  }

  const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "");
  const kbd = document.getElementById("cmd-shortcut-kbd");
  if (kbd) {
    kbd.textContent = isMac ? "⌘K" : "Ctrl K";
  }
}

function applyTheme(theme, persist) {
  if (persist && !prefersReducedMotion()) {
    document.documentElement.dataset.themeTransition = "true";
    if (themeTransitionTimer) clearTimeout(themeTransitionTimer);
    themeTransitionTimer = setTimeout(() => {
      delete document.documentElement.dataset.themeTransition;
    }, 260);
  }
  document.documentElement.dataset.theme = theme;
  const toggle = document.getElementById("theme-toggle");
  if (toggle) {
    toggle.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    toggle.setAttribute(
      "aria-label",
      theme === "dark" ? "Switch to light theme" : "Switch to dark theme",
    );
  }
  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage restrictions
    }
  }
}

/* ============================================================================
   DUPLICATED CLIP-PATH TAB INDICATOR
   ============================================================================ */
const clipTabContainers = new Set();

function syncClipTabs(container) {
  if (!container) return;
  const track = container.querySelector("[data-clip-track]");
  const overlay = container.querySelector("[data-clip-overlay]");
  if (!track || !overlay) return;

  const activeBtn = track.querySelector('[aria-selected="true"]');
  if (!activeBtn) return;

  const trackWidth = track.offsetWidth;
  if (trackWidth <= 0) return;

  const left = activeBtn.offsetLeft;
  const right = Math.max(0, trackWidth - (activeBtn.offsetLeft + activeBtn.offsetWidth));
  overlay.style.clipPath = `inset(0px ${right}px 0px ${left}px round 8px)`;
}

function registerClipTabs(container) {
  if (!container) return;
  clipTabContainers.add(container);
  syncClipTabs(container);
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(() => syncClipTabs(container));
    ro.observe(container);
  }
}

/* ============================================================================
   SONNER-STYLE STACKED TOAST SYSTEM
   ============================================================================ */
const toasts = [];
let toastSeq = 0;
let toasterExpanded = false;

function getToasterEl() {
  return document.getElementById("toaster");
}

function layoutToasts() {
  const toaster = getToasterEl();
  if (!toaster) return;
  toaster.dataset.expanded = toasterExpanded ? "true" : "false";

  const active = toasts.filter((t) => !t.removed);
  let cumulativeY = 0;

  for (let i = 0; i < active.length; i++) {
    const item = active[i];
    if (i >= 3) {
      item.node.style.opacity = "0";
      item.node.style.pointerEvents = "none";
      continue;
    }
    item.node.style.zIndex = String(50 - i);
    item.node.style.pointerEvents = "auto";

    if (toasterExpanded) {
      item.node.style.setProperty("--toast-y", `${-cumulativeY}px`);
      item.node.style.setProperty("--toast-scale", "1");
      item.node.style.opacity = "1";
      cumulativeY += (item.node.offsetHeight || 48) + 10;
    } else {
      const offsetY = i * -11;
      const scale = Math.max(0.88, 1 - i * 0.05);
      item.node.style.setProperty("--toast-y", `${offsetY}px`);
      item.node.style.setProperty("--toast-scale", String(scale));
      item.node.style.opacity = String(Math.max(0.55, 1 - i * 0.22));
    }
  }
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
    if (t.timer) {
      clearTimeout(t.timer);
      t.timer = null;
    }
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
  const toaster = getToasterEl();
  if (!toaster) return;

  const li = el("li", "toast-item");
  li.dataset.tone = tone;
  li.setAttribute("role", "status");

  const body = el("div", "toast-body");
  const dot = el("span", "toast-dot");
  dot.setAttribute("aria-hidden", "true");
  const text = el("span", "toast-text", message);
  body.append(dot, text);

  const closeBtn = el("button", "toast-close");
  closeBtn.type = "button";
  closeBtn.setAttribute("aria-label", "Dismiss notification");
  closeBtn.appendChild(createSvgIcon(["M6 6l12 12", "M18 6L6 18"], 13));
  li.append(body, closeBtn);

  const entry = {
    id: ++toastSeq,
    node: li,
    removed: false,
    paused: false,
    remaining: 2600,
    startedAt: performance.now(),
    timer: null,
  };

  closeBtn.addEventListener("click", () => dismissToast(entry));

  let tracking = false;
  let dragging = false;
  let startX = 0;
  let dx = 0;
  let samples = [];

  li.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    if (tracking) return;
    tracking = true;
    dragging = false;
    startX = e.clientX;
    dx = 0;
    samples = [{ p: e.clientX, t: performance.now() }];
  });

  li.addEventListener("pointermove", (e) => {
    if (!tracking) return;
    const raw = e.clientX - startX;
    if (!dragging) {
      if (Math.abs(raw) < 6) return;
      dragging = true;
      li.dataset.swiping = "true";
      safeSetPointerCapture(li, e.pointerId);
      pauseAllToastTimers();
    }
    const now = performance.now();
    samples.push({ p: e.clientX, t: now });
    while (samples.length > 2 && now - samples[0].t > 100) {
      samples.shift();
    }
    dx = raw < 0 ? -rubberband(-raw, 180, 0.35) : raw;
    li.style.transform = `translate3d(${dx}px, var(--toast-y, 0px), 0) scale(var(--toast-scale, 1))`;
    li.style.opacity = String(Math.max(0.25, 1 - Math.abs(dx) / 220));
  });

  const endSwipe = (e) => {
    if (!tracking) return;
    tracking = false;
    if (!dragging) return;
    dragging = false;
    delete li.dataset.swiping;
    safeReleasePointerCapture(li, e.pointerId);

    const velocity = computeRecentVelocity(samples, performance.now());
    if (dx > 84 || (dx > 24 && velocity > 0.11)) {
      li.style.transform = `translate3d(115%, var(--toast-y, 0px), 0)`;
      li.style.opacity = "0";
      dismissToast(entry);
    } else {
      li.style.transform = "";
      layoutToasts();
      resumeAllToastTimers();
    }
  };

  li.addEventListener("pointerup", endSwipe);
  li.addEventListener("pointercancel", endSwipe);
  li.addEventListener("lostpointercapture", endSwipe);

  toasts.unshift(entry);
  toaster.appendChild(li);

  while (toasts.filter((t) => !t.removed).length > 4) {
    const oldest = [...toasts].reverse().find((t) => !t.removed);
    if (oldest) dismissToast(oldest);
    else break;
  }

  requestAnimationFrame(layoutToasts);

  if (!document.hidden && !toasterExpanded) {
    entry.timer = setTimeout(() => dismissToast(entry), entry.remaining);
  } else {
    entry.paused = true;
  }
}

function initToasterListeners() {
  const toaster = getToasterEl();
  if (!toaster) return;

  toaster.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "touch") return;
    toasterExpanded = true;
    pauseAllToastTimers();
    layoutToasts();
  });

  toaster.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "touch") return;
    toasterExpanded = false;
    layoutToasts();
    resumeAllToastTimers();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      pauseAllToastTimers();
    } else {
      resumeAllToastTimers();
    }
  });
}

/* ============================================================================
   CLIPBOARD COPY WITH BLUR-MASKED ZERO-CLS STATE SWAP
   ============================================================================ */
const copyResetTimers = new WeakMap();

async function copyWithFeedback(text, buttonEl, toastLabel) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "readonly");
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
      copyResetTimers.set(
        buttonEl,
        setTimeout(() => {
          delete buttonEl.dataset.copied;
        }, 1600),
      );
    }
    const shortPreview = text.replace(/\s+/g, " ").trim();
    showToast(
      toastLabel ||
        `Copied: ${shortPreview.length > 52 ? `${shortPreview.slice(0, 49)}…` : shortPreview}`,
      "success",
    );
  } catch {
    showToast("Clipboard unavailable in this browser context.", "error");
  }
}

/* ============================================================================
   SMART ORIGIN-AWARE TOOLTIP PORTAL (Instant subsequent hover)
   ============================================================================ */
function initTooltips() {
  const portal = document.getElementById("tooltip-portal");
  if (!portal) return;

  let activeTarget = null;
  let openTimer = null;
  let lastClosedAt = 0;

  function placeTooltip(target) {
    const text = target.getAttribute("data-tooltip");
    if (!text) return;
    portal.style.left = "0px";
    portal.style.top = "0px";
    portal.textContent = text;

    const rect = target.getBoundingClientRect();
    const tipRect = portal.getBoundingClientRect();
    const gap = 8;

    let top = rect.top - tipRect.height - gap;
    let originY = "bottom";
    if (top < 10) {
      top = rect.bottom + gap;
      originY = "top";
    }

    let left = rect.left + rect.width / 2 - tipRect.width / 2;
    left = Math.max(10, Math.min(window.innerWidth - tipRect.width - 10, left));

    portal.style.left = `${Math.round(left)}px`;
    portal.style.top = `${Math.round(top)}px`;
    portal.style.transformOrigin = `center ${originY}`;
  }

  function showFor(target) {
    if (openTimer) clearTimeout(openTimer);
    activeTarget = target;
    const isInstant = performance.now() - lastClosedAt < 500 || portal.dataset.state === "open";
    portal.dataset.instant = isInstant ? "true" : "false";

    const openNow = () => {
      if (activeTarget !== target) return;
      placeTooltip(target);
      portal.dataset.state = "open";
    };

    if (isInstant) {
      openNow();
    } else {
      openTimer = setTimeout(openNow, 300);
    }
  }

  function hideTooltip() {
    if (openTimer) {
      clearTimeout(openTimer);
      openTimer = null;
    }
    if (portal.dataset.state === "open") {
      lastClosedAt = performance.now();
    }
    activeTarget = null;
    portal.dataset.state = "closed";
  }

  document.addEventListener("pointerover", (e) => {
    if (e.pointerType === "touch") return;
    const target = e.target.closest("[data-tooltip]");
    if (target && target !== activeTarget) {
      showFor(target);
    }
  });

  document.addEventListener("pointerout", (e) => {
    if (!activeTarget) return;
    const related = e.relatedTarget;
    if (related && activeTarget.contains(related)) return;
    const nextTip = related && related.closest ? related.closest("[data-tooltip]") : null;
    if (!nextTip) {
      hideTooltip();
    }
  });

  hideActiveTooltip = hideTooltip;

  document.addEventListener("pointerdown", hideTooltip);
  document.addEventListener("focusin", (e) => {
    const target = e.target.closest ? e.target.closest("[data-tooltip]") : null;
    if (target) showFor(target);
  });

  document.addEventListener("focusout", hideTooltip);
  window.addEventListener("scroll", hideTooltip, { passive: true });
}

/* ============================================================================
   HERO INSTALL PILL
   ============================================================================ */
function initHeroInstall() {
  const cmdEl = document.getElementById("hero-install-cmd");
  const copyBtn = document.getElementById("hero-copy-btn");
  if (cmdEl) {
    attachScrollFade(cmdEl, "x");
  }
  if (copyBtn) {
    copyBtn.addEventListener("click", () => {
      void copyWithFeedback(DEFAULT_INSTALL_CMD, copyBtn);
    });
  }
}

/* ============================================================================
   MAIN WORKBENCH TABS (Horizontal-only scroll sync; zero mobile scroll jump)
   ============================================================================ */
function switchTab(tabName, scrollToWorkbench = false) {
  state.activeTab = tabName;
  const tabRoot = document.getElementById("main-tabs");
  if (tabRoot) {
    let activeBtn = null;
    for (const btn of tabRoot.querySelectorAll(".clip-tab-btn")) {
      const selected = btn.dataset.tab === tabName;
      btn.setAttribute("aria-selected", selected ? "true" : "false");
      btn.tabIndex = selected ? 0 : -1;
      if (selected) activeBtn = btn;
    }
    syncClipTabs(tabRoot);
    if (activeBtn && tabRoot.scrollWidth > tabRoot.clientWidth) {
      const targetLeft = Math.max(
        0,
        activeBtn.offsetLeft - (tabRoot.clientWidth - activeBtn.offsetWidth) / 2,
      );
      tabRoot.scrollTo({ left: targetLeft, behavior: scrollBehavior() });
      syncScrollFade(tabRoot);
    }
  }

  const panels = [
    ["guides", "panel-guides"],
    ["scanner", "panel-scanner"],
    ["benchmarks", "panel-benchmarks"],
    ["cli", "panel-cli"],
  ];
  for (const [name, id] of panels) {
    const panel = document.getElementById(id);
    if (panel) {
      panel.classList.toggle("hidden", name !== tabName);
    }
  }

  requestAnimationFrame(syncAllScrollFades);

  if (scrollToWorkbench) {
    const wb = document.getElementById("workbench");
    if (wb) wb.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  }
}

/* ============================================================================
   PANEL 1: GUIDES (Origin-aware type popover + quiet domain rail + hairline list)
   ============================================================================ */
function initTypePopover() {
  const trigger = document.getElementById("guide-type-trigger");
  const menu = document.getElementById("guide-type-menu");
  const label = document.getElementById("guide-type-label");
  const anchor = document.getElementById("type-filter-anchor");
  if (!trigger || !menu || !label) return;

  const options = [...menu.querySelectorAll(".popover-option")];
  const labels = {
    all: "Type: All",
    platform: "Type: Platform",
    discipline: "Type: Discipline",
    integration: "Type: Integration",
    pattern: "Type: Pattern",
  };

  function syncMenuAlignment() {
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const menuWidth = Math.max(menu.offsetWidth || 214, 214);
    const fitsRightAligned = rect.right - menuWidth >= 12;
    const fitsLeftAligned = rect.left + menuWidth <= window.innerWidth - 12;
    menu.dataset.align = fitsRightAligned || !fitsLeftAligned ? "right" : "left";
  }

  function setMenuOpen(open) {
    if (open) syncMenuAlignment();
    menu.dataset.state = open ? "open" : "closed";
    trigger.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
      const selected = options.find((o) => o.getAttribute("aria-selected") === "true") || options[0];
      selected.focus();
    }
  }

  closeTypePopover = () => setMenuOpen(false);

  trigger.addEventListener("click", () => {
    setMenuOpen(menu.dataset.state !== "open");
  });

  for (const opt of options) {
    opt.addEventListener("click", () => {
      const val = opt.dataset.type || "all";
      state.guideType = val;
      for (const o of options) {
        o.setAttribute("aria-selected", o === opt ? "true" : "false");
      }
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
    } else if (e.key === "Tab") {
      setMenuOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      options[(idx + 1) % options.length].focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      options[(idx - 1 + options.length) % options.length].focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      options[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      options[options.length - 1]?.focus();
    }
  });

  if (anchor) {
    anchor.addEventListener("focusout", (e) => {
      if (menu.dataset.state === "open" && !anchor.contains(e.relatedTarget)) {
        setMenuOpen(false);
      }
    });
  }

  document.addEventListener("pointerdown", (e) => {
    if (menu.dataset.state === "open" && !e.target.closest("#type-filter-anchor")) {
      setMenuOpen(false);
    }
  });
}

function formatDomainLabel(slug) {
  return DOMAIN_LABELS[slug] || slug;
}

function renderDomainRail() {
  const rail = document.getElementById("domain-rail");
  if (!rail || !state.data) return;
  clearNode(rail);

  const allTab = el("button", `domain-tab${state.guideCategory === "all" ? " active" : ""}`, "All");
  allTab.type = "button";
  allTab.setAttribute("aria-pressed", state.guideCategory === "all" ? "true" : "false");
  allTab.addEventListener("click", () => {
    state.guideCategory = "all";
    renderDomainRail();
    renderGuides();
  });
  rail.appendChild(allTab);

  for (const cat of state.data.categories) {
    const active = state.guideCategory === cat.slug;
    const tab = el("button", `domain-tab${active ? " active" : ""}`, formatDomainLabel(cat.slug));
    tab.type = "button";
    tab.setAttribute("aria-pressed", active ? "true" : "false");
    tab.setAttribute("data-tooltip", `${cat.title} (${cat.guideCount})`);
    tab.addEventListener("click", () => {
      state.guideCategory = cat.slug;
      renderDomainRail();
      renderGuides();
    });
    rail.appendChild(tab);
  }
  requestAnimationFrame(() => syncScrollFade(rail));
}

function renderGuides() {
  const listEl = document.getElementById("guides-list");
  const countEl = document.getElementById("guide-count-label");
  const resetBtn = document.getElementById("guide-reset-filters");
  const clearBtn = document.getElementById("guide-search-clear");
  if (!listEl || !countEl || !state.data) return;

  const query = state.guideQuery.trim().toLowerCase();
  const hasFilters =
    query.length > 0 || state.guideCategory !== "all" || state.guideType !== "all";
  if (resetBtn) resetBtn.classList.toggle("hidden", !hasFilters);
  if (clearBtn) clearBtn.classList.toggle("hidden", query.length === 0);

  const filtered = state.data.guides.filter((g) => {
    if (state.guideCategory !== "all" && g.category !== state.guideCategory) return false;
    if (state.guideType !== "all" && g.guideType !== state.guideType) return false;
    if (!query) return true;
    const haystack = [
      g.id,
      g.title,
      g.description,
      g.overview,
      g.category,
      formatDomainLabel(g.category),
      g.guideType,
      ...(g.platforms || []),
      ...(g.standards || []),
      ...(g.relatedRules || []),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });

  countEl.textContent =
    filtered.length === state.data.guides.length
      ? `${state.data.guides.length} guides`
      : `Showing ${pluralize(filtered.length, "guide", "guides")} of ${state.data.guides.length}`;
  clearNode(listEl);

  if (filtered.length === 0) {
    const empty = el("div", "empty-state");
    empty.append(
      el("strong", "", "No matching guides"),
      el("p", "", "Try clearing the search query or switching back to all domains."),
    );
    const btn = el("button", "btn btn-secondary btn-sm", "Reset filters");
    btn.type = "button";
    btn.addEventListener("click", resetGuideFilters);
    empty.appendChild(btn);
    listEl.appendChild(empty);
    return;
  }

  for (const guide of filtered) {
    const row = el("button", "guide-row");
    row.type = "button";
    row.addEventListener("click", () => openGuideDrawer(guide.id, row));

    const main = el("div", "guide-row-main");
    main.append(
      el("h3", "guide-row-title", guide.title || guide.id),
      el("p", "guide-row-desc", guide.description),
    );

    const aside = el("div", "guide-row-aside");
    aside.append(
      el("span", "guide-row-domain", formatDomainLabel(guide.category)),
      el("span", "guide-row-arrow", "→"),
    );

    row.append(main, aside);
    listEl.appendChild(row);
  }
}

function resetGuideFilters() {
  state.guideQuery = "";
  state.guideCategory = "all";
  state.guideType = "all";
  const searchEl = document.getElementById("guide-search");
  if (searchEl) searchEl.value = "";
  const typeLabel = document.getElementById("guide-type-label");
  if (typeLabel) typeLabel.textContent = "Type: All";
  const menu = document.getElementById("guide-type-menu");
  if (menu) {
    for (const opt of menu.querySelectorAll(".popover-option")) {
      opt.setAttribute("aria-selected", opt.dataset.type === "all" ? "true" : "false");
    }
  }
  renderDomainRail();
  renderGuides();
}

/* ============================================================================
   PANEL 2: LIVE LEGACY CHECKER + 30-RULE DISCLOSURE
   ============================================================================ */
function getSnippetFileFindings(snippet) {
  if (!snippet) return 0;
  if (typeof snippet.fileFindings === "number") return snippet.fileFindings;
  return scanFileContent(snippet.file || "snippet.ts", snippet.code || "", {}).length;
}

function computeBrowserModernizationScore(rawResults) {
  const ruleCounts = new Map();
  for (const item of rawResults) {
    const f = item.finding;
    const sev = f.severity || RULE_MAP.get(f.ruleId)?.severity || "warning";
    const existing = ruleCounts.get(f.ruleId);
    if (existing) {
      existing.count += 1;
      if (SEVERITY_RANK[sev] > SEVERITY_RANK[existing.severity]) {
        existing.severity = sev;
      }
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
  let grade = "F";
  if (score >= 95) grade = "A+";
  else if (score >= 90) grade = "A";
  else if (score >= 80) grade = "B";
  else if (score >= 70) grade = "C";
  else if (score >= 60) grade = "D";

  return { score, grade, triggeredRules: ruleCounts.size };
}

function runLiveScan() {
  const editor = document.getElementById("scanner-code-input");
  const filenameInput = document.getElementById("scanner-filename");
  const contentSdkToggle = document.getElementById("scanner-has-content-sdk");
  const listEl = document.getElementById("live-findings-list");
  const summaryEl = document.getElementById("scanner-findings-summary");
  const scoreValEl = document.getElementById("live-score-value");
  const scoreGradeEl = document.getElementById("live-score-grade");
  const scoreFillEl = document.getElementById("live-score-fill");

  if (!editor || !listEl) return;

  const filePath = (filenameInput?.value || "src/snippet.tsx").trim() || "src/snippet.tsx";
  const content = editor.value || "";
  const ctx = {
    workspaceHasSitecoreContentSdk: Boolean(contentSdkToggle?.checked),
  };

  const results = scanFileContent(filePath, content, ctx);
  const { score, grade } = computeBrowserModernizationScore(results);

  if (scoreValEl) scoreValEl.textContent = String(score);
  if (scoreGradeEl) {
    scoreGradeEl.textContent = grade;
    if (score >= 90) delete scoreGradeEl.dataset.tier;
    else if (score >= 70) scoreGradeEl.dataset.tier = "warn";
    else scoreGradeEl.dataset.tier = "fail";
  }
  if (scoreFillEl) {
    scoreFillEl.style.transform = `scaleX(${score / 100})`;
    scoreFillEl.style.backgroundColor =
      score >= 90 ? "var(--success)" : score >= 70 ? "var(--warning)" : "var(--danger)";
  }

  if (summaryEl) {
    summaryEl.textContent = pluralize(results.length, "finding", "findings");
  }

  clearNode(listEl);

  if (results.length === 0) {
    const clean = el("div", "finding-clean");
    const iconWrap = el("span", "finding-clean-icon");
    iconWrap.appendChild(createSvgIcon(["M5 13l4 4L19 7"], 15));
    clean.append(
      iconWrap,
      el("strong", "", content.trim() ? "Zero legacy patterns detected" : "Ready to check"),
      el(
        "p",
        "",
        content.trim()
          ? "This snippet clears all 30 deterministic checks and false-positive guards."
          : "Pick a fixture above or paste code to scan locally.",
      ),
    );
    listEl.appendChild(clean);
    listEl.scrollTop = 0;
    requestAnimationFrame(() => syncScrollFade(listEl));
    return;
  }

  for (const item of results) {
    const f = item.finding;
    const sev = f.severity || RULE_MAP.get(f.ruleId)?.severity || "warning";
    const dotClass = sev === "error" ? "dot-fail" : sev === "warning" ? "dot-warn" : "dot-note";

    const card = el("article", "finding-item");
    const head = el("div", "finding-head");
    const left = el("div", "finding-rule-wrap");
    const dot = el("span", `status-dot ${dotClass}`);
    dot.setAttribute("aria-hidden", "true");
    left.append(dot, el("span", "finding-rule-id", f.ruleId));
    head.append(left, el("span", "finding-line", `line ${f.line}`));

    const msg = el("p", "finding-msg", f.message);
    const snip = el("pre", "finding-snippet");
    const snipCode = el("code");
    renderHighlightedCode(snipCode, f.snippet, inferLanguageFromPath(filePath));
    snip.appendChild(snipCode);

    const foot = el("div", "finding-foot");
    foot.appendChild(el("span", "finding-guard", `Drop guard: ${f.dropWhen}`));
    const guideBtn = el("button", "text-btn", `Open guide →`);
    guideBtn.type = "button";
    guideBtn.addEventListener("click", () => openGuideDrawer(item.guideId, guideBtn));
    foot.appendChild(guideBtn);

    card.append(head, msg, snip, foot);
    listEl.appendChild(card);
  }

  if (state.data && !state.scannerShowingModern) {
    const activeTask = state.data.evals.tasks.find((t) => t.id === state.scannerPresetId);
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
      const note = el("div", "scanner-fixture-note");
      note.append(
        document.createTextNode("Primary file "),
        el("code", "", baseSnip.file),
        document.createTextNode(
          ` (${pluralize(results.length, "finding", "findings")} here; ${activeTask.baselineFindings} total across ${baseSnip.totalFiles} fixture files including `,
        ),
        el("code", "", (baseSnip.siblingFiles || []).join(", ")),
        document.createTextNode(")."),
      );
      listEl.appendChild(note);
    }
  }

  requestAnimationFrame(() => syncScrollFade(listEl));
}

function loadScannerPreset(taskId, useModern = false) {
  if (!state.data) return;
  const task = state.data.evals.tasks.find((t) => t.id === taskId);
  if (!task) return;

  state.scannerPresetId = taskId;
  state.scannerShowingModern = useModern;

  const snippet = useModern ? task.goldenSnippet : task.baselineSnippet;
  const editor = document.getElementById("scanner-code-input");
  const filenameInput = document.getElementById("scanner-filename");

  if (editor && snippet) editor.value = snippet.code;
  if (filenameInput && snippet) filenameInput.value = snippet.file;

  const wrap = document.getElementById("scanner-presets");
  if (wrap) {
    for (const btn of wrap.querySelectorAll(".pill-btn")) {
      const match = btn.dataset.presetId === taskId;
      btn.classList.toggle("active", match);
      btn.setAttribute("aria-pressed", match ? "true" : "false");
    }
  }

  for (const segBtn of document.querySelectorAll("[data-scanner-mode]")) {
    const match = segBtn.dataset.scannerMode === (useModern ? "modern" : "legacy");
    segBtn.classList.toggle("active", match);
    segBtn.setAttribute("aria-pressed", match ? "true" : "false");
  }

  runLiveScan();
}

function initScannerPlayground() {
  const wrap = document.getElementById("scanner-presets");
  if (wrap) {
    clearNode(wrap);
    for (const p of SCANNER_PRESET_IDS) {
      const btn = el("button", `pill-btn${p.id === state.scannerPresetId ? " active" : ""}`, p.label);
      btn.type = "button";
      btn.dataset.presetId = p.id;
      btn.setAttribute("aria-pressed", p.id === state.scannerPresetId ? "true" : "false");
      btn.addEventListener("click", () => loadScannerPreset(p.id, false));
      wrap.appendChild(btn);
    }
  }

  for (const segBtn of document.querySelectorAll("[data-scanner-mode]")) {
    segBtn.addEventListener("click", () => {
      loadScannerPreset(state.scannerPresetId, segBtn.dataset.scannerMode === "modern");
    });
  }

  const editor = document.getElementById("scanner-code-input");
  const filenameInput = document.getElementById("scanner-filename");
  const contentSdkToggle = document.getElementById("scanner-has-content-sdk");
  const clearBtn = document.getElementById("scanner-clear-code");

  let scanDebounceTimer = null;
  const scheduleLiveScan = () => {
    if (scanDebounceTimer) {
      clearTimeout(scanDebounceTimer);
      scanDebounceTimer = null;
    }
    const len = editor ? editor.value.length : 0;
    if (len > 8000) {
      scanDebounceTimer = setTimeout(runLiveScan, 90);
    } else {
      runLiveScan();
    }
  };

  if (editor) editor.addEventListener("input", scheduleLiveScan);
  if (filenameInput) filenameInput.addEventListener("input", runLiveScan);
  if (contentSdkToggle) contentSdkToggle.addEventListener("change", runLiveScan);

  if (clearBtn && editor) {
    clearBtn.addEventListener("click", () => {
      editor.value = "";
      runLiveScan();
      editor.focus();
    });
  }

  loadScannerPreset(state.scannerPresetId, false);
}

function renderRules() {
  const listEl = document.getElementById("rules-list");
  const countEl = document.getElementById("rule-count-label");
  if (!listEl || !countEl || !state.data) return;

  const query = state.ruleQuery.trim().toLowerCase();
  const severity = state.ruleSeverity;

  const filtered = state.data.rules.filter((r) => {
    if (severity !== "all" && r.severity !== severity) return false;
    if (!query) return true;
    const haystack = [r.ruleId, r.guideId, r.severity, r.message, r.keepWhen, r.dropWhen]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });

  countEl.textContent =
    filtered.length === state.data.rules.length
      ? `${state.data.rules.length} deterministic checks`
      : `Showing ${pluralize(filtered.length, "check", "checks")} of ${state.data.rules.length}`;
  clearNode(listEl);

  if (filtered.length === 0) {
    const empty = el("div", "empty-state");
    empty.appendChild(el("p", "", "No checks match your filter."));
    listEl.appendChild(empty);
    return;
  }

  for (const rule of filtered) {
    const row = el("article", "rule-row");
    row.id = `rule-${rule.ruleId}`;

    const dotClass =
      rule.severity === "error" ? "dot-fail" : rule.severity === "warning" ? "dot-warn" : "dot-note";

    const top = el("div", "rule-row-top");
    const title = el("h3", "rule-row-title");
    const dot = el("span", `status-dot ${dotClass}`);
    dot.setAttribute("aria-hidden", "true");
    title.append(dot, document.createTextNode(rule.ruleId));

    const sev = el("span", `badge badge-${rule.severity === "error" ? "error" : rule.severity === "warning" ? "warning" : "domain"}`, rule.severity);
    top.append(title, sev);

    const msg = el("p", "rule-row-desc", rule.message);

    const guards = el("div", "rule-row-guards");
    const keep = el("div");
    keep.append(el("strong", "", "Keep when: "), document.createTextNode(rule.keepWhen));
    const drop = el("div");
    drop.append(el("strong", "", "Drop when: "), document.createTextNode(rule.dropWhen));
    guards.append(keep, drop);

    const actions = el("div", "rule-row-actions");
    const guideBtn = el("button", "text-btn", `Open guide: ${rule.guideId} →`);
    guideBtn.type = "button";
    guideBtn.addEventListener("click", () => openGuideDrawer(rule.guideId, guideBtn));
    actions.appendChild(guideBtn);

    const matchingTask = state.data.evals.tasks.find((t) =>
      (t.disallowedLegacyRules || []).includes(rule.ruleId),
    );
    if (matchingTask) {
      const testBtn = el("button", "text-btn", "Try in scanner ↑");
      testBtn.type = "button";
      testBtn.addEventListener("click", () => {
        loadScannerPreset(matchingTask.id, false);
        const ws = document.querySelector(".scanner-workspace");
        if (ws) ws.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
      });
      actions.appendChild(testBtn);
    }

    row.append(top, msg, guards, actions);
    listEl.appendChild(row);
  }
}

function jumpToRule(ruleId) {
  state.ruleQuery = ruleId;
  state.ruleSeverity = "all";
  const search = document.getElementById("rule-search");
  if (search) search.value = ruleId;
  for (const pill of document.querySelectorAll("#rule-severity-pills .pill-btn")) {
    const active = pill.dataset.severity === "all";
    pill.classList.toggle("active", active);
    pill.setAttribute("aria-pressed", active ? "true" : "false");
  }
  const disclosure = document.getElementById("rules-disclosure");
  if (disclosure) disclosure.open = true;
  renderRules();
  switchTab("scanner", false);
  requestAnimationFrame(() => {
    const ruleEl = document.getElementById(`rule-${ruleId}`);
    if (ruleEl) ruleEl.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  });
}

/* ============================================================================
   PANEL 3: BENCHMARKS (Editorial hairline list -> Vaul Diff Drawer)
   ============================================================================ */
function renderEvals() {
  const listEl = document.getElementById("eval-list");
  const headingEl = document.getElementById("bench-heading");
  const copyEl = document.getElementById("bench-summary-copy");
  if (!listEl || !state.data) return;

  const { evals } = state.data;
  const cal = evals.calibration;
  const basePct = Math.round(cal.baselinePassRate * 100);
  const goldPct = Math.round(cal.goldenPassRate * 100);

  if (headingEl) {
    headingEl.textContent = `${evals.taskCount} calibrated benchmarks`;
  }
  if (copyEl) {
    copyEl.textContent = `${basePct}% legacy baseline pass → ${goldPct}% modern golden pass. Click any benchmark to inspect the before/after code.`;
  }

  clearNode(listEl);
  for (const task of evals.tasks) {
    const row = el("button", "bench-row");
    row.type = "button";
    row.addEventListener("click", () => openTaskDrawer(task.id, row));

    const main = el("div", "bench-row-main");
    const primaryGuide = task.expectedGuides[0] || "";
    main.append(
      el("h3", "bench-row-title", task.title),
      el(
        "p",
        "bench-row-sub",
        primaryGuide ? `${formatDomainLabel(task.category)} · ${primaryGuide}` : formatDomainLabel(task.category),
      ),
    );

    const aside = el("div", "bench-row-aside");
    const delta = el("span", "bench-delta");
    const failDot = el("span", `status-dot ${task.baselinePassed ? "dot-pass" : "dot-fail"}`);
    failDot.setAttribute("aria-hidden", "true");
    const passDot = el("span", `status-dot ${task.goldenPassed ? "dot-pass" : "dot-fail"}`);
    passDot.setAttribute("aria-hidden", "true");
    delta.append(
      failDot,
      document.createTextNode(`${task.baselineFindings} → `),
      passDot,
      document.createTextNode(String(task.goldenFindings)),
    );

    aside.append(delta, el("span", "bench-row-action", "Compare →"));
    row.append(main, aside);
    listEl.appendChild(row);
  }
}

/* ============================================================================
   PANEL 4: INSTALL & PROGRESSIVE ADVANCED CONFIG
   ============================================================================ */
function updateCliBuilderOutput() {
  if (!state.data) return;
  const ecosystems = state.data.ecosystems || [];
  const eco = ecosystems.find((e) => e.id === state.cliAgent) || ecosystems[0];

  const base =
    state.cliRunner === "pnpx"
      ? "pnpx modern-dx-guidance@latest"
      : state.cliRunner === "local"
        ? "node skills/modern-dx-guidance/modern-dx.mjs"
        : "npx -y modern-dx-guidance@latest";

  const args = ["install"];
  if (state.cliBundle === "all") args.push("--all");
  if (state.cliBundle === "dx-only") args.push("--dx-only");
  if (eco && eco.agentFlag !== "agents") {
    args.push("--agent", eco.agentFlag);
  }
  if (state.cliGlobal) args.push("--global");

  const fullCmd = `${base} ${args.join(" ")}`;
  const cmdEl = document.getElementById("cli-generated-cmd");
  const targetEl = document.getElementById("cli-target-dir");
  const pluginBlock = document.getElementById("cli-plugin-block");
  const pluginCmd = document.getElementById("cli-plugin-cmd");
  const pluginLabel = document.getElementById("cli-plugin-label");

  if (cmdEl) renderHighlightedCode(cmdEl, fullCmd, "sh");
  if (targetEl && eco) {
    const prefix = state.cliGlobal ? "~/" : "./";
    targetEl.textContent = `Target: ${eco.id === "all" ? eco.skillsDir : `${prefix}${eco.skillsDir}`}`;
  }

  if (pluginBlock && pluginCmd && pluginLabel) {
    if (eco && eco.pluginCommand) {
      pluginBlock.classList.remove("hidden");
      pluginLabel.textContent = `${eco.name} native plugin`;
      renderHighlightedCode(pluginCmd, eco.pluginCommand, "sh");
    } else {
      pluginBlock.classList.add("hidden");
    }
  }
}

function updateMdgrcOutput() {
  const cfg = {
    deliveryProfile: state.mdgrcProfile,
  };
  if (state.mdgrcPreview) cfg.allowPreviewFeatures = true;
  if (state.mdgrcNoTelemetry) cfg.telemetry = false;

  const pre = document.getElementById("mdgrc-preview-json");
  if (pre) {
    renderHighlightedCode(pre, JSON.stringify(cfg, null, 2), "json");
  }
}

function initCliBuilder() {
  const agentWrap = document.getElementById("cli-agent-chips");
  if (agentWrap && state.data) {
    clearNode(agentWrap);
    for (const eco of state.data.ecosystems || []) {
      const btn = el("button", `pill-btn${eco.id === state.cliAgent ? " active" : ""}`, eco.name);
      btn.type = "button";
      btn.setAttribute("aria-pressed", eco.id === state.cliAgent ? "true" : "false");
      btn.addEventListener("click", () => {
        state.cliAgent = eco.id;
        for (const s of agentWrap.querySelectorAll(".pill-btn")) {
          const match = s === btn;
          s.classList.toggle("active", match);
          s.setAttribute("aria-pressed", match ? "true" : "false");
        }
        updateCliBuilderOutput();
      });
      agentWrap.appendChild(btn);
    }
  }

  for (const btn of document.querySelectorAll("#cli-bundle-chips .pill-btn")) {
    btn.addEventListener("click", () => {
      state.cliBundle = btn.dataset.bundle || "unified";
      for (const s of document.querySelectorAll("#cli-bundle-chips .pill-btn")) {
        const match = s === btn;
        s.classList.toggle("active", match);
        s.setAttribute("aria-pressed", match ? "true" : "false");
      }
      updateCliBuilderOutput();
    });
  }

  for (const btn of document.querySelectorAll("#cli-runner-chips .pill-btn")) {
    btn.addEventListener("click", () => {
      state.cliRunner = btn.dataset.runner || "npx";
      for (const s of document.querySelectorAll("#cli-runner-chips .pill-btn")) {
        const match = s === btn;
        s.classList.toggle("active", match);
        s.setAttribute("aria-pressed", match ? "true" : "false");
      }
      updateCliBuilderOutput();
    });
  }

  const globalToggle = document.getElementById("cli-global-toggle");
  if (globalToggle) {
    globalToggle.addEventListener("change", () => {
      state.cliGlobal = globalToggle.checked;
      updateCliBuilderOutput();
    });
  }

  const copyMain = document.getElementById("cli-copy-main");
  if (copyMain) {
    copyMain.addEventListener("click", () => {
      const text = document.getElementById("cli-generated-cmd")?.textContent || "";
      if (text) void copyWithFeedback(text, copyMain);
    });
  }

  const copyPlugin = document.getElementById("cli-copy-plugin");
  if (copyPlugin) {
    copyPlugin.addEventListener("click", () => {
      const text = document.getElementById("cli-plugin-cmd")?.textContent || "";
      if (text) void copyWithFeedback(text, copyPlugin);
    });
  }

  for (const btn of document.querySelectorAll("#mdgrc-profile-chips .pill-btn")) {
    btn.addEventListener("click", () => {
      state.mdgrcProfile = btn.dataset.profile || "composable";
      for (const s of document.querySelectorAll("#mdgrc-profile-chips .pill-btn")) {
        const match = s === btn;
        s.classList.toggle("active", match);
        s.setAttribute("aria-pressed", match ? "true" : "false");
      }
      updateMdgrcOutput();
    });
  }

  const previewToggle = document.getElementById("mdgrc-preview-toggle");
  if (previewToggle) {
    previewToggle.addEventListener("change", () => {
      state.mdgrcPreview = previewToggle.checked;
      updateMdgrcOutput();
    });
  }

  const telemetryToggle = document.getElementById("mdgrc-telemetry-toggle");
  if (telemetryToggle) {
    telemetryToggle.addEventListener("change", () => {
      state.mdgrcNoTelemetry = telemetryToggle.checked;
      updateMdgrcOutput();
    });
  }

  const mdgrcCopy = document.getElementById("mdgrc-copy-btn");
  if (mdgrcCopy) {
    mdgrcCopy.addEventListener("click", () => {
      const text = document.getElementById("mdgrc-preview-json")?.textContent || "";
      if (text) void copyWithFeedback(text, mdgrcCopy, "Copied .mdgrc JSON");
    });
  }

  updateCliBuilderOutput();
  updateMdgrcOutput();
}

/* ============================================================================
   VAUL-STYLE SLIDE-OVER INSPECTOR DRAWER
   ============================================================================ */
function openDrawerShell(returnFocusEl) {
  const root = document.getElementById("drawer-root");
  const panel = document.getElementById("drawer-panel");
  const bodyEl = document.getElementById("drawer-body");
  if (!root || !panel) return;

  hideActiveTooltip();
  closeTypePopover();

  if (!state.drawerOpen) {
    state.drawerReturnFocus = returnFocusEl || document.activeElement;
  } else if (returnFocusEl) {
    state.drawerReturnFocus = returnFocusEl;
  }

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
  const root = document.getElementById("drawer-root");
  const panel = document.getElementById("drawer-panel");
  if (!root || !panel || !state.drawerOpen) return;

  state.drawerOpen = false;
  panel.style.transform = "";
  root.dataset.state = "closed";
  root.setAttribute("aria-hidden", "true");
  document.body.classList.remove("scroll-locked");
  if (state.drawerReturnFocus && typeof state.drawerReturnFocus.focus === "function") {
    state.drawerReturnFocus.focus();
  }
  state.drawerReturnFocus = null;
}

function openGuideDrawer(guideId, triggerEl) {
  if (!state.data) return;
  const guide = state.data.guides.find((g) => g.id === guideId);
  if (!guide) return;

  const badgesEl = document.getElementById("drawer-badges");
  const titleEl = document.getElementById("drawer-title");
  const subEl = document.getElementById("drawer-subtitle");
  const bodyEl = document.getElementById("drawer-body");
  const footerEl = document.getElementById("drawer-footer");
  if (!badgesEl || !titleEl || !subEl || !bodyEl || !footerEl) return;

  clearNode(badgesEl);
  badgesEl.append(
    el("span", "badge badge-domain", formatDomainLabel(guide.category)),
    el("span", "badge", guide.guideType),
    el("span", "badge badge-mono", `~${guide.tokenCount.toLocaleString()} tokens`),
  );

  titleEl.textContent = guide.title || guide.id;
  subEl.textContent = guide.sourcePath;

  clearNode(bodyEl);

  const overviewSec = el("div", "drawer-section");
  overviewSec.append(el("h3", "", "Overview"), el("p", "", guide.overview || guide.description));
  bodyEl.appendChild(overviewSec);

  if ((guide.whenToUse || []).length > 0) {
    const whenSec = el("div", "drawer-section");
    whenSec.appendChild(el("h3", "", "When to Use"));
    const ul = el("ul", "drawer-list");
    for (const item of guide.whenToUse) {
      ul.appendChild(el("li", "", item));
    }
    whenSec.appendChild(ul);
    bodyEl.appendChild(whenSec);
  }

  if ((guide.sections || []).length > 0) {
    const tocSec = el("div", "drawer-section");
    tocSec.appendChild(el("h3", "", "Sections"));
    const tocRow = el("div", "drawer-toc");
    for (const sec of guide.sections) {
      tocRow.appendChild(el("span", "badge", sec));
    }
    tocSec.appendChild(tocRow);
    bodyEl.appendChild(tocSec);
  }

  if (guide.codeSample && guide.codeSample.code) {
    const codeSec = el("div", "drawer-section");
    codeSec.appendChild(el("h3", "", "Reference Pattern"));
    const wrap = el("div", "drawer-code-wrap");
    const bar = el("div", "pane-bar");
    bar.append(
      el("span", "pane-file", guide.codeSample.language || "code"),
      createCopyButton("Copy snippet", "Copied", guide.codeSample.code, "btn btn-ghost btn-sm"),
    );
    const pre = el("pre", "cmd-pre");
    const codeNode = el("code");
    renderHighlightedCode(codeNode, guide.codeSample.code, guide.codeSample.language || "ts");
    pre.appendChild(codeNode);
    wrap.append(bar, pre);
    codeSec.appendChild(wrap);
    bodyEl.appendChild(codeSec);
  }

  if ((guide.platforms || []).length > 0 || (guide.standards || []).length > 0) {
    const metaSec = el("div", "drawer-section");
    metaSec.appendChild(el("h3", "", "Platforms & Standards"));
    const row = el("div", "badge-row");
    for (const p of guide.platforms || []) row.appendChild(el("span", "badge", p));
    for (const s of guide.standards || []) row.appendChild(el("span", "badge badge-mono", s));
    metaSec.appendChild(row);
    bodyEl.appendChild(metaSec);
  }

  if ((guide.relatedRules || []).length > 0) {
    const ruleSec = el("div", "drawer-section");
    ruleSec.appendChild(el("h3", "", "Mapped Legacy Checks"));
    const row = el("div", "badge-row");
    for (const ruleId of guide.relatedRules) {
      const chip = el("button", "stage-rule-chip", ruleId);
      chip.type = "button";
      chip.addEventListener("click", () => {
        closeDrawer();
        jumpToRule(ruleId);
      });
      row.appendChild(chip);
    }
    ruleSec.appendChild(row);
    bodyEl.appendChild(ruleSec);
  }

  clearNode(footerEl);
  const copyRetrieve = createCopyButton(
    "Copy retrieve command",
    "Copied",
    guide.retrieveCommand,
    "btn btn-primary btn-sm",
  );
  const repoUrl = state.data.package.repositoryUrl || "https://github.com/smithdak/modern-dx-guidance";
  const link = el("a", "btn btn-secondary btn-sm", "View on GitHub →");
  link.href = `${repoUrl}/blob/main/${guide.sourcePath}`;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  footerEl.append(copyRetrieve, link);

  openDrawerShell(triggerEl);
}

function openTaskDrawer(taskId, triggerEl) {
  if (!state.data) return;
  const task = state.data.evals.tasks.find((t) => t.id === taskId);
  if (!task) return;

  const badgesEl = document.getElementById("drawer-badges");
  const titleEl = document.getElementById("drawer-title");
  const subEl = document.getElementById("drawer-subtitle");
  const bodyEl = document.getElementById("drawer-body");
  const footerEl = document.getElementById("drawer-footer");
  if (!badgesEl || !titleEl || !subEl || !bodyEl || !footerEl) return;

  clearNode(badgesEl);
  badgesEl.append(
    el("span", "badge badge-domain", formatDomainLabel(task.category)),
    el("span", "badge badge-error", `Baseline: FAIL (${task.baselineFindings})`),
    el("span", "badge badge-pass", `Golden: PASS (${task.goldenFindings})`),
  );

  titleEl.textContent = task.title;
  subEl.textContent = `evals/fixtures/${task.id}`;

  clearNode(bodyEl);

  if (task.prompt) {
    const promptSec = el("div", "drawer-section");
    promptSec.append(el("h3", "", "Evaluation Prompt"), el("p", "", task.prompt));
    bodyEl.appendChild(promptSec);
  }

  if (task.baselineSnippet) {
    const baseSec = el("div", "drawer-section");
    baseSec.appendChild(el("h3", "", "Legacy Baseline (FAIL)"));
    const wrap = el("div", "drawer-code-wrap");
    const bar = el("div", "pane-bar");
    const fileFindings = getSnippetFileFindings(task.baselineSnippet);
    const statusText =
      fileFindings !== task.baselineFindings && (task.baselineSnippet.totalFiles || 1) > 1
        ? `Baseline · ${fileFindings} in file (${task.baselineFindings} in fixture)`
        : `Baseline · ${pluralize(task.baselineFindings, "finding", "findings")}`;
    const baseStatus = el("span", "drawer-pane-status drawer-pane-fail");
    const baseDot = el("span", "status-dot dot-fail");
    baseDot.setAttribute("aria-hidden", "true");
    baseStatus.append(baseDot, document.createTextNode(statusText));
    bar.append(baseStatus, el("code", "pane-file", task.baselineSnippet.file));
    const pre = el("pre", "cmd-pre");
    const codeNode = el("code");
    renderHighlightedCode(
      codeNode,
      task.baselineSnippet.code,
      inferLanguageFromPath(task.baselineSnippet.file),
    );
    pre.appendChild(codeNode);
    wrap.append(bar, pre);
    baseSec.appendChild(wrap);
    if ((task.baselineSnippet.siblingFiles || []).length > 0) {
      const note = el("p", "drawer-fixture-note");
      note.append(
        document.createTextNode(`Multi-file fixture (${task.baselineSnippet.totalFiles} files) · Companion: `),
        el("code", "", task.baselineSnippet.siblingFiles.join(", ")),
      );
      baseSec.appendChild(note);
    }
    bodyEl.appendChild(baseSec);
  }

  if (task.goldenSnippet) {
    const goldSec = el("div", "drawer-section");
    goldSec.appendChild(el("h3", "", "Modern Golden (PASS)"));
    const wrap = el("div", "drawer-code-wrap");
    const bar = el("div", "pane-bar");
    const goldStatus = el("span", "drawer-pane-status drawer-pane-pass");
    const goldDot = el("span", "status-dot dot-pass");
    goldDot.setAttribute("aria-hidden", "true");
    goldStatus.append(goldDot, document.createTextNode("Golden · 0 findings"));
    bar.append(goldStatus, el("code", "pane-file", task.goldenSnippet.file));
    const pre = el("pre", "cmd-pre");
    const codeNode = el("code");
    renderHighlightedCode(
      codeNode,
      task.goldenSnippet.code,
      inferLanguageFromPath(task.goldenSnippet.file),
    );
    pre.appendChild(codeNode);
    wrap.append(bar, pre);
    goldSec.appendChild(wrap);
    if ((task.goldenSnippet.siblingFiles || []).length > 0) {
      const note = el("p", "drawer-fixture-note");
      note.append(
        document.createTextNode(`Multi-file golden (${task.goldenSnippet.totalFiles} files) · Companion: `),
        el("code", "", task.goldenSnippet.siblingFiles.join(", ")),
      );
      goldSec.appendChild(note);
    }
    bodyEl.appendChild(goldSec);
  }

  if ((task.requiredPatterns || []).length > 0) {
    const reqSec = el("div", "drawer-section");
    reqSec.appendChild(el("h3", "", "Verified Modern Patterns"));
    const ul = el("ul", "drawer-list");
    for (const p of task.requiredPatterns) ul.appendChild(el("li", "", p));
    reqSec.appendChild(ul);
    bodyEl.appendChild(reqSec);
  }

  if ((task.forbiddenPatterns || []).length > 0) {
    const forbSec = el("div", "drawer-section");
    forbSec.appendChild(el("h3", "", "Blocked Legacy Patterns"));
    const ul = el("ul", "drawer-list");
    for (const p of task.forbiddenPatterns) ul.appendChild(el("li", "", p));
    forbSec.appendChild(ul);
    bodyEl.appendChild(forbSec);
  }

  clearNode(footerEl);
  const tryBtn = el("button", "btn btn-primary btn-sm", "Open in Live Scanner");
  tryBtn.type = "button";
  tryBtn.addEventListener("click", () => {
    closeDrawer();
    switchTab("scanner", true);
    loadScannerPreset(task.id, false);
  });
  footerEl.appendChild(tryBtn);

  if (task.expectedGuides[0]) {
    const gBtn = el("button", "btn btn-secondary btn-sm", "Inspect guide");
    gBtn.type = "button";
    gBtn.addEventListener("click", () => openGuideDrawer(task.expectedGuides[0], triggerEl));
    footerEl.appendChild(gBtn);
  }

  openDrawerShell(triggerEl);
}

function initDrawerInteractions() {
  const scrim = document.getElementById("drawer-scrim");
  const closeBtn = document.getElementById("drawer-close");
  const panel = document.getElementById("drawer-panel");
  const dragHandle = document.getElementById("drawer-drag-handle");

  if (scrim) scrim.addEventListener("click", closeDrawer);
  if (closeBtn) closeBtn.addEventListener("click", closeDrawer);

  if (!panel) return;

  panel.addEventListener("keydown", (e) => {
    if (!state.drawerOpen) return;
    if (e.key === "Tab") {
      trapFocusInContainer(panel, e);
    }
  });

  let tracking = false;
  let dragging = false;
  let isMobileSheet = false;
  let startPos = 0;
  let currentOffset = 0;
  let samples = [];

  const beginDrag = (e) => {
    if (!state.drawerOpen || tracking) return;
    if (e.target.closest("button, a, input, textarea, pre")) return;
    isMobileSheet = window.innerWidth <= 760;
    const isFromHandle = dragHandle && dragHandle.contains(e.target);
    const isFromHeader = Boolean(e.target.closest(".drawer-header"));
    if (!isFromHandle && !isFromHeader) return;

    tracking = true;
    dragging = false;
    startPos = isMobileSheet ? e.clientY : e.clientX;
    currentOffset = 0;
    samples = [{ p: startPos, t: performance.now() }];
  };

  panel.addEventListener("pointerdown", beginDrag);

  panel.addEventListener("pointermove", (e) => {
    if (!tracking) return;
    const pos = isMobileSheet ? e.clientY : e.clientX;
    const rawDelta = pos - startPos;
    if (!dragging) {
      if (Math.abs(rawDelta) < 6) return;
      dragging = true;
      panel.dataset.dragging = "true";
      safeSetPointerCapture(panel, e.pointerId);
    }

    const now = performance.now();
    samples.push({ p: pos, t: now });
    while (samples.length > 2 && now - samples[0].t > 100) {
      samples.shift();
    }

    const dim = isMobileSheet ? panel.offsetHeight || 480 : panel.offsetWidth || 560;
    currentOffset = rawDelta < 0 ? -rubberband(-rawDelta, dim, 0.32) : rawDelta;
    panel.style.transform = isMobileSheet
      ? `translate3d(0, ${currentOffset}px, 0)`
      : `translate3d(${currentOffset}px, 0, 0)`;
  });

  const endDrag = (e) => {
    if (!tracking) return;
    tracking = false;
    if (!dragging) return;
    dragging = false;
    delete panel.dataset.dragging;
    safeReleasePointerCapture(panel, e.pointerId);

    const dim = isMobileSheet ? panel.offsetHeight || 480 : panel.offsetWidth || 560;
    const velocityPxPerSec = computeRecentVelocity(samples, performance.now()) * 1000;
    const projected = currentOffset + projectMomentum(velocityPxPerSec, 0.994);
    if ((projected > dim * 0.32 && currentOffset > 28) || currentOffset > dim * 0.35) {
      closeDrawer();
    } else {
      panel.style.transform = "";
    }
  };

  panel.addEventListener("pointerup", endDrag);
  panel.addEventListener("pointercancel", endDrag);
  panel.addEventListener("lostpointercapture", endDrag);
}

/* ============================================================================
   RAYCAST-STYLE INSTANT COMMAND PALETTE (Zero open/close animation)
   ============================================================================ */
function scoreCommandMatch(q, primary, secondary, body) {
  if (!q) return 1;
  const p = (primary || "").toLowerCase();
  const s = (secondary || "").toLowerCase();
  const b = (body || "").toLowerCase();
  if (p === q || s === q) return 100;
  if (p.startsWith(q) || s.startsWith(q)) return 80;
  if (p.includes(q)) return 60;
  if (s.includes(q)) return 45;
  if (b.includes(q)) return 20;
  return 0;
}

function buildCommandItems(query) {
  if (!state.data) return { total: 0, items: [] };
  const q = query.trim().toLowerCase();
  const scored = [];

  const quickActions = [
    {
      kind: "Action",
      title: "Open Live Legacy Checker",
      sub: "Scan code against all 30 deterministic checks",
      opensModal: false,
      action: () => switchTab("scanner", true),
    },
    {
      kind: "Action",
      title: "Copy install command",
      sub: DEFAULT_INSTALL_CMD,
      opensModal: false,
      action: () => void copyWithFeedback(DEFAULT_INSTALL_CMD, null),
    },
    {
      kind: "Action",
      title: "Toggle Light / Dark theme",
      sub: "Switch between Light and Dark appearance",
      opensModal: false,
      action: () => {
        const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
        applyTheme(next, true);
      },
    },
  ];

  for (const act of quickActions) {
    const score = scoreCommandMatch(q, act.title, act.sub, "");
    if (score > 0) scored.push({ score: q ? score : 5, item: act });
  }

  for (const g of state.data.guides) {
    const score = scoreCommandMatch(
      q,
      g.title || g.id,
      g.id,
      `${g.category} ${g.description} ${(g.platforms || []).join(" ")}`,
    );
    if (score > 0) {
      scored.push({
        score,
        item: {
          kind: "Guide",
          title: g.title || g.id,
          sub: `${formatDomainLabel(g.category)} · ${g.id}`,
          opensModal: true,
          action: (returnFocus) => openGuideDrawer(g.id, returnFocus),
        },
      });
    }
  }

  for (const r of state.data.rules) {
    const score = scoreCommandMatch(q, r.ruleId, r.guideId, `${r.severity} ${r.message}`);
    if (score > 0) {
      scored.push({
        score,
        item: {
          kind: `Check · ${r.severity}`,
          title: r.ruleId,
          sub: r.message,
          action: () => jumpToRule(r.ruleId),
        },
      });
    }
  }

  for (const t of state.data.evals.tasks) {
    const score = scoreCommandMatch(q, t.title, t.id, `${t.category} ${t.expectedGuides.join(" ")}`);
    if (score > 0) {
      scored.push({
        score,
        item: {
          kind: "Benchmark",
          title: t.title,
          sub: `${formatDomainLabel(t.category)} · 0% → 100%`,
          opensModal: true,
          action: (returnFocus) => openTaskDrawer(t.id, returnFocus),
        },
      });
    }
  }

  if (q) {
    scored.sort((a, b) => b.score - a.score);
  }
  return {
    total: scored.length,
    items: scored.slice(0, 24).map((entry) => entry.item),
  };
}

let cmdPointerMoved = false;

function renderCommandResults() {
  const input = document.getElementById("cmd-input");
  const listEl = document.getElementById("cmd-results");
  const countEl = document.getElementById("cmd-count");
  if (!input || !listEl || !countEl) return;

  const built = buildCommandItems(input.value);
  state.cmdItems = built.items;
  state.cmdTotalMatches = built.total;
  state.cmdSelectedIndex = Math.min(state.cmdSelectedIndex, Math.max(0, state.cmdItems.length - 1));

  const hasQuery = input.value.trim().length > 0;
  if (built.total > built.items.length) {
    countEl.textContent = hasQuery
      ? `Showing ${built.items.length} of ${pluralize(built.total, "match", "matches")}`
      : `Showing ${built.items.length} of ${pluralize(built.total, "item", "items")}`;
  } else {
    countEl.textContent = pluralize(built.total, "match", "matches");
  }
  clearNode(listEl);

  if (state.cmdItems.length === 0) {
    input.removeAttribute("aria-activedescendant");
    const empty = el("div", "empty-state");
    empty.appendChild(el("p", "", "No matching guides, checks, benchmarks, or actions."));
    listEl.appendChild(empty);
    listEl.scrollTop = 0;
    requestAnimationFrame(() => syncScrollFade(listEl));
    return;
  }

  state.cmdItems.forEach((item, idx) => {
    const btn = el("button", "cmd-item");
    btn.type = "button";
    btn.id = `cmd-opt-${idx}`;
    btn.setAttribute("role", "option");
    btn.setAttribute("aria-selected", idx === state.cmdSelectedIndex ? "true" : "false");

    const main = el("div", "cmd-item-main");
    main.append(el("span", "cmd-item-title", item.title), el("span", "cmd-item-sub", item.sub));
    const kindBadge = el("span", "badge", item.kind);
    btn.append(main, kindBadge);

    btn.addEventListener("pointermove", () => {
      if (!cmdPointerMoved) return;
      if (state.cmdSelectedIndex !== idx) {
        state.cmdSelectedIndex = idx;
        syncCommandSelection();
      }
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
  const listEl = document.getElementById("cmd-results");
  const input = document.getElementById("cmd-input");
  if (!listEl) return;
  const items = [...listEl.querySelectorAll(".cmd-item")];
  items.forEach((node, idx) => {
    const selected = idx === state.cmdSelectedIndex;
    node.setAttribute("aria-selected", selected ? "true" : "false");
    if (selected) {
      if (input && node.id) {
        input.setAttribute("aria-activedescendant", node.id);
      }
      node.scrollIntoView({ block: "nearest" });
    }
  });
}

function openCommandPalette() {
  const root = document.getElementById("cmd-root");
  const input = document.getElementById("cmd-input");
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
  const root = document.getElementById("cmd-root");
  const input = document.getElementById("cmd-input");
  if (!root || !state.cmdOpen) return;

  state.cmdOpen = false;
  root.classList.add("hidden");
  if (input) {
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }
  if (!state.drawerOpen) {
    document.body.classList.remove("scroll-locked");
  }
  const target = state.cmdReturnFocus;
  state.cmdReturnFocus = null;
  if (restoreFocus && target && typeof target.focus === "function") {
    target.focus();
  }
}

function initCommandPalette() {
  const root = document.getElementById("cmd-root");
  const dialog = root?.querySelector(".cmd-dialog");
  const trigger = document.getElementById("open-command-palette");
  const scrim = document.getElementById("cmd-scrim");
  const input = document.getElementById("cmd-input");

  if (trigger) trigger.addEventListener("click", openCommandPalette);
  if (scrim) scrim.addEventListener("click", () => closeCommandPalette(true));

  if (dialog) {
    dialog.addEventListener("pointermove", () => {
      cmdPointerMoved = true;
    });
    dialog.addEventListener("keydown", (e) => {
      if (!state.cmdOpen) return;
      if (e.key === "Tab") {
        trapFocusInContainer(dialog, e);
      }
    });
  }

  if (input) {
    input.addEventListener("input", () => {
      state.cmdSelectedIndex = 0;
      renderCommandResults();
    });

    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (state.cmdItems.length > 0) {
          state.cmdSelectedIndex = (state.cmdSelectedIndex + 1) % state.cmdItems.length;
          syncCommandSelection();
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (state.cmdItems.length > 0) {
          state.cmdSelectedIndex =
            (state.cmdSelectedIndex - 1 + state.cmdItems.length) % state.cmdItems.length;
          syncCommandSelection();
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        const current = state.cmdItems[state.cmdSelectedIndex];
        if (current) {
          const returnFocus = state.cmdReturnFocus;
          closeCommandPalette(!current.opensModal);
          itemActionInvoke(current, returnFocus);
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeCommandPalette(true);
      }
    });
  }

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (state.cmdOpen) closeCommandPalette(true);
      else openCommandPalette();
      return;
    }

    if (e.key === "Escape") {
      hideActiveTooltip();
      if (state.cmdOpen) {
        e.preventDefault();
        closeCommandPalette(true);
      } else if (state.drawerOpen) {
        e.preventDefault();
        closeDrawer();
      }
    }
  });
}

function itemActionInvoke(item, returnFocus) {
  item.action(returnFocus);
}

/* ============================================================================
   HYDRATION & BOOTSTRAP
   ============================================================================ */
function hydrateGlobalMetadata(data) {
  const ecoCount = (data.ecosystems || []).filter((e) => e.id !== "all").length || 10;

  const metaLine = document.getElementById("hero-meta-line");
  if (metaLine) {
    metaLine.textContent = `${data.stats.dxGuideCount} guides · ${data.stats.webGuideCount} web guides · ${data.stats.legacyRuleCount} checks · ${ecoCount} agents`;
  }

  const webFoot = document.getElementById("web-corpus-footnote");
  if (webFoot) {
    webFoot.textContent = `Includes ${data.stats.webGuideCount} vendored web platform guides from Google’s modern-web-guidance (v${data.upstreamWeb.version}) for complete offline frontend + DX coverage.`;
  }

  const footerMeta = document.getElementById("footer-meta");
  if (footerMeta) {
    footerMeta.textContent = `v${data.package.version} · web@${data.upstreamWeb.version}`;
  }

  const repoLink = document.getElementById("repo-link");
  if (repoLink && data.package.repositoryUrl) {
    repoLink.href = data.package.repositoryUrl;
  }
}

async function init() {
  initTheme();
  initToasterListeners();
  initTooltips();
  initHeroInstall();
  initTypePopover();
  initDrawerInteractions();
  initCommandPalette();

  const header = document.getElementById("site-header");
  const syncHeaderScroll = () => {
    if (header) {
      header.dataset.scrolled = window.scrollY > 8 ? "true" : "false";
    }
  };
  syncHeaderScroll();
  window.addEventListener("scroll", syncHeaderScroll, { passive: true });

  const mainTabs = document.getElementById("main-tabs");
  if (mainTabs) {
    for (const btn of mainTabs.querySelectorAll(".clip-tab-btn")) {
      btn.addEventListener("click", () => {
        switchTab(btn.dataset.tab || "guides", false);
      });
    }
    wireTablistKeyboard(mainTabs, ".clip-tab-btn", (btn) => {
      switchTab(btn.dataset.tab || "guides", false);
    });
    registerClipTabs(mainTabs);
    attachScrollFade(mainTabs, "x");
  }

  attachScrollFade(document.getElementById("domain-rail"), "x");
  attachScrollFade(document.getElementById("scanner-presets"), "x");
  attachScrollFade(document.getElementById("live-findings-list"), "y");
  attachScrollFade(document.getElementById("drawer-body"), "y");
  attachScrollFade(document.getElementById("cmd-results"), "y");
  window.addEventListener("resize", () => requestAnimationFrame(syncAllScrollFades), { passive: true });

  for (const codeNode of document.querySelectorAll("code[data-lang]")) {
    renderHighlightedCode(codeNode, codeNode.textContent || "", codeNode.dataset.lang || "sh");
  }

  for (const btn of document.querySelectorAll("[data-copy-inline]")) {
    btn.addEventListener("click", () => {
      const text = btn.getAttribute("data-copy-inline");
      if (text) void copyWithFeedback(text, btn);
    });
  }

  const guideSearch = document.getElementById("guide-search");
  if (guideSearch) {
    guideSearch.addEventListener("input", (e) => {
      state.guideQuery = e.target.value;
      renderGuides();
    });
  }
  const guideSearchClear = document.getElementById("guide-search-clear");
  if (guideSearchClear && guideSearch) {
    guideSearchClear.addEventListener("click", () => {
      state.guideQuery = "";
      guideSearch.value = "";
      renderGuides();
      guideSearch.focus();
    });
  }
  const guideReset = document.getElementById("guide-reset-filters");
  if (guideReset) guideReset.addEventListener("click", resetGuideFilters);

  const ruleSearch = document.getElementById("rule-search");
  if (ruleSearch) {
    ruleSearch.addEventListener("input", (e) => {
      state.ruleQuery = e.target.value;
      renderRules();
    });
  }
  for (const pill of document.querySelectorAll("#rule-severity-pills .pill-btn")) {
    pill.addEventListener("click", () => {
      state.ruleSeverity = pill.dataset.severity || "all";
      for (const s of document.querySelectorAll("#rule-severity-pills .pill-btn")) {
        const active = s === pill;
        s.classList.toggle("active", active);
        s.setAttribute("aria-pressed", active ? "true" : "false");
      }
      renderRules();
    });
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      for (const container of clipTabContainers) {
        syncClipTabs(container);
      }
      syncAllScrollFades();
    });
  }

  try {
    const res = await fetch(DATA_URL);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    state.data = await res.json();
    hydrateGlobalMetadata(state.data);
    renderDomainRail();
    renderGuides();
    initScannerPlayground();
    renderRules();
    renderEvals();
    initCliBuilder();
    switchTab("guides", false);

    requestAnimationFrame(() => {
      for (const container of clipTabContainers) {
        syncClipTabs(container);
      }
      syncAllScrollFades();
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const countEl = document.getElementById("guide-count-label");
    if (countEl) {
      countEl.textContent = `Unable to load ./data.json (${msg}). Serve docs/ over HTTP or GitHub Pages.`;
    }
    showToast(`Failed to load corpus metadata (${msg})`, "error");
  }
}

void init();
