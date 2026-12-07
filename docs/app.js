/* Modern DX Guidance Workstation Shell (zero external dependencies, pure DOM, lazy studios) */
import {
  createStatusDot,
  createSvgIcon,
  el,
  formatDomainLabel,
  installDialogLightDismissFallback,
  pluralize,
  renderHighlightedCode,
} from "./syntax.js";

const BOOT_URL = "./boot.json";
const DATA_URL = "./data.json";
const WEB_GUIDES_URL = "./web-guides.json";
const THEME_STORAGE_KEY = "modern-dx-guidance-color-scheme";
const LEGACY_THEME_KEY = "modern-dx-guidance-theme";
const DEFAULT_INSTALL_CMD = "npx -y modern-dx-guidance@latest install";
const VALID_TABS = new Set(["guides", "scanner", "wcag", "readiness", "benchmarks", "cli"]);

const state = {
  boot: null,
  fullData: null,
  webData: null,
  activeTab: "guides",
  corpus: "dx",
  guideQuery: "",
  guideCategory: "all",
  guideType: "all",
  guideExpanded: false,
  cliAgent: "agents",
  cliBundle: "unified",
  cliRunner: "npx",
  cliGlobal: false,
  mdgrcProfile: "composable",
  mdgrcPreview: false,
  mdgrcNoTelemetry: false,
  cmdSelectedIndex: 0,
  cmdItems: [],
  cmdTotalMatches: 0,
  cmdReturnFocus: null,
  skipCmdReturnFocus: false,
  drawerActiveRef: null,
};

let bootPromise = null, fullDataPromise = null, webDataPromise = null;
let drawerPromise = null, scannerModPromise = null, wcagModPromise = null, readinessModPromise = null;
let scannerHandle = null, wcagHandle = null, readinessHandle = null;
let hideActiveTooltip = () => {};

const byId = (id) => document.getElementById(id);
const qsa = (sel, root = document) => [...root.querySelectorAll(sel)];
const isDialogOpen = () => Boolean(document.querySelector("dialog[open]"));

function announce(text) {
  const sr = byId("sr-status");
  if (sr && text) sr.textContent = text;
}

function safePointerCapture(node, pointerId, acquire) {
  try {
    if (acquire) node.setPointerCapture?.(pointerId);
    else if (node.hasPointerCapture?.(pointerId)) node.releasePointerCapture(pointerId);
  } catch {}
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

/* Lazy Data & Inspector Loaders */
async function ensureBootData() {
  if (state.boot) return state.boot;
  if (!bootPromise) bootPromise = fetch(BOOT_URL).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))));
  state.boot = await bootPromise;
  return state.boot;
}

async function ensureFullData() {
  if (state.fullData) return state.fullData;
  if (!fullDataPromise) fullDataPromise = fetch(DATA_URL).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))));
  state.fullData = await fullDataPromise;
  return state.fullData;
}

async function ensureWebGuides() {
  if (state.webData) return state.webData;
  if (!webDataPromise) webDataPromise = fetch(WEB_GUIDES_URL).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))));
  state.webData = await webDataPromise;
  return state.webData;
}

function ensureDrawer() {
  if (!drawerPromise) {
    drawerPromise = import("./inspector-drawer.js").then((mod) =>
      mod.initInspectorDrawer({
        ensureFullData,
        ensureWebGuides,
        getBoot: () => state.boot,
        onCopy: copyWithFeedback,
        onJumpToRule: (ruleId) => {
          void switchTab("scanner", false, true).then(async () => {
            const sc = await ensureScannerMounted();
            sc.jumpToRule(ruleId);
            syncUrlState();
          });
        },
        onOpenScannerTask: (taskId) => {
          void switchTab("scanner", false, true).then(async () => {
            const sc = await ensureScannerMounted();
            sc.loadPreset(taskId, false);
            byId("scanner-code-input")?.focus();
            syncUrlState();
          });
        },
        onActiveChange: (ref) => {
          state.drawerActiveRef = ref;
          syncUrlState();
        },
      }),
    );
  }
  return drawerPromise;
}

const openGuideDrawer = async (id, trigger) => (await ensureDrawer()).openGuide(id, trigger);
const openWebGuideDrawer = async (id, trigger) => (await ensureDrawer()).openWebGuide(id, trigger);
const openTaskDrawer = async (id, trigger) => (await ensureDrawer()).openTask(id, trigger);

/* 2-State System/Override Theme Synced to <meta name="color-scheme"> + <meta name="theme-color"> */
const osDarkQuery = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: dark)") : null;
const getOsTheme = () => (osDarkQuery?.matches ? "dark" : "light");

function readStoredScheme() {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY) || localStorage.getItem(LEGACY_THEME_KEY);
    return v === "dark" || v === "light" ? v : null;
  } catch {
    return null;
  }
}

function applySchemeState(scheme) {
  const resolved = scheme === "dark" || scheme === "light" ? scheme : getOsTheme();
  const csMeta = document.querySelector('meta[name="color-scheme"]');
  if (csMeta) csMeta.content = scheme === "dark" || scheme === "light" ? scheme : "light dark";
  const tcMeta = document.querySelector('meta[name="theme-color"]');
  if (tcMeta) tcMeta.content = resolved === "dark" ? "#121518" : "#f4f6f8";
  document.documentElement.dataset.theme = resolved;

  const toggle = byId("theme-toggle");
  if (toggle) {
    toggle.setAttribute("aria-pressed", resolved === "dark" ? "true" : "false");
    toggle.setAttribute("aria-label", resolved === "dark" ? "Switch to light theme" : "Switch to dark theme");
  }
}

function initTheme() {
  applySchemeState(readStoredScheme());
  byId("theme-toggle")?.addEventListener("click", () => {
    const current = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    const target = current === "dark" ? "light" : "dark";
    try {
      localStorage.removeItem(LEGACY_THEME_KEY);
      if (target === getOsTheme()) {
        localStorage.removeItem(THEME_STORAGE_KEY);
        applySchemeState(null);
      } else {
        localStorage.setItem(THEME_STORAGE_KEY, target);
        applySchemeState(target);
      }
    } catch {
      applySchemeState(target);
    }
  });
  osDarkQuery?.addEventListener?.("change", () => { if (!readStoredScheme()) applySchemeState(null); });
  window.addEventListener("storage", (e) => {
    if (e.key === THEME_STORAGE_KEY || e.key === LEGACY_THEME_KEY) applySchemeState(readStoredScheme());
  });
  const kbd = byId("cmd-shortcut-kbd");
  if (kbd) kbd.textContent = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "") ? "⌘K" : "Ctrl K";
}

