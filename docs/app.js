const DATA_URL = "./data.json";

const state = {
  data: null,
  activeTab: "guides",
  guideQuery: "",
  guideCategory: "all",
  ruleQuery: "",
  ruleSeverity: "all",
};

let toastTimer = null;

function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove("hidden");
  if (toastTimer) {
    clearTimeout(toastTimer);
  }
  toastTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, 2200);
}

async function copyText(text) {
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
    showToast(`Copied: ${text}`);
  } catch {
    showToast("Clipboard copy unavailable in this browser context.");
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (typeof text === "string") node.textContent = text;
  return node;
}

function clearElement(node) {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

function switchTab(tabName) {
  state.activeTab = tabName;
  const tabButtons = document.querySelectorAll(".tab-btn");
  for (const btn of tabButtons) {
    const isMatch = btn.dataset.tab === tabName;
    btn.classList.toggle("active", isMatch);
    btn.setAttribute("aria-selected", isMatch ? "true" : "false");
  }
  const panels = [
    ["guides", "panel-guides"],
    ["rules", "panel-rules"],
    ["evals", "panel-evals"],
  ];
  for (const [name, id] of panels) {
    const panel = document.getElementById(id);
    if (panel) {
      panel.classList.toggle("hidden", name !== tabName);
    }
  }
}

function renderGuides() {
  const listEl = document.getElementById("guides-list");
  const countEl = document.getElementById("guide-count-label");
  if (!listEl || !countEl || !state.data) return;

  const query = state.guideQuery.trim().toLowerCase();
  const category = state.guideCategory;

  const filtered = state.data.guides.filter((g) => {
    if (category !== "all" && g.category !== category) {
      return false;
    }
    if (!query) return true;
    const haystack = [
      g.id,
      g.description,
      g.category,
      g.guideType,
      ...(g.platforms || []),
      ...(g.standards || []),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });

  countEl.textContent = `Showing ${filtered.length} of ${state.data.guides.length} DX guides`;
  clearElement(listEl);

  if (filtered.length === 0) {
    const empty = el("p", "result-meta", "No matching guides found. Try clearing your filter or search query.");
    listEl.appendChild(empty);
    return;
  }

  const repoUrl = state.data.package.repositoryUrl || "https://github.com/smithdak/modern-dx-guidance";

  for (const guide of filtered) {
    const card = el("article", "guide-card");

    const top = el("div", "card-top");
    const title = el("h2", "card-title", guide.id);
    const catBadge = el("span", "badge badge-cat", guide.category);
    top.append(title, catBadge);

    const desc = el("p", "card-desc", guide.description);

    const badges = el("div", "badge-row");
    badges.appendChild(el("span", "badge", guide.guideType));
    badges.appendChild(el("span", "badge", `~${guide.tokenCount} tokens`));
    for (const plat of (guide.platforms || []).slice(0, 3)) {
      badges.appendChild(el("span", "badge", plat));
    }

    const actions = el("div", "card-actions");
    const copyBtn = el("button", "btn btn-ghost btn-sm", "Copy retrieve");
    copyBtn.type = "button";
    copyBtn.addEventListener("click", () => {
      void copyText(guide.retrieveCommand);
    });

    const sourceLink = el("a", "card-link", "View Markdown →");
    sourceLink.href = `${repoUrl}/blob/main/${guide.sourcePath}`;
    sourceLink.target = "_blank";
    sourceLink.rel = "noopener noreferrer";

    actions.append(copyBtn, sourceLink);
    card.append(top, desc, badges, actions);
    listEl.appendChild(card);
  }
}

function renderRules() {
  const listEl = document.getElementById("rules-list");
  const countEl = document.getElementById("rule-count-label");
  if (!listEl || !countEl || !state.data) return;

  const query = state.ruleQuery.trim().toLowerCase();
  const severity = state.ruleSeverity;

  const filtered = state.data.rules.filter((r) => {
    if (severity !== "all" && r.severity !== severity) {
      return false;
    }
    if (!query) return true;
    const haystack = [r.ruleId, r.guideId, r.severity, r.message, r.keepWhen, r.dropWhen]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });

  countEl.textContent = `Showing ${filtered.length} of ${state.data.rules.length} deterministic legacy rules`;
  clearElement(listEl);

  if (filtered.length === 0) {
    listEl.appendChild(el("p", "result-meta", "No matching legacy rules found."));
    return;
  }

  for (const rule of filtered) {
    const card = el("article", "rule-card");

    const top = el("div", "card-top");
    const title = el("h2", "card-title", rule.ruleId);
    const sevBadge = el("span", `badge badge-${rule.severity}`, rule.severity.toUpperCase());
    top.append(title, sevBadge);

    const msg = el("p", "card-desc", rule.message);

    const metaGrid = el("div", "rule-meta-grid");
    const keepBox = el("div", "rule-meta-box");
    keepBox.append(el("span", "rule-meta-label", "Keep When"), document.createTextNode(rule.keepWhen));
    const dropBox = el("div", "rule-meta-box");
    dropBox.append(el("span", "rule-meta-label", "Drop When (False-Positive Guard)"), document.createTextNode(rule.dropWhen));
    metaGrid.append(keepBox, dropBox);

    const actions = el("div", "card-actions");
    const targetBtn = el("button", "btn btn-ghost btn-sm", `Inspect Guide: ${rule.guideId}`);
    targetBtn.type = "button";
    targetBtn.addEventListener("click", () => {
      state.guideQuery = rule.guideId;
      state.guideCategory = "all";
      const guideSearch = document.getElementById("guide-search");
      const guideCat = document.getElementById("guide-category");
      if (guideSearch) guideSearch.value = rule.guideId;
      if (guideCat) guideCat.value = "all";
      renderGuides();
      switchTab("guides");
    });

    actions.appendChild(targetBtn);
    card.append(top, msg, metaGrid, actions);
    listEl.appendChild(card);
  }
}

function renderEvals() {
  const summaryEl = document.getElementById("eval-summary");
  const tbody = document.getElementById("eval-table-body");
  if (!summaryEl || !tbody || !state.data) return;

  const { evals } = state.data;
  const cal = evals.calibration;

  clearElement(summaryEl);
  const cards = [
    { value: String(evals.taskCount), label: "Benchmark Tasks" },
    { value: `${Math.round(cal.baselinePassRate * 100)}%`, label: `Baseline Pass Rate (${cal.baselinePassCount}/${evals.taskCount})` },
    { value: `${Math.round(cal.goldenPassRate * 100)}%`, label: `Golden Pass Rate (${cal.goldenPassCount}/${evals.taskCount})` },
    { value: cal.calibrated ? "Calibrated" : "Needs Calibration", label: `Corpus v${evals.corpusVersion}` },
  ];

  for (const item of cards) {
    const card = el("article", "stat-card");
    card.append(el("span", "stat-value", item.value), el("span", "stat-label", item.label));
    summaryEl.appendChild(card);
  }

  clearElement(tbody);
  for (const task of evals.tasks) {
    const tr = document.createElement("tr");

    const tdId = document.createElement("td");
    tdId.append(el("strong", "", task.title), document.createElement("br"), el("code", "", task.id));

    const tdCat = document.createElement("td");
    tdCat.appendChild(el("span", "badge badge-cat", task.category));

    const tdGuides = document.createElement("td");
    const row = el("div", "badge-row");
    for (const gId of task.expectedGuides) {
      row.appendChild(el("code", "badge", gId));
    }
    tdGuides.appendChild(row);

    const tdBase = document.createElement("td");
    tdBase.appendChild(
      el(
        "span",
        task.baselinePassed ? "badge badge-pass" : "badge badge-error",
        `${task.baselinePassed ? "PASS" : "FAIL"} (${task.baselineFindings} findings)`,
      ),
    );

    const tdGold = document.createElement("td");
    tdGold.appendChild(
      el(
        "span",
        task.goldenPassed ? "badge badge-pass" : "badge badge-error",
        `${task.goldenPassed ? "PASS" : "FAIL"} (${task.goldenFindings} findings)`,
      ),
    );

    tr.append(tdId, tdCat, tdGuides, tdBase, tdGold);
    tbody.appendChild(tr);
  }
}

function hydrateStatsAndFilters(data) {
  const setText = (id, val) => {
    const node = document.getElementById(id);
    if (node) node.textContent = val;
  };

  setText("stat-dx-guides", String(data.stats.dxGuideCount));
  setText("stat-categories", String(data.stats.categoryCount));
  setText("stat-web-guides", String(data.stats.webGuideCount));
  setText("stat-web-version", `v${data.upstreamWeb.version}`);
  setText("stat-legacy-rules", String(data.stats.legacyRuleCount));
  setText("stat-eval-tasks", String(data.stats.evalTaskCount));
  setText("stat-eval-rate", `${Math.round(data.evals.calibration.goldenPassRate * 100)}%`);
  setText(
    "footer-meta",
    `v${data.package.version} · web@${data.upstreamWeb.version} (${data.upstreamWeb.codeLicense}/${data.upstreamWeb.guidesLicense})`,
  );

  const catSelect = document.getElementById("guide-category");
  if (catSelect) {
    for (const cat of data.categories) {
      const opt = document.createElement("option");
      opt.value = cat.slug;
      opt.textContent = `${cat.slug} (${cat.guideCount})`;
      catSelect.appendChild(opt);
    }
  }
}

async function init() {
  for (const btn of document.querySelectorAll(".tab-btn")) {
    btn.addEventListener("click", () => {
      switchTab(btn.dataset.tab || "guides");
    });
  }

  for (const btn of document.querySelectorAll(".copy-install-btn")) {
    btn.addEventListener("click", () => {
      const text = btn.getAttribute("data-copy");
      if (text) void copyText(text);
    });
  }

  const guideSearch = document.getElementById("guide-search");
  if (guideSearch) {
    guideSearch.addEventListener("input", (e) => {
      state.guideQuery = e.target.value;
      renderGuides();
    });
  }

  const guideCategory = document.getElementById("guide-category");
  if (guideCategory) {
    guideCategory.addEventListener("change", (e) => {
      state.guideCategory = e.target.value;
      renderGuides();
    });
  }

  const ruleSearch = document.getElementById("rule-search");
  if (ruleSearch) {
    ruleSearch.addEventListener("input", (e) => {
      state.ruleQuery = e.target.value;
      renderRules();
    });
  }

  const ruleSeverity = document.getElementById("rule-severity");
  if (ruleSeverity) {
    ruleSeverity.addEventListener("change", (e) => {
      state.ruleSeverity = e.target.value;
      renderRules();
    });
  }

  try {
    const res = await fetch(DATA_URL);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    state.data = await res.json();
    hydrateStatsAndFilters(state.data);
    renderGuides();
    renderRules();
    renderEvals();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const countEl = document.getElementById("guide-count-label");
    if (countEl) {
      countEl.textContent = `Unable to load ./data.json (${msg}). Serve docs/ over HTTP or GitHub Pages.`;
    }
  }
}

void init();
