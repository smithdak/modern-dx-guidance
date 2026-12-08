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

function createShareLinkButton(onCopyShareLink) {
  const btn = el("button", "btn btn-ghost btn-sm btn-copy", [
    el("span", "copy-state copy-state-idle", "Copy link"),
    el("span", "copy-state copy-state-done", "Copied", { "aria-hidden": "true" }),
  ], { type: "button" });
  btn.addEventListener("click", () => onCopyShareLink?.(btn));
  return btn;
}

function createDrawerSection(title, ...children) {
  return el("div", "drawer-section", [el("h3", "", title), ...children]);
}

function createDrawerDisclosure(summaryText, hintText, children, openByDefault = false) {
  const summaryKids = [el("span", "disclosure-title", summaryText)];
  if (hintText) summaryKids.push(el("span", "disclosure-hint", hintText));
  const attrs = openByDefault ? { open: "" } : undefined;
  return el("details", "drawer-disclosure", [
    el("summary", "", summaryKids),
    el("div", "disclosure-body", children),
  ], attrs);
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
  onCopyShareLink,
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
      if (!dialog.open || e.target.closest("button, a, input, textarea, pre, summary")) return;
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

    if (guide.codeSample?.code) {
      sections.push(createDrawerDisclosure(
        "Reference pattern",
        guide.codeSample.language || "code",
        [createCodePanel(
          el("span", "pane-file", guide.codeSample.language || "code"),
          createCopyButton("Copy snippet", "Copied", guide.codeSample.code, onCopy),
          guide.codeSample.code,
          guide.codeSample.language || "ts",
        )],
        true,
      ));
    }

    const scopeBlocks = [];
    if ((guide.sections || []).length > 0) {
      scopeBlocks.push(createDrawerSection("Guide sections", el("div", "drawer-toc", guide.sections.map((s) => el("span", "badge", s)))));
    }
    if ((guide.platforms || []).length > 0 || (guide.standards || []).length > 0) {
      scopeBlocks.push(createDrawerSection("Platforms & standards", el("div", "badge-row", [
        ...(guide.platforms || []).map((p) => el("span", "badge", p)),
        ...(guide.standards || []).map((s) => el("span", "badge badge-mono", s)),
      ])));
    }
    if (scopeBlocks.length > 0) {
      const hintParts = [];
      if (guide.sections?.length) hintParts.push(`${guide.sections.length} sections`);
      const scopeCount = (guide.platforms?.length || 0) + (guide.standards?.length || 0);
      if (scopeCount > 0) hintParts.push(`${scopeCount} tags`);
      sections.push(createDrawerDisclosure("Sections & scope", hintParts.join(" \u00b7 "), scopeBlocks, false));
    }

    if ((guide.relatedRules || []).length > 0) {
      const scanCmd = `npx -y modern-dx-guidance@latest legacy-scan . --guide ${guide.id}`;
      sections.push(createDrawerDisclosure(
        "Automated CLI checks",
        pluralize(guide.relatedRules.length, "rule", "rules"),
        [
          el("div", "badge-row", guide.relatedRules.map((ruleId) => el("span", "badge badge-mono", ruleId))),
          createCodePanel(
            el("span", "pane-file", "terminal"),
            createCopyButton("Copy check command", "Copied", scanCmd, onCopy),
            scanCmd,
            "sh",
          ),
        ],
        false,
      ));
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
      createShareLinkButton(onCopyShareLink),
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
    sections.push(createDrawerDisclosure(
      "Offline CLI retrieval",
      "terminal",
      [createCodePanel(
        el("span", "pane-file", "terminal"),
        createCopyButton("Copy command", "Copied", guide.retrieveCommand, onCopy),
        guide.retrieveCommand,
        "sh",
      )],
      true,
    ));
    els.body.replaceChildren(...sections);

    const repoUrl = getBoot()?.package?.repositoryUrl || "https://github.com/smithdak/modern-dx-guidance";
    els.footer.replaceChildren(
      createCopyButton("Copy retrieve command", "Copied", guide.retrieveCommand, onCopy, "btn btn-primary btn-sm"),
      el("a", "btn btn-secondary btn-sm", "View Markdown \u2192", {
        href: `${repoUrl}/blob/main/${guide.sourcePath}`,
        target: "_blank",
        rel: "noopener noreferrer",
      }),
      createShareLinkButton(onCopyShareLink),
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

    let activeVariant = task.baselineSnippet ? "baseline" : "golden";
    const statusDot = createStatusDot("dot-fail");
    const statusTextNode = document.createTextNode("");
    const statusEl = el("span", "drawer-pane-status drawer-pane-fail", [statusDot, statusTextNode]);
    const fileLabelEl = el("code", "pane-file", "");
    const codeEl = el("code");
    const fixtureNoteEl = el("p", "drawer-fixture-note hidden");

    const baseBtn = el("button", "seg-btn", "Legacy Baseline \u00b7 FAIL", { type: "button", "aria-pressed": "false" });
    const goldBtn = el("button", "seg-btn", "Modern Golden \u00b7 PASS", { type: "button", "aria-pressed": "false" });

    function renderVariant() {
      const isBase = activeVariant === "baseline";
      const snip = isBase ? task.baselineSnippet : task.goldenSnippet;
      baseBtn.classList.toggle("active", isBase);
      baseBtn.setAttribute("aria-pressed", isBase ? "true" : "false");
      goldBtn.classList.toggle("active", !isBase);
      goldBtn.setAttribute("aria-pressed", !isBase ? "true" : "false");
      if (!snip) return;

      const fileFindings = typeof snip.fileFindings === "number" ? snip.fileFindings : task.baselineFindings;
      statusTextNode.nodeValue = !isBase
        ? "Golden \u00b7 0 findings"
        : fileFindings !== task.baselineFindings && (snip.totalFiles || 1) > 1
          ? `Baseline \u00b7 ${fileFindings} in file (${task.baselineFindings} in fixture)`
          : `Baseline \u00b7 ${pluralize(task.baselineFindings, "finding", "findings")}`;
      statusEl.className = `drawer-pane-status ${isBase ? "drawer-pane-fail" : "drawer-pane-pass"}`;
      statusDot.className = `status-dot ${isBase ? "dot-fail" : "dot-pass"}`;
      fileLabelEl.textContent = snip.file;
      renderHighlightedCode(codeEl, snip.code, inferLanguageFromPath(snip.file));

      if ((snip.siblingFiles || []).length > 0) {
        fixtureNoteEl.classList.remove("hidden");
        fixtureNoteEl.replaceChildren(
          document.createTextNode(`Multi-file ${isBase ? "fixture" : "golden"} (${snip.totalFiles} files) \u00b7 Companion: `),
          el("code", "", snip.siblingFiles.join(", ")),
        );
      } else {
        fixtureNoteEl.classList.add("hidden");
      }
    }

    baseBtn.addEventListener("click", () => { activeVariant = "baseline"; renderVariant(); });
    goldBtn.addEventListener("click", () => { activeVariant = "golden"; renderVariant(); });

    if (task.baselineSnippet || task.goldenSnippet) {
      const switchBar = el("div", "segmented-switch", [baseBtn, goldBtn], { role: "group", "aria-label": "Fixture comparison" });
      renderVariant();
      sections.push(
        createDrawerSection(
          "Before & After Fixture",
          switchBar,
          el("div", "drawer-code-wrap", [
            el("div", "pane-bar", [statusEl, fileLabelEl]),
            el("pre", "cmd-pre", [codeEl]),
          ]),
          fixtureNoteEl,
        ),
      );
    }

    const patternSections = [];
    for (const [heading, items] of [["Verified Modern Patterns", task.requiredPatterns], ["Blocked Legacy Patterns", task.forbiddenPatterns]]) {
      if ((items || []).length > 0) {
        patternSections.push(createDrawerSection(heading, el("ul", "drawer-list", items.map((p) => el("li", "", p)))));
      }
    }
    if (patternSections.length > 0) {
      const totalPatterns = (task.requiredPatterns?.length || 0) + (task.forbiddenPatterns?.length || 0);
      sections.push(createDrawerDisclosure(
        "Verified & blocked patterns",
        pluralize(totalPatterns, "pattern", "patterns"),
        patternSections,
        false,
      ));
    }

    els.body.replaceChildren(...sections);

    const footerNodes = [];
    if (task.expectedGuides[0]) {
      const gBtn = el("button", "btn btn-primary btn-sm", "Inspect guide", { type: "button" });
      gBtn.addEventListener("click", () => void openGuide(task.expectedGuides[0], triggerEl));
      footerNodes.push(gBtn);
    }
    footerNodes.push(
      createCopyButton("Copy verify command", "Copied", "npm run eval:calibrate -- --check", onCopy, "btn btn-secondary btn-sm"),
      createShareLinkButton(onCopyShareLink),
    );
    els.footer.replaceChildren(...footerNodes);
    showShell(triggerEl, { kind: "task", id: taskId });
  }

  return { openGuide, openWebGuide, openTask, close };
}