/* Native Top-Layer Toast Region (popover="manual", suppressed inside open modals) */
const toasts = [];
let toastSeq = 0;
let toasterExpanded = false;

function layoutToasts() {
  const toaster = byId("toaster");
  if (!toaster) return;
  toaster.dataset.expanded = toasterExpanded ? "true" : "false";
  const active = toasts.filter((t) => !t.removed);
  if (active.length === 0) {
    if (toaster.matches?.(":popover-open")) { try { toaster.hidePopover(); } catch {} }
    return;
  }
  if (!toaster.matches?.(":popover-open")) { try { toaster.showPopover?.(); } catch {} }

  let cumulativeY = 0;
  active.forEach((item, i) => {
    if (i >= 3) { item.node.style.opacity = "0"; item.node.style.pointerEvents = "none"; return; }
    item.node.style.zIndex = String(50 - i);
    item.node.style.pointerEvents = "auto";
    if (toasterExpanded) {
      item.node.style.transform = `translate3d(0, ${-cumulativeY}px, 0) scale(1)`;
      item.node.style.opacity = "1";
      cumulativeY += (item.node.offsetHeight || 46) + 10;
    } else {
      item.node.style.transform = `translate3d(0, ${i * -10}px, 0) scale(${Math.max(0.9, 1 - i * 0.04)})`;
      item.node.style.opacity = String(Math.max(0.6, 1 - i * 0.2));
    }
  });
}

function dismissToast(entry) {
  if (entry.removed) return;
  entry.removed = true;
  if (entry.timer) clearTimeout(entry.timer);
  entry.node.dataset.removed = "true";
  entry.node.style.opacity = "0";
  layoutToasts();
  setTimeout(() => {
    entry.node.remove();
    const idx = toasts.indexOf(entry);
    if (idx !== -1) toasts.splice(idx, 1);
    layoutToasts();
  }, 220);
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
  announce(message);
  if (isDialogOpen()) return;
  const toaster = byId("toaster");
  if (!toaster) return;

  const closeBtn = el("button", "toast-close", [createSvgIcon(["M6 6l12 12", "M18 6L6 18"], 13)], {
    type: "button",
    "aria-label": "Dismiss notification",
  });
  const li = el(
    "li",
    "toast-item",
    [el("div", "toast-body", [el("span", "toast-dot", "", { "aria-hidden": "true" }), el("span", "toast-text", message)]), closeBtn],
    { role: "status" },
  );
  li.dataset.tone = tone;

  const entry = { id: ++toastSeq, node: li, removed: false, paused: false, remaining: 2600, startedAt: performance.now(), timer: null };
  closeBtn.addEventListener("click", () => dismissToast(entry));

  let tracking = false, dragging = false, startX = 0, dx = 0, samples = [];
  li.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    tracking = true; dragging = false; startX = e.clientX; dx = 0; samples = [{ p: startX, t: performance.now() }];
  });
  li.addEventListener("pointermove", (e) => {
    if (!tracking) return;
    const raw = e.clientX - startX;
    if (!dragging && Math.abs(raw) < 6) return;
    if (!dragging) { dragging = true; safePointerCapture(li, e.pointerId, true); li.dataset.swiping = "true"; pauseAllToastTimers(); }
    const now = performance.now();
    samples.push({ p: e.clientX, t: now });
    if (samples.length > 5) samples.shift();
    dx = Math.max(-40, raw);
    li.style.transform = `translate3d(${dx}px, 0, 0)`;
    li.style.opacity = String(Math.max(0.25, 1 - Math.abs(dx) / 220));
  });
  const finishSwipe = (e) => {
    if (!tracking) return;
    tracking = false;
    if (!dragging) return;
    dragging = false;
    safePointerCapture(li, e.pointerId, false);
    delete li.dataset.swiping;
    if (dx > 84 || (dx > 24 && computeRecentVelocity(samples, performance.now()) > 0.11)) {
      li.style.transform = "translate3d(115%, 0, 0)";
      li.style.opacity = "0";
      dismissToast(entry);
    } else {
      layoutToasts();
      resumeAllToastTimers();
    }
  };
  for (const evt of ["pointerup", "pointercancel", "lostpointercapture"]) li.addEventListener(evt, finishSwipe);

  toasts.unshift(entry);
  toaster.appendChild(li);
  while (toasts.filter((t) => !t.removed).length > 3) {
    const oldest = toasts.findLast((t) => !t.removed);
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

/* Clipboard Copy */
const copyResetTimers = new WeakMap();

async function copyWithFeedback(text, buttonEl, toastLabel) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = el("textarea", "", "", { readonly: "readonly" });
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    if (buttonEl) {
      buttonEl.dataset.copied = "true";
      const prev = copyResetTimers.get(buttonEl);
      if (prev) clearTimeout(prev);
      copyResetTimers.set(buttonEl, setTimeout(() => delete buttonEl.dataset.copied, 1500));
    }
    const shortPreview = text.replace(/\s+/g, " ").trim();
    const msg = toastLabel || `Copied: ${shortPreview.length > 50 ? `${shortPreview.slice(0, 47)}...` : shortPreview}`;
    if (isDialogOpen()) {
      const dLive = byId("inspector-live");
      if (dLive) dLive.textContent = msg;
      announce(msg);
    } else {
      showToast(msg, "success");
    }
  } catch {
    showToast("Clipboard unavailable in this browser context.", "error");
  }
}

