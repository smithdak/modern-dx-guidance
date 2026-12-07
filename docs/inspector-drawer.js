/* Native <dialog> Inspector Drawer for DX Guides, Google Web Guides & Benchmarks (pure DOM) */
import { createStatusDot, el, formatDomainLabel, inferLanguageFromPath, pluralize, renderHighlightedCode } from "./syntax.js";

function installLightDismissFallback(dialogEl) {
  if (!dialogEl || "closedBy" in HTMLDialogElement.prototype) return;
  const outside = (e) => {
    const r = dialogEl.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  dialogEl.addEventListener("pointerdown", (e) => {
    pressedOutside = e.target === dialogEl && outside(e);
  });
  dialogEl.addEventListener("pointerup", (e) => {
    if (pressedOutside && e.target === dialogEl && outside(e)) dialogEl.close("backdrop");
    pressedOutside = false;
  });
}

function createCopyButton(idleText, doneText, textToCopy, onCopy, extraClass = "btn btn-ghost btn-sm") {
  const btn = el("button", `${extraClass} btn-copy`, [
    el("span", "copy-state copy-state-idle", idleText),
    el("span", "copy-state copy-state-done", doneText, { "aria-hidden": "true" }),
  ], { type: "button" });
  btn.addEventListener("click", () => void onCopy(textToCopy, btn));
  return btn;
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

function computeVelocity(samples, now) {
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

export function initInspectorDrawer({
  ensureFullData,
  ensureWebGuides,
  getBoot,
  onCopy,
  onJumpToRule,
  onOpenScannerTask,
  onActiveChange,
}) {
  const dialog = document.getElementById("inspector-dialog");
  const panel = document.getElementById("drawer-panel");
  const dragHandle = document.getElementById("drawer-drag-handle");
  const els = {
    badges: document.getElementById("drawer-badges"),
    title: document.getElementById("drawer-title"),
    sub: document.getElementById("drawer-subtitle"),
    body: document.getElementById("drawer-body"),
    footer: document.getElementById("drawer-footer"),
    closeBtn: document.getElementById("drawer-close"),
  };

  let returnFocusEl = null;
  let skipReturnFocus = false;

  if (dialog && panel) {
    installLightDismissFallback(dialog);
    els.closeBtn?.addEventListener("click", () => close(false));
    dialog.addEventListener("close", () => {
      panel.style.transform = "";
      dialog.returnValue = "";
      onActiveChange?.(null);
      const target = returnFocusEl;
      const skip = skipReturnFocus;
      returnFocusEl = null;
      skipReturnFocus = false;
      if (!skip && typeof target?.focus === "function" && target.isConnected && !target.closest(".hidden")) {
        target.focus({ preventScroll: true });
      }
    });

    let tracking = false, dragging = false, axis = "x", startPos = 0, offset = 0, samples = [];
    const posOf = (e) => (axis === "y" ? e.clientY : e.clientX);
    const dimOf = (ax) => (ax === "y" ? panel.offsetHeight || 480 : panel.offsetWidth || 580);
    const setCap = (id, on) => {
      try {
        if (on) panel.setPointerCapture?.(id);
        else if (panel.hasPointerCapture?.(id)) panel.releasePointerCapture(id);
      } catch {}
    };

    panel.addEventListener("pointerdown", (e) => {
      if (!dialog.open || e.target.closest("button, a, input, textarea, pre")) return;
      if (!dragHandle?.contains(e.target) && !e.target.closest(".drawer-header")) return;
      axis = window.innerWidth <= 760 ? "y" : "x";
      tracking = true; dragging = false; startPos = posOf(e); offset = 0;
      samples = [{ p: startPos, t: performance.now() }];
    });
    panel.addEventListener("pointermove", (e) => {
      if (!tracking) return;
      const raw = posOf(e) - startPos;
      if (!dragging && Math.abs(raw) < 6) return;
      if (!dragging) { dragging = true; setCap(e.pointerId, true); panel.dataset.dragging = "true"; }
      const now = performance.now();
      samples.push({ p: posOf(e), t: now });
      if (samples.length > 5) samples.shift();
      offset = Math.min(dimOf(axis), raw < 0 ? -Math.min(24, Math.abs(raw) * 0.2) : raw);
      panel.style.transform = axis === "y" ? `translate3d(0, ${offset}px, 0)` : `translate3d(${offset}px, 0, 0)`;
    });
    const endDrag = (e) => {
      if (!tracking) return;
      tracking = false;
      if (!dragging) return;
      dragging = false;
      setCap(e.pointerId, false);
      delete panel.dataset.dragging;
      const v = computeVelocity(samples, performance.now());
      if ((offset > 28 && v > 0.35) || offset > dimOf(axis) * 0.32) close(false);
      else panel.style.transform = "";
    };
    for (const evt of ["pointerup", "pointercancel", "lostpointercapture"]) panel.addEventListener(evt, endDrag);
  }

  function showShell(triggerEl, ref) {
    if (!dialog || !panel) return;
    skipReturnFocus = false;
    if (!dialog.open || triggerEl) returnFocusEl = triggerEl || document.activeElement;
    if (els.body) els.body.scrollTop = 0;
    panel.style.transform = "";
    onActiveChange?.(ref);
    if (!dialog.open) dialog.showModal();
    requestAnimationFrame(() => els.closeBtn?.focus({ preventScroll: true }));
  }

  function close(skipFocus = false) {
    skipReturnFocus = skipFocus;
    if (dialog?.open) dialog.close(skipFocus ? "jump" : "close");
  }

  async function openGuide(guideId, triggerEl) {
    const full = await ensureFullData();
    const guide = full.guides.find((g) => g.id === guideId);
    if (!guide || !els.body || !els.footer) return;

    const bootEntry = getBoot()?.guides?.find((b) => b.id === guideId);
    const badges = [];
    if (bootEntry?.code) badges.push(el("span", "coord-chip", bootEntry.code));
    if (guide.featured) badges.push(el("span", "badge badge-pass", "Featured Playbook"));
    badges.push(
      el("span", "badge badge-domain", formatDomainLabel(guide.category)),
      el("span", "badge", guide.guideType),
      el("span", "badge badge-mono", `~${guide.tokenCount.toLocaleString()} tokens`),
    );
    els.badges.replaceChildren(...badges);
    els.title.textContent = guide.title || guide.id;
    els.sub.textContent = guide.sourcePath;

    const sections = [createDrawerSection("Overview", el("p", "", guide.overview || guide.description))];
    if ((guide.whenToUse || []).length > 0) {
      sections.push(createDrawerSection("When to Use", el("ul", "drawer-list", guide.whenToUse.map((i) => el("li", "", i)))));
    }
    if ((guide.sections || []).length > 0) {
      sections.push(createDrawerSection("Sections", el("div", "drawer-toc", guide.sections.map((s) => el("span", "badge", s)))));
    }
    if (guide.codeSample?.code) {
      sections.push(createDrawerSection("Reference Pattern", createCodePanel(
        el("span", "pane-file", guide.codeSample.language || "code"),
        createCopyButton("Copy snippet", "Copied", guide.codeSample.code, onCopy),
        guide.codeSample.code,
        guide.codeSample.language || "ts",
      )));
    }
    if ((guide.platforms || []).length > 0 || (guide.standards || []).length > 0) {
      sections.push(createDrawerSection("Platforms & Standards", el("div", "badge-row", [
        ...(guide.platforms || []).map((p) => el("span", "badge", p)),
        ...(guide.standards || []).map((s) => el("span", "badge badge-mono", s)),
      ])));
    }
    if ((guide.relatedRules || []).length > 0) {
      sections.push(createDrawerSection("Mapped Legacy Checks", el("div", "badge-row", guide.relatedRules.map((ruleId) => {
        const chip = el("button", "stage-rule-chip", ruleId, { type: "button" });
        chip.addEventListener("click", () => {
          close(true);
          onJumpToRule?.(ruleId);
        });
        return chip;
      }))));
    }
    els.body.replaceChildren(...sections);

    const repoUrl = full.package.repositoryUrl || "https://github.com/smithdak/modern-dx-guidance";
    els.footer.replaceChildren(
      createCopyButton("Copy retrieve command", "Copied", guide.retrieveCommand, onCopy, "btn btn-primary btn-sm"),
      el("a", "btn btn-secondary btn-sm", "View on GitHub \u2192", {
        href: `${repoUrl}/blob/main/${guide.sourcePath}`,
        target: "_blank",
        rel: "noopener noreferrer",
      }),
    );
    showShell(triggerEl, { kind: "guide", id: guideId });
  }

  async function openWebGuide(webId, triggerEl) {
    const webData = await ensureWebGuides();
    const guide = webData.guides.find((g) => g.id === webId);
    if (!guide || !els.body || !els.footer) return;

    const badges = [
      el("span", "coord-chip coord-chip-web", guide.code),
      el("span", "badge badge-web", "Google Web Guidance"),
      el("span", "badge", guide.category),
      el("span", "badge badge-mono", `~${guide.tokenCount.toLocaleString()} tokens`),
    ];
    if (guide.preview) badges.push(el("span", "badge badge-warning", "Preview"));
    els.badges.replaceChildren(...badges);
    els.title.textContent = guide.title;
    els.sub.textContent = guide.sourcePath;

    const sections = [createDrawerSection("Guidance Summary", el("p", "", guide.description))];
    if (guide.preview) {
      sections.push(createDrawerSection("Preview Status", el("p", "", "Indexed directly from the vendored upstream Markdown file as an emerging browser capability; verify target browser support before shipping.")));
    }
    if ((guide.featuresUsed || []).length > 0) {
      sections.push(createDrawerSection("Web Platform Features", el("div", "badge-row", guide.featuresUsed.map((f) => el("span", "badge badge-mono", f)))));
    }
    sections.push(createDrawerSection("Offline CLI Retrieval", createCodePanel(
      el("span", "pane-file", "terminal"),
      createCopyButton("Copy command", "Copied", guide.retrieveCommand, onCopy),
      guide.retrieveCommand,
      "sh",
    )));
    els.body.replaceChildren(...sections);

    const repoUrl = getBoot()?.package?.repositoryUrl || "https://github.com/smithdak/modern-dx-guidance";
    els.footer.replaceChildren(
      createCopyButton("Copy retrieve command", "Copied", guide.retrieveCommand, onCopy, "btn btn-primary btn-sm"),
      el("a", "btn btn-secondary btn-sm", "View Markdown \u2192", {
        href: `${repoUrl}/blob/main/${guide.sourcePath}`,
        target: "_blank",
        rel: "noopener noreferrer",
      }),
    );
    showShell(triggerEl, { kind: "web", id: webId });
  }

  async function openTask(taskId, triggerEl) {
    const full = await ensureFullData();
    const task = full.evals.tasks.find((t) => t.id === taskId);
    if (!task || !els.body || !els.footer) return;

    els.badges.replaceChildren(
      el("span", "badge badge-domain", formatDomainLabel(task.category)),
      el("span", "badge badge-error", `Baseline: FAIL (${task.baselineFindings})`),
      el("span", "badge badge-pass", `Golden: PASS (${task.goldenFindings})`),
    );
    els.title.textContent = task.title;
    els.sub.textContent = `evals/fixtures/${task.id}`;

    const sections = [];
    if (task.prompt) sections.push(createDrawerSection("Evaluation Prompt", el("p", "", task.prompt)));
    for (const [heading, snip, isBase] of [
      ["Legacy Baseline (FAIL)", task.baselineSnippet, true],
      ["Modern Golden (PASS)", task.goldenSnippet, false],
    ]) {
      if (!snip) continue;
      const fileFindings = typeof snip.fileFindings === "number" ? snip.fileFindings : task.baselineFindings;
      const statusText = !isBase
        ? "Golden · 0 findings"
        : fileFindings !== task.baselineFindings && (snip.totalFiles || 1) > 1
          ? `Baseline · ${fileFindings} in file (${task.baselineFindings} in fixture)`
          : `Baseline · ${pluralize(task.baselineFindings, "finding", "findings")}`;
      const status = el("span", `drawer-pane-status ${isBase ? "drawer-pane-fail" : "drawer-pane-pass"}`, [
        createStatusDot(isBase ? "dot-fail" : "dot-pass"),
        document.createTextNode(statusText),
      ]);
      const kids = [createCodePanel(status, el("code", "pane-file", snip.file), snip.code, inferLanguageFromPath(snip.file))];
      if ((snip.siblingFiles || []).length > 0) {
        kids.push(el("p", "drawer-fixture-note", [
          document.createTextNode(`Multi-file ${isBase ? "fixture" : "golden"} (${snip.totalFiles} files) · Companion: `),
          el("code", "", snip.siblingFiles.join(", ")),
        ]));
      }
      sections.push(createDrawerSection(heading, ...kids));
    }
    for (const [heading, items] of [["Verified Modern Patterns", task.requiredPatterns], ["Blocked Legacy Patterns", task.forbiddenPatterns]]) {
      if ((items || []).length > 0) {
        sections.push(createDrawerSection(heading, el("ul", "drawer-list", items.map((p) => el("li", "", p)))));
      }
    }
    els.body.replaceChildren(...sections);

    const tryBtn = el("button", "btn btn-primary btn-sm", "Open in Live Scanner", { type: "button" });
    tryBtn.addEventListener("click", () => {
      close(true);
      onOpenScannerTask?.(task.id);
    });
    const footerNodes = [tryBtn];
    if (task.expectedGuides[0]) {
      const gBtn = el("button", "btn btn-secondary btn-sm", "Inspect guide", { type: "button" });
      gBtn.addEventListener("click", () => void openGuide(task.expectedGuides[0], triggerEl));
      footerNodes.push(gBtn);
    }
    els.footer.replaceChildren(...footerNodes);
    showShell(triggerEl, { kind: "task", id: taskId });
  }

  return { openGuide, openWebGuide, openTask, close };
}