/* Top-Layer Tooltip Portal with aria-describedby Binding & Zero-Delay Sequential Hovers */
function initTooltips() {
  const portal = byId("tooltip-portal");
  if (!portal) return;
  let activeTarget = null, openTimer = null, lastClosedAt = 0;

  function placeTooltip(target) {
    const text = target.getAttribute("data-tooltip");
    if (!text) return;
    portal.textContent = text;
    if (!portal.matches?.(":popover-open")) { try { portal.showPopover?.(); } catch {} }
    Object.assign(portal.style, { left: "0px", top: "0px" });
    const rect = target.getBoundingClientRect();
    const tipRect = portal.getBoundingClientRect();
    const fitsAbove = rect.top - tipRect.height - 8 >= 10;
    const top = fitsAbove ? rect.top - tipRect.height - 8 : rect.bottom + 8;
    const left = Math.max(10, Math.min(window.innerWidth - tipRect.width - 10, rect.left + rect.width / 2 - tipRect.width / 2));
    Object.assign(portal.style, { left: `${Math.round(left)}px`, top: `${Math.round(top)}px`, transformOrigin: `center ${fitsAbove ? "bottom" : "top"}` });
  }

  function showFor(target) {
    if (openTimer) clearTimeout(openTimer);
    if (activeTarget && activeTarget !== target) activeTarget.removeAttribute("aria-describedby");
    activeTarget = target;
    const isInstant = performance.now() - lastClosedAt < 500 || portal.dataset.state === "open";
    portal.dataset.instant = isInstant ? "true" : "false";
    const openNow = () => {
      if (activeTarget !== target) return;
      placeTooltip(target);
      target.setAttribute("aria-describedby", portal.id);
      portal.dataset.state = "open";
    };
    if (isInstant) openNow();
    else openTimer = setTimeout(openNow, 300);
  }

  const hideTooltip = () => {
    if (openTimer) clearTimeout(openTimer);
    openTimer = null;
    if (portal.dataset.state === "open") lastClosedAt = performance.now();
    if (activeTarget) { activeTarget.removeAttribute("aria-describedby"); activeTarget = null; }
    portal.dataset.state = "closed";
    if (portal.matches?.(":popover-open")) { try { portal.hidePopover?.(); } catch {} }
  };
  hideActiveTooltip = hideTooltip;

  document.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "touch") {
      const t = e.target.closest?.("[data-tooltip]");
      if (t && t !== activeTarget) showFor(t);
    }
  });
  document.addEventListener("pointerout", (e) => {
    if (activeTarget && (!e.relatedTarget || !activeTarget.contains(e.relatedTarget)) && !e.relatedTarget?.closest?.("[data-tooltip]")) hideTooltip();
  });
  document.addEventListener("focusin", (e) => { const t = e.target.closest?.("[data-tooltip]"); if (t && t.matches?.(":focus-visible")) showFor(t); });
  document.addEventListener("pointerdown", hideTooltip);
  document.addEventListener("click", hideTooltip);
  document.addEventListener("focusout", hideTooltip);
  window.addEventListener("scroll", hideTooltip, { passive: true });
}

/* Bidirectional URL Hash/Query Router */
function buildRouteHash() {
  const p = new URLSearchParams();
  if (state.activeTab === "guides") {
    if (state.corpus !== "dx") p.set("corpus", state.corpus);
    if (state.guideCategory !== "all") p.set("cat", state.guideCategory);
    if (state.guideType !== "all") p.set("type", state.guideType);
    if (state.guideQuery.trim()) p.set("q", state.guideQuery.trim());
  } else if (state.activeTab === "scanner" && scannerHandle) {
    const ss = scannerHandle.getState();
    if (ss.suite !== "all") p.set("suite", ss.suite);
    if (ss.presetId && ss.presetId !== "security-xss-csp") p.set("preset", ss.presetId);
    if (ss.modern) p.set("mode", "modern");
  } else if (state.activeTab === "wcag" && wcagHandle) {
    const ws = wcagHandle.getState();
    if (ws.fixtureId && ws.fixtureId !== "broken-form-contrast") p.set("fixture", ws.fixtureId);
    if (ws.level !== "AA") p.set("level", ws.level);
    if (ws.mode !== "rendered") p.set("mode", ws.mode);
  }
  if (state.drawerActiveRef) p.set(state.drawerActiveRef.kind, state.drawerActiveRef.id);
  const qs = p.toString();
  return `#${state.activeTab}${qs ? `?${qs}` : ""}`;
}

function syncUrlState() {
  const nextHash = buildRouteHash();
  if (window.location.hash !== nextHash) {
    try { history.replaceState(null, "", `${window.location.pathname}${window.location.search}${nextHash}`); } catch {}
  }
}

function parseRouteHash(rawHash) {
  const clean = (rawHash || "").replace(/^#/, "");
  const [rawTab, rawQuery = ""] = clean.split("?");
  const lower = rawTab.toLowerCase();
  const params = new URLSearchParams(rawQuery);
  const aliases = { "": "guides", top: "guides", workbench: "guides", "ip-readiness": "readiness", "security-scanner": "scanner", install: "cli" };
  let tab = aliases[lower] ?? lower;
  if (!VALID_TABS.has(tab)) tab = "guides";
  if (lower === "security-scanner" && !params.has("suite")) params.set("suite", "security");
  return { tab, params };
}

/* Lazy Studio Mounts & Tab Switching */
async function ensureScannerMounted() {
  if (scannerHandle) return scannerHandle;
  if (!scannerModPromise) {
    scannerModPromise = Promise.all([import("./scanner-studio.js"), ensureFullData()]).then(([mod, full]) => {
      scannerHandle = mod.initScannerStudio({
        container: byId("panel-scanner"),
        data: full,
        onOpenGuide: (id, trigger) => void openGuideDrawer(id, trigger),
        onCopy: copyWithFeedback,
        onNotify: (msg, tone) => showToast(msg, tone),
        onStateChange: syncUrlState,
      });
      return scannerHandle;
    });
  }
  return scannerModPromise;
}

async function ensureWcagMounted() {
  if (wcagHandle) return wcagHandle;
  if (!wcagModPromise) {
    wcagModPromise = import("./wcag-studio.js").then((mod) => {
      wcagHandle = mod.initWcagStudio({
        container: byId("panel-wcag"),
        onCopy: copyWithFeedback,
        onOpenGuide: (id, trigger) => void openGuideDrawer(id, trigger),
        onNotify: (msg, tone) => showToast(msg, tone),
        onStateChange: syncUrlState,
      });
      return wcagHandle;
    });
  }
  return wcagModPromise;
}

async function ensureReadinessMounted() {
  if (readinessHandle) return readinessHandle;
  if (!readinessModPromise) {
    readinessModPromise = import("./ip-readiness.js").then((mod) => {
      readinessHandle = mod.initReadinessStudio({
        container: byId("panel-readiness"),
        onCopy: copyWithFeedback,
        onOpenGuide: (id, trigger) => void openGuideDrawer(id, trigger),
        onOpenScanner: (taskId) => {
          void switchTab("scanner", true, true).then(async () => {
            const sc = await ensureScannerMounted();
            sc.loadPreset(taskId, false);
            byId("scanner-code-input")?.focus();
          });
        },
        onNotify: (msg) => showToast(msg, "success"),
      });
      return readinessHandle;
    });
  }
  return readinessModPromise;
}

async function switchTab(tabName, focusDest = false, suppressUrlSync = false) {
  const nextTab = VALID_TABS.has(tabName) ? tabName : "guides";
  state.activeTab = nextTab;

  const shell = byId("workbench");
  if (shell) shell.dataset.activeTab = nextTab;

  const tabRoot = byId("main-tabs");
  if (tabRoot) {
    for (const btn of qsa(".workspace-tab-btn", tabRoot)) {
      const selected = btn.dataset.tab === nextTab;
      btn.classList.toggle("active", selected);
      btn.setAttribute("aria-selected", selected ? "true" : "false");
      btn.tabIndex = selected ? 0 : -1;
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
    byId(id)?.classList.toggle("hidden", name !== nextTab);
  }

  if (nextTab === "scanner") {
    const sc = await ensureScannerMounted();
    if (focusDest) sc.focusWorkspace();
  } else if (nextTab === "wcag") {
    const wc = await ensureWcagMounted();
    wc.onShow();
    if (focusDest) wc.focusWorkspace();
  } else if (nextTab === "readiness") {
    const rd = await ensureReadinessMounted();
    if (focusDest) rd.focusWorkspace();
  } else if (nextTab === "benchmarks") {
    await ensureFullData().then(renderEvals);
    if (focusDest) byId("bench-heading")?.focus();
  } else if (nextTab === "cli") {
    await ensureFullData().then(initCliBuilder);
    if (focusDest) byId("cli-heading")?.focus();
  } else if (focusDest) {
    byId("guide-search")?.focus();
  }

  if (!suppressUrlSync) syncUrlState();
}

/* Guides Atlas (59 DX + 214 Vendored Google Web Guides) */
function renderTypePopoverOptions() {
  const menu = byId("guide-type-menu");
  const trigger = byId("guide-type-trigger");
  const label = byId("guide-type-label");
  if (!menu || !trigger || !label || !state.boot) return;

  const isWebOnly = state.corpus === "web";
  trigger.disabled = isWebOnly;
  if (isWebOnly) { state.guideType = "all"; label.textContent = "Type: Web Guide"; }

  const opts = [{ id: "all", label: "All guide types", count: state.boot.guides.length }].concat(state.boot.guideTypes || []);
  const frag = document.createDocumentFragment();
  for (const opt of opts) {
    const btn = el("button", "popover-option", [el("span", "", opt.label), el("span", "option-count", String(opt.count))], {
      type: "button",
      role: "option",
      "aria-selected": opt.id === state.guideType ? "true" : "false",
    });
    btn.dataset.type = opt.id;
    btn.addEventListener("click", () => {
      state.guideType = opt.id;
      state.guideExpanded = false;
      label.textContent = opt.id === "all" ? "Type: All" : `Type: ${opt.label.split(" ")[0]}`;
      for (const node of qsa(".popover-option", menu)) node.setAttribute("aria-selected", node.dataset.type === opt.id ? "true" : "false");
      try { menu.hidePopover?.(); } catch {}
      trigger.focus();
      void renderGuides();
      syncUrlState();
    });
    frag.appendChild(btn);
  }
  menu.replaceChildren(frag);
  if (!isWebOnly) {
    const cur = opts.find((o) => o.id === state.guideType);
    label.textContent = cur && cur.id !== "all" ? `Type: ${cur.label.split(" ")[0]}` : "Type: All";
  }
}

function renderCorpusAndDomainRail() {
  const corpusWrap = byId("corpus-switcher");
  const rail = byId("domain-rail");
  if (!corpusWrap || !rail || !state.boot) return;

  const dxCount = state.boot.stats.dxGuideCount || state.boot.guides.length;
  const webCount = state.boot.stats.webGuideCount || 214;
  corpusWrap.replaceChildren(
    ...[
      { id: "dx", label: "DX Corpus", count: dxCount },
      { id: "web", label: "Google Web", count: webCount },
      { id: "all", label: "All Guides", count: dxCount + webCount },
    ].map((c) => {
      const active = state.corpus === c.id;
      const btn = el("button", `corpus-btn${active ? " active" : ""}`, [el("span", "", c.label), el("span", "corpus-count", String(c.count))], {
        type: "button",
        "aria-pressed": active ? "true" : "false",
      });
      btn.dataset.corpus = c.id;
      btn.addEventListener("click", async () => {
        state.corpus = c.id;
        state.guideCategory = "all";
        state.guideExpanded = false;
        if (c.id !== "dx" && !state.webData) await ensureWebGuides().catch(() => null);
        renderTypePopoverOptions();
        renderCorpusAndDomainRail();
        await renderGuides();
        syncUrlState();
      });
      return btn;
    }),
  );

  let domains = [{ slug: "all", label: "All domains", count: state.corpus === "web" ? webCount : state.corpus === "all" ? dxCount + webCount : dxCount }];
  if (state.corpus === "web" && state.webData) {
    domains = [{ slug: "all", label: "All web categories", count: state.webData.totalCount }].concat(
      state.webData.categories.map((cat) => ({ slug: cat.slug, label: cat.title, count: cat.count })),
    );
  } else if (state.corpus !== "web") {
    const webByCat = state.corpus === "all" && state.webData
      ? state.webData.guides.reduce((m, w) => m.set(w.category, (m.get(w.category) || 0) + 1), new Map())
      : null;
    domains = domains.concat(
      state.boot.categories.map((cat) => ({
        slug: cat.slug,
        label: formatDomainLabel(cat.slug),
        count: cat.guideCount + (webByCat?.get(cat.slug) || 0),
      })),
    );
  }

  rail.replaceChildren(
    ...domains.map((item) => {
      const active = state.guideCategory === item.slug;
      const btn = el("button", `domain-tab${active ? " active" : ""}`, [el("span", "", item.label), el("span", "domain-count", String(item.count))], {
        type: "button",
        "aria-pressed": active ? "true" : "false",
      });
      btn.dataset.category = item.slug;
      btn.addEventListener("click", () => {
        state.guideCategory = item.slug;
        state.guideExpanded = false;
        for (const t of qsa(".domain-tab", rail)) {
          const isSel = t.dataset.category === item.slug;
          t.classList.toggle("active", isSel);
          t.setAttribute("aria-pressed", isSel ? "true" : "false");
        }
        void renderGuides();
        syncUrlState();
      });
      return btn;
    }),
  );
}

async function renderGuides() {
  const listEl = byId("guides-list");
  const countEl = byId("guide-count-label");
  if (!listEl || !countEl || !state.boot) return;

  const query = state.guideQuery.trim().toLowerCase();
  if ((state.corpus !== "dx" || query.length > 0) && !state.webData) await ensureWebGuides().catch(() => null);

  const hasFilters = query.length > 0 || state.guideCategory !== "all" || state.guideType !== "all" || state.corpus !== "dx";
  byId("guide-reset-filters")?.classList.toggle("hidden", !hasFilters);
  byId("guide-search-clear")?.classList.toggle("hidden", query.length === 0);

  const dxEntries = state.boot.guides.map((g) => ({
    kind: "dx", id: g.id, code: g.code, title: g.title || g.id, description: g.description,
    category: g.category, domainLabel: formatDomainLabel(g.category), guideType: g.guideType, featured: g.featured, preview: false,
    haystack: [g.code, g.id, g.title, g.description, g.category, formatDomainLabel(g.category), g.guideType, ...(g.platforms || []), ...(g.standards || []), ...(g.relatedRules || [])].join(" ").toLowerCase(),
  }));

  const webEntries = (state.webData?.guides || []).map((w) => ({
    kind: "web", id: w.id, code: w.code, title: w.title, description: w.description,
    category: w.category, domainLabel: w.category, guideType: "web", featured: false, preview: w.preview,
    haystack: [w.code, w.id, w.title, w.description, w.category, ...(w.featuresUsed || [])].join(" ").toLowerCase(),
  }));

  const pool = state.corpus === "web"
    ? webEntries
    : state.corpus === "all" || (query.length > 0 && state.guideCategory === "all" && state.guideType === "all")
      ? dxEntries.concat(webEntries)
      : dxEntries;

  const filtered = pool.filter((g) => {
    if (state.guideCategory !== "all" && g.category !== state.guideCategory) return false;
    if (state.guideType !== "all" && g.guideType !== state.guideType) return false;
    return !query || g.haystack.includes(query);
  });
  filtered.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));

  countEl.textContent =
    filtered.length === pool.length
      ? `${pool.length} ${state.corpus === "web" ? "Google web guides" : state.corpus === "all" ? "total offline guides" : "DX guides"}`
      : `Showing ${pluralize(filtered.length, "guide", "guides")} of ${pool.length}`;

  const moreBar = byId("guides-more-bar");
  const moreMeta = byId("guides-more-meta");
  const showAllBtn = byId("guides-show-all-btn");

  if (filtered.length === 0) {
    moreBar?.classList.add("hidden");
    listEl.replaceChildren(createEmptyState("No matching guides", "Try clearing the search query or switching back to all domains.", "Reset filters", resetGuideFilters));
    return;
  }

  const initialPageSize = window.matchMedia("(max-width: 760px)").matches ? 8 : 12;
  const shouldTruncate = query.length === 0 && !state.guideExpanded && filtered.length > initialPageSize;
  const visible = shouldTruncate ? filtered.slice(0, initialPageSize) : filtered;
  if (moreBar) {
    moreBar.classList.toggle("hidden", !shouldTruncate);
    if (shouldTruncate) {
      if (moreMeta) moreMeta.textContent = `Showing ${visible.length} of ${filtered.length} guides`;
      if (showAllBtn) showAllBtn.textContent = `Show all ${filtered.length} guides (${filtered.length - visible.length} more)`;
    }
  }

  const frag = document.createDocumentFragment();
  for (const guide of visible) {
    const triggerBtn = el("button", "guide-item-trigger", guide.title, { type: "button" });
    triggerBtn.addEventListener("click", () => void (guide.kind === "web" ? openWebGuideDrawer : openGuideDrawer)(guide.id, triggerBtn));

    const aside = [];
    if (guide.featured) aside.push(el("span", "badge badge-pass", "Featured"));
    if (guide.preview) aside.push(el("span", "badge badge-warning", "Preview"));
    if (guide.kind === "web") aside.push(el("span", "badge badge-web", "Web"));
    aside.push(el("span", "guide-row-domain", guide.domainLabel), el("span", "guide-row-arrow", "\u2192", { "aria-hidden": "true" }));

    frag.appendChild(
      el("article", "guide-item", [
        el("span", `coord-chip${guide.kind === "web" ? " coord-chip-web" : ""}`, guide.code),
        el("div", "guide-row-main", [el("h3", "guide-row-title", [triggerBtn]), el("p", "guide-row-desc", guide.description)]),
        el("div", "guide-row-aside", aside),
      ]),
    );
  }
  listEl.replaceChildren(frag);
}

function resetGuideFilters() {
  state.guideQuery = "";
  state.guideCategory = "all";
  state.guideType = "all";
  state.corpus = "dx";
  state.guideExpanded = false;
  const searchEl = byId("guide-search");
  if (searchEl) searchEl.value = "";
  renderTypePopoverOptions();
  renderCorpusAndDomainRail();
  void renderGuides().then(() => {
    searchEl?.focus();
    syncUrlState();
  });
}

/* Benchmarks & CLI Panels */
function renderEvals(fullData) {
  const listEl = byId("eval-list");
  if (!listEl || !fullData) return;
  const { evals } = fullData;
  const headingEl = byId("bench-heading");
  const copyEl = byId("bench-summary-copy");
  if (headingEl) headingEl.textContent = `${evals.taskCount} calibrated benchmarks`;
  if (copyEl) {
    copyEl.textContent = `${Math.round(evals.calibration.baselinePassRate * 100)}% legacy baseline pass \u2192 ${Math.round(evals.calibration.goldenPassRate * 100)}% modern golden pass. Compare before and after fixtures.`;
  }

  const frag = document.createDocumentFragment();
  evals.tasks.forEach((task, idx) => {
    const primaryGuide = task.expectedGuides[0] || "";
    const sub = primaryGuide ? `${formatDomainLabel(task.category)} · ${primaryGuide}` : formatDomainLabel(task.category);
    const triggerBtn = el("button", "guide-item-trigger", task.title, { type: "button" });
    triggerBtn.addEventListener("click", () => void openTaskDrawer(task.id, triggerBtn));
    frag.appendChild(
      el("article", "guide-item bench-item", [
        el("span", "coord-chip", `EV-${String(idx + 1).padStart(2, "0")}`),
        el("div", "guide-row-main", [el("h3", "guide-row-title", [triggerBtn]), el("p", "guide-row-desc", sub)]),
        el("div", "bench-row-aside", [
          el("span", "bench-delta", [
            createStatusDot(task.baselinePassed ? "dot-pass" : "dot-fail"),
            document.createTextNode(`${task.baselineFindings} \u2192 `),
            createStatusDot(task.goldenPassed ? "dot-pass" : "dot-fail"),
            document.createTextNode(String(task.goldenFindings)),
          ]),
          el("span", "guide-row-arrow", "Compare \u2192", { "aria-hidden": "true" }),
        ]),
      ]),
    );
  });
  listEl.replaceChildren(frag);
}

let cliBound = false;

function updateCliBuilderOutput() {
  if (!state.fullData) return;
  const ecosystems = state.fullData.ecosystems || [];
  const eco = ecosystems.find((e) => e.id === state.cliAgent) || ecosystems[0];
  const base = state.cliRunner === "pnpx" ? "pnpx modern-dx-guidance@latest" : state.cliRunner === "local" ? "node skills/modern-dx-guidance/modern-dx.mjs" : "npx -y modern-dx-guidance@latest";
  const args = ["install"];
  if (state.cliBundle === "all") args.push("--all");
  if (state.cliBundle === "dx-only") args.push("--dx-only");
  if (eco && eco.agentFlag !== "agents") args.push("--agent", eco.agentFlag);
  if (state.cliGlobal) args.push("--global");

  renderHighlightedCode(byId("cli-generated-cmd"), `${base} ${args.join(" ")}`, "sh");
  const targetEl = byId("cli-target-dir");
  if (targetEl && eco) targetEl.textContent = `Target: ${eco.id === "all" ? eco.skillsDir : `${state.cliGlobal ? "~/" : "./"}${eco.skillsDir}`}`;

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

function initCliBuilder(fullData) {
  if (cliBound || !fullData) return;
  cliBound = true;
  const dxCount = fullData.stats?.dxGuideCount || 59;
  const webCount = fullData.stats?.webGuideCount || 214;
  const uPill = document.querySelector('#cli-bundle-chips [data-bundle="unified"]');
  if (uPill) uPill.textContent = `Unified (${dxCount + webCount})`;
  const dxPill = document.querySelector('#cli-bundle-chips [data-bundle="dx-only"]');
  if (dxPill) dxPill.textContent = `DX only (${dxCount})`;

  const agentWrap = byId("cli-agent-chips");
  if (agentWrap) {
    agentWrap.replaceChildren(
      ...(fullData.ecosystems || []).map((eco) => {
        const active = eco.id === state.cliAgent;
        const btn = el("button", `pill-btn${active ? " active" : ""}`, eco.name, { type: "button", "aria-pressed": active ? "true" : "false" });
        btn.dataset.agentId = eco.id;
        btn.addEventListener("click", () => {
          state.cliAgent = eco.id;
          for (const sib of qsa(".pill-btn", agentWrap)) {
            const sel = sib.dataset.agentId === eco.id;
            sib.classList.toggle("active", sel);
            sib.setAttribute("aria-pressed", sel ? "true" : "false");
          }
          updateCliBuilderOutput();
        });
        return btn;
      }),
    );
  }
  for (const [sel, attr, key, fallback, onUpdate] of [
    ["#cli-bundle-chips", "bundle", "cliBundle", "unified", updateCliBuilderOutput],
    ["#cli-runner-chips", "runner", "cliRunner", "npx", updateCliBuilderOutput],
    ["#mdgrc-profile-chips", "profile", "mdgrcProfile", "composable", updateMdgrcOutput],
  ]) {
    const buttons = qsa(`${sel} .pill-btn`);
    for (const btn of buttons) {
      btn.addEventListener("click", () => {
        state[key] = btn.dataset[attr] || fallback;
        for (const sib of buttons) {
          sib.classList.toggle("active", sib === btn);
          sib.setAttribute("aria-pressed", sib === btn ? "true" : "false");
        }
        onUpdate();
      });
    }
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

/* Native <dialog> Instant Command Palette */
function scoreCommandMatch(q, primary, secondary, body) {
  if (!q) return 1;
  const p = (primary || "").toLowerCase(), s = (secondary || "").toLowerCase();
  if (p === q || s === q) return 100;
  if (p.startsWith(q) || s.startsWith(q)) return 80;
  if (p.includes(q)) return 60;
  if (s.includes(q)) return 45;
  return (body || "").toLowerCase().includes(q) ? 20 : 0;
}

function buildCommandItems(query) {
  const full = state.fullData, boot = state.boot;
  if (!full && !boot) return { total: 0, items: [] };
  const q = query.trim().toLowerCase(), scored = [];
  const push = (score, item) => { if (score > 0) scored.push({ score, item }); };
  const stats = full?.stats || boot?.stats || {};

  for (const act of [
    { kind: "Studio", title: `Open Snyk-Style Security Scanner (${stats.securityRuleCount || 16} checks)`, sub: "SAST, secrets, CSP/CORS/cookies & supply-chain", opensModal: false, action: () => void switchTab("scanner", true, true).then(async () => { const sc = await ensureScannerMounted(); sc.setSuite("security"); sc.loadPreset("security-xss-csp", false); }) },
    { kind: "Studio", title: `Open WCAG 2.2 Accessibility Studio (${stats.wcagRuleCount || 22} checks)`, sub: "Rendered CSSOM contrast, POUR breakdown & live probe", opensModal: false, action: () => void switchTab("wcag", true) },
    { kind: "Action", title: "Audit Live Docs Page (WCAG 2.2 AA)", sub: "Run rendered DOM+CSSOM WCAG 2.2 audit on docs/index.html", opensModal: false, action: () => void switchTab("wcag", true, true).then(async () => { const wc = await ensureWcagMounted(); await wc.runLiveDocsAudit(); }) },
    { kind: "Studio", title: "Open GA4 \u2192 Ads IP Readiness Studio (2027)", sub: "Jan 11 sGTM & Feb 1 GA4/Firebase readiness brief & checklist", opensModal: false, action: () => void switchTab("readiness", true) },
    { kind: "Action", title: `Open Live Code Checker (${stats.legacyRuleCount || 50} checks)`, sub: "Line-numbered SAST, security, QA & DXP/Martech analysis", opensModal: false, action: () => void switchTab("scanner", true) },
    { kind: "Action", title: "Copy install command", sub: DEFAULT_INSTALL_CMD, opensModal: false, action: () => void copyWithFeedback(DEFAULT_INSTALL_CMD, null) },
    { kind: "Action", title: "Copy shareable view URL", sub: "Copy deep link for active tab, filters, or studio", opensModal: false, action: () => { syncUrlState(); void copyWithFeedback(window.location.href, null, "Copied shareable view URL"); } },
    { kind: "Action", title: "Toggle Light / Dark theme", sub: "Switch between Mineral Paper (light) and Basalt Graphite (dark)", opensModal: false, action: () => byId("theme-toggle")?.click() },
  ]) {
    const score = scoreCommandMatch(q, act.title, act.sub, "");
    if (score > 0) scored.push({ score: q ? score : 5, item: act });
  }
  for (const g of full?.guides || boot?.guides || []) {
    push(scoreCommandMatch(q, g.title || g.id, g.id, `${g.category} ${g.description} ${(g.platforms || []).join(" ")}`), {
      kind: "DX Guide", title: g.title || g.id, sub: `${formatDomainLabel(g.category)} · ${g.id}`, opensModal: true, action: (rf) => void openGuideDrawer(g.id, rf),
    });
  }
  for (const w of state.webData?.guides || []) {
    push(scoreCommandMatch(q, w.title || w.id, w.id, `${w.category} ${w.description} ${(w.featuresUsed || []).join(" ")}`), {
      kind: w.preview ? "Web · Preview" : "Web Guide", title: w.title || w.id, sub: `${w.category} · ${w.id}`, opensModal: true, action: (rf) => void openWebGuideDrawer(w.id, rf),
    });
  }
  for (const r of full?.rules || []) {
    push(scoreCommandMatch(q, r.ruleId, r.guideId, `${r.severity} ${r.suite} ${r.cwe || ""} ${r.owasp || ""} ${r.message}`), {
      kind: `Rule · ${r.severity}`, title: r.ruleId, sub: r.cwe ? `${r.cwe} · ${r.message}` : r.message, opensModal: false,
      action: () => void switchTab("scanner", false, true).then(async () => { const sc = await ensureScannerMounted(); sc.jumpToRule(r.ruleId); syncUrlState(); }),
    });
  }
  for (const wr of full?.wcagRules || []) {
    push(scoreCommandMatch(q, wr.ruleId, `${wr.criterion} ${wr.criterionName}`, `wcag ${wr.level} ${wr.principle} ${wr.message}`), {
      kind: `WCAG · ${wr.level}`, title: wr.ruleId, sub: `SC ${wr.criterion} (${wr.principle}) · ${wr.message}`, opensModal: false,
      action: () => void switchTab("wcag", false, true).then(async () => { const wc = await ensureWcagMounted(); wc.jumpToRule(wr.ruleId); syncUrlState(); }),
    });
  }
  for (const t of full?.evals?.tasks || []) {
    push(scoreCommandMatch(q, t.title, t.id, `${t.category} ${t.expectedGuides.join(" ")}`), {
      kind: "Benchmark", title: t.title, sub: `${formatDomainLabel(t.category)} · 0% \u2192 100%`, opensModal: true, action: (rf) => void openTaskDrawer(t.id, rf),
    });
  }
  if (q) scored.sort((a, b) => b.score - a.score);
  return { total: scored.length, items: scored.slice(0, 24).map((e) => e.item) };
}

let cmdPointerMoved = false;

function syncCommandSelection() {
  const listEl = byId("cmd-results"), input = byId("cmd-input");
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

function renderCommandResults() {
  const input = byId("cmd-input"), listEl = byId("cmd-results"), countEl = byId("cmd-count");
  if (!input || !listEl || !countEl) return;
  const built = buildCommandItems(input.value);
  state.cmdItems = built.items;
  state.cmdTotalMatches = built.total;
  state.cmdSelectedIndex = Math.min(state.cmdSelectedIndex, Math.max(0, state.cmdItems.length - 1));

  const hasQuery = input.value.trim().length > 0;
  countEl.textContent = built.total > built.items.length
    ? `Showing ${built.items.length} of ${pluralize(built.total, hasQuery ? "match" : "item", hasQuery ? "matches" : "items")}`
    : pluralize(built.total, "match", "matches");

  if (state.cmdItems.length === 0) {
    input.removeAttribute("aria-activedescendant");
    listEl.replaceChildren(createEmptyState(null, "No matching guides, checks, benchmarks, or actions."));
    listEl.scrollTop = 0;
    return;
  }
  const frag = document.createDocumentFragment();
  state.cmdItems.forEach((item, idx) => {
    const kindCls = item.kind === "Web Guide" ? "badge badge-web" : item.kind === "Web · Preview" ? "badge badge-warning" : "badge";
    const opt = el("div", "cmd-item", [el("div", "cmd-item-main", [el("span", "cmd-item-title", item.title), el("span", "cmd-item-sub", item.sub)]), el("span", kindCls, item.kind)], {
      id: `cmd-opt-${idx}`, role: "option", tabindex: "-1", "aria-selected": idx === state.cmdSelectedIndex ? "true" : "false",
    });
    opt.addEventListener("pointermove", () => { if (cmdPointerMoved && state.cmdSelectedIndex !== idx) { state.cmdSelectedIndex = idx; syncCommandSelection(); } });
    opt.addEventListener("click", () => executeCommandItem(item));
    frag.appendChild(opt);
  });
  listEl.replaceChildren(frag);
  syncCommandSelection();
}

function executeCommandItem(item) {
  const rf = state.cmdReturnFocus;
  closeCommandPalette(item.opensModal, !item.opensModal);
  item.action(rf);
}

function openCommandPalette() {
  const dialog = byId("cmd-dialog"), input = byId("cmd-input");
  if (!dialog || !input) return;
  hideActiveTooltip();
  state.cmdSelectedIndex = 0;
  state.cmdReturnFocus = document.activeElement;
  state.skipCmdReturnFocus = false;
  cmdPointerMoved = false;
  if (!dialog.open) dialog.showModal();
  input.setAttribute("aria-expanded", "true");
  input.value = "";
  renderCommandResults();
  input.focus();
  if (!state.fullData || !state.webData) {
    void Promise.all([ensureFullData(), ensureWebGuides()]).then(() => { if (dialog.open) renderCommandResults(); });
  }
}

function closeCommandPalette(restoreFocus = true, skipReturn = false) {
  const dialog = byId("cmd-dialog");
  state.skipCmdReturnFocus = skipReturn || !restoreFocus;
  if (dialog?.open) dialog.close();
}

function initCommandPalette() {
  const dialog = byId("cmd-dialog"), input = byId("cmd-input");
  if (!dialog || !input) return;
  installDialogLightDismissFallback(dialog);
  byId("open-command-palette")?.addEventListener("click", openCommandPalette);
  dialog.addEventListener("pointermove", () => { cmdPointerMoved = true; });
  dialog.addEventListener("close", () => {
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    dialog.returnValue = "";
    const target = state.cmdReturnFocus, skip = state.skipCmdReturnFocus;
    state.cmdReturnFocus = null;
    state.skipCmdReturnFocus = false;
    if (!skip && typeof target?.focus === "function" && target.isConnected && !target.closest(".hidden")) target.focus({ preventScroll: true });
  });
  input.addEventListener("input", () => { state.cmdSelectedIndex = 0; renderCommandResults(); });
  input.addEventListener("keydown", (e) => {
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && state.cmdItems.length > 0) {
      e.preventDefault();
      state.cmdSelectedIndex = (state.cmdSelectedIndex + (e.key === "ArrowDown" ? 1 : -1) + state.cmdItems.length) % state.cmdItems.length;
      syncCommandSelection();
    } else if (e.key === "Enter" && state.cmdItems[state.cmdSelectedIndex]) {
      e.preventDefault();
      executeCommandItem(state.cmdItems[state.cmdSelectedIndex]);
    }
  });
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (dialog.open) closeCommandPalette(true);
      else openCommandPalette();
    }
  });
}

/* Bootstrap & Routing */
function hydrateGlobalMetadata(boot) {
  const stats = boot.stats || {};
  const setText = (id, text) => { const n = byId(id); if (n) n.textContent = text; };
  setText("hero-meta-line", `${stats.dxGuideCount || 59} DX guides · ${stats.webGuideCount || 214} Google web guides · ${stats.legacyRuleCount || 50} checks · ${stats.wcagRuleCount || 22} WCAG · 10 agents`);
  setText("web-corpus-footnote", `Offline corpus includes ${stats.dxGuideCount || 59} Modern DX guides plus all ${stats.webGuideCount || 214} vendored Google modern-web-guidance guides (v${boot.upstreamWeb.version}).`);
  setText("footer-meta", `v${boot.package.version} · web@${boot.upstreamWeb.version}`);
  const repoLink = byId("repo-link");
  if (repoLink && boot.package.repositoryUrl) repoLink.href = boot.package.repositoryUrl;
}

async function applyRouteFromHash(hashString) {
  const { tab, params } = parseRouteHash(hashString);
  if (tab === "guides") {
    const nextCorpus = params.get("corpus");
    state.corpus = nextCorpus === "dx" || nextCorpus === "web" || nextCorpus === "all" ? nextCorpus : "dx";
    state.guideCategory = params.get("cat") || "all";
    state.guideType = params.get("type") || "all";
    state.guideQuery = params.get("q") || "";
    state.guideExpanded = false;
    const searchEl = byId("guide-search");
    if (searchEl) searchEl.value = state.guideQuery;
    if (state.corpus !== "dx" || state.guideQuery) await ensureWebGuides().catch(() => null);
    renderTypePopoverOptions();
    renderCorpusAndDomainRail();
    await renderGuides();
  }
  await switchTab(tab, false, true);
  if (tab === "scanner") {
    const sc = await ensureScannerMounted();
    if (params.has("suite")) sc.setSuite(params.get("suite") || "all", true);
    if (params.has("preset")) sc.loadPreset(params.get("preset"), params.get("mode") === "modern", true);
  } else if (tab === "wcag") {
    const wc = await ensureWcagMounted();
    wc.syncState({ fixtureId: params.get("fixture") || undefined, level: params.get("level") || undefined, mode: params.get("mode") || undefined });
  }
  if (params.get("guide")) await openGuideDrawer(params.get("guide"), byId("open-command-palette"));
  else if (params.get("web")) await openWebGuideDrawer(params.get("web"), byId("open-command-palette"));
  else if (params.get("task")) await openTaskDrawer(params.get("task"), byId("open-command-palette"));
}

async function init() {
  initTheme();
  initToasterListeners();
  initTooltips();
  initCommandPalette();

  byId("hero-copy-btn")?.addEventListener("click", (e) => void copyWithFeedback(DEFAULT_INSTALL_CMD, e.currentTarget, "Copied install command"));
  byId("share-view-btn")?.addEventListener("click", (e) => { syncUrlState(); void copyWithFeedback(window.location.href, e.currentTarget, "Copied shareable view URL"); });
  byId("quick-ip-readiness")?.addEventListener("click", () => void switchTab("readiness", true));

  for (const codeNode of qsa("code[data-lang]")) renderHighlightedCode(codeNode, codeNode.textContent || "", codeNode.dataset.lang || "sh");
  for (const btn of qsa("[data-copy-inline]")) {
    btn.addEventListener("click", () => { const t = btn.getAttribute("data-copy-inline"); if (t) void copyWithFeedback(t, btn); });
  }

  const mainTabs = byId("main-tabs");
  if (mainTabs) {
    const tabBtns = qsa(".workspace-tab-btn", mainTabs);
    for (const btn of tabBtns) btn.addEventListener("click", () => void switchTab(btn.dataset.tab || "guides", false));
    mainTabs.addEventListener("keydown", (e) => {
      const idx = tabBtns.indexOf(document.activeElement);
      if (idx === -1) return;
      const moves = { ArrowRight: (idx + 1) % tabBtns.length, ArrowLeft: (idx - 1 + tabBtns.length) % tabBtns.length, Home: 0, End: tabBtns.length - 1 };
      if (!(e.key in moves)) return;
      e.preventDefault();
      const target = tabBtns[moves[e.key]];
      target.focus();
      void switchTab(target.dataset.tab || "guides", false);
    });
  }

  const guideSearch = byId("guide-search");
  guideSearch?.addEventListener("input", (e) => { state.guideQuery = e.target.value; void renderGuides(); syncUrlState(); });
  byId("guide-search-clear")?.addEventListener("click", () => {
    state.guideQuery = "";
    if (guideSearch) { guideSearch.value = ""; guideSearch.focus(); }
    void renderGuides();
    syncUrlState();
  });
  byId("guide-reset-filters")?.addEventListener("click", resetGuideFilters);
  byId("guides-show-all-btn")?.addEventListener("click", () => {
    const prevCount = qsa("#guides-list .guide-item-trigger").length;
    state.guideExpanded = true;
    void renderGuides().then(() => {
      const triggers = qsa("#guides-list .guide-item-trigger");
      const target = triggers[prevCount] || triggers[0];
      target?.focus();
    });
  });
  window.addEventListener("hashchange", () => void applyRouteFromHash(window.location.hash));

  try {
    const boot = await ensureBootData();
    hydrateGlobalMetadata(boot);
    renderTypePopoverOptions();
    renderCorpusAndDomainRail();
    await applyRouteFromHash(window.location.hash);

    const warmIdle = () => { void ensureFullData().catch(() => null); };
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(warmIdle, { timeout: 1200 });
    else setTimeout(warmIdle, 700);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const countEl = byId("guide-count-label");
    if (countEl) countEl.textContent = `Unable to load ./boot.json (${msg}). Serve docs/ over HTTP or GitHub Pages.`;
    showToast(`Failed to load corpus metadata (${msg})`, "error");
  }
}

void init();
