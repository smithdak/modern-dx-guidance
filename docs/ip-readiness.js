/* Interactive GA4 -> Google Ads & sGTM IP Readiness Studio (pure DOM, in-place patching for zero focus loss) */
import { el, pluralize, renderHighlightedCode } from "./syntax.js";

const REGIONS = [
  { id: "eea", label: "EEA / UK / Switzerland" },
  { id: "us-regulated", label: "US Regulated (HIPAA / Finance)" },
  { id: "global", label: "North America / Global" },
];

const STACK_OPTIONS = [
  { id: "ga4-ads", label: "GA4 linked to Google Ads" },
  { id: "sgtm", label: "Server-Side GTM (Ads / DV360 / SA360 / CM360)" },
  { id: "firebase", label: "Firebase Mobile SDK" },
  { id: "mp", label: "Measurement Protocol v2" },
];

const CONSENT_OPTIONS = [
  { id: "cmv2-advanced", label: "CMP + Consent Mode v2 (Advanced)" },
  { id: "cmv2-basic", label: "CMP + Consent Mode v2 (Basic)" },
  { id: "legacy", label: "Legacy Signals / Consent v1 / anonymize_ip" },
  { id: "banner-only", label: "Banner Only / No Consent Mode" },
];

const TCF_OPTIONS = [
  { id: "yes", label: "Yes" },
  { id: "no", label: "No" },
];

const POSTURE_OPTIONS = [
  { id: "strict-truncation", label: "Strict IP Truncation (/24 & /48)" },
  { id: "allow-consented", label: "Allow Consented IP for Ads" },
  { id: "zero-beacons", label: "Zero Pre-Consent Beacons" },
];

const BLUEPRINT_TABS = [
  { id: "sgtm", label: "sGTM IP Transform" },
  { id: "consent", label: "Consent Mode v2" },
  { id: "edge", label: "Edge IP Proxy" },
  { id: "playwright", label: "Playwright Proof" },
];

function findLabel(options, id) {
  return options.find((o) => o.id === id)?.label || id;
}

function formatSelectedLabels(options, set) {
  const active = options.filter((o) => set.has(o.id)).map((o) => o.label);
  return active.length ? active.join(", ") : "None selected";
}

function evaluateReadiness(st) {
  const hasEea = st.regions.has("eea");
  const hasUsReg = st.regions.has("us-regulated");
  const hasAdsLink = st.stack.has("ga4-ads");
  const hasSgtm = st.stack.has("sgtm");
  const hasFirebase = st.stack.has("firebase");
  const hasMp = st.stack.has("mp");
  const anyStack = hasAdsLink || hasSgtm || hasFirebase || hasMp;
  const legacyConsent = st.consent === "legacy" || st.consent === "banner-only";
  const isBasic = st.consent === "cmv2-basic" || st.posture === "zero-beacons";

  let risk = { level: "Low", badgeClass: "badge-pass", summary: "Minimal IP-flow exposure under current selections." };
  if (legacyConsent && anyStack) {
    risk = {
      level: "Critical",
      badgeClass: "badge-error",
      summary: "Legacy Google Signals, Consent v1, or un-gated banners do not control Google Ads data sharing or 2027 IP delivery.",
    };
  } else if (hasUsReg && anyStack && !isBasic) {
    risk = {
      level: "Critical",
      badgeClass: "badge-error",
      summary: "US HIPAA/regulated traffic treats full IP addresses as protected identifiers; Advanced Mode TCP/IP pings expose IPs unless blocked or proxy-masked.",
    };
  } else if (
    (hasSgtm && st.posture === "allow-consented") ||
    (hasEea && (hasAdsLink || hasFirebase)) ||
    (hasMp && st.posture === "allow-consented")
  ) {
    risk = {
      level: "High",
      badgeClass: "badge-warning",
      summary: "Active 2027 deadline exposure: sGTM advertising tags and/or EEA/UK/CH GA4/Firebase links require technical IP & consent controls before Jan 11 / Feb 1.",
    };
  } else if (anyStack && (hasSgtm || hasEea || hasUsReg || hasMp)) {
    risk = {
      level: "Moderate",
      badgeClass: "badge-domain",
      summary: "Core mitigations align with 2027 requirements; verify sGTM Augment Event transforms, CMP signals, and CI network assertions.",
    };
  }

  const janMilestone = !hasSgtm
    ? {
        badge: "N/A",
        badgeClass: "",
        detail: "Server-Side GTM is not in scope. If you add sGTM later, deploy getAnonymizedIpAddress() before firing Ads/Floodlight/DV360/SA360 tags.",
        action: "Confirm no hidden sGTM containers run Google advertising tags.",
      }
    : legacyConsent || st.posture === "allow-consented" || (hasUsReg && !isBasic)
      ? {
          badge: "Action Required",
          badgeClass: "badge-error",
          detail: "Starting Jan 11, 2027, sGTM switches to per-tag IP processing and delivers full visitor IPs to Google Ads, DV360, SA360, and CM360 tags by default (no global UI opt-out).",
          action: "Deploy a Custom Variable Template calling getAnonymizedIpAddress() + an Augment event Transformation overwriting ip_override on advertising tags.",
        }
      : {
          badge: "Verify",
          badgeClass: "badge-domain",
          detail: "sGTM advertising tags receive full visitor IPs by default on Jan 11, 2027 even while GA4 tags keep partial redaction.",
          action: "Verify your Augment event ip_override Transformation and edge X-Forwarded-For masking in sGTM Container Preview.",
        };

  const febMilestone = !hasAdsLink && !hasFirebase
    ? {
        badge: "Monitor",
        badgeClass: "",
        detail: "Neither linked GA4\u2192Google Ads nor Firebase SDK is selected. Keep product links audited quarterly.",
        action: "Verify no legacy GA4-to-Google Ads links exist in GA4 Admin.",
      }
    : !hasEea && !hasUsReg
      ? {
          badge: "Monitor",
          badgeClass: "badge-domain",
          detail: "Feb 1, 2027 targets EEA, UK, and Switzerland traffic, though Google Signals already ceased blocking Ads sharing on June 15, 2026 globally.",
          action: "Ensure Consent Mode v2 governs any international or future EEA traffic.",
        }
      : legacyConsent || (hasUsReg && !isBasic)
        ? {
            badge: "Action Required",
            badgeClass: "badge-error",
            detail: "Starting Feb 1, 2027, GA4 web tags and Firebase SDK automatically encrypt and forward visitor IPs to linked Google Ads accounts in EEA/UK/CH with no GA4 UI toggle.",
            action: hasUsReg
              ? "Switch to Basic Consent Mode (zero pre-consent beacons), unlink GA4 from Google Ads if unauthorized, and mask client IPs at the edge proxy."
              : "Upgrade immediately to default-deny Consent Mode v2 (ad_storage, ad_user_data, ad_personalization) and verify CMP updates.",
          }
        : {
            badge: "Verify Consent",
            badgeClass: "badge-warning",
            detail: "GA4 web and Firebase SDK will forward encrypted IPs to linked Google Ads on Feb 1, 2027 subject to Consent Mode v2 and TCF v2.2 Feature 3.",
            action: st.tcf === "yes"
              ? "Verify CMP TCF v2.2 string discloses Feature 3 (Aug 3, 2026 update) alongside ad_user_data and ad_personalization."
              : "Audit synchronous <head> default-deny Consent Mode v2, ads_data_redaction: true, and Firebase setConsent() sync.",
          };

  const exposures = [
    {
      title: "No GA4 Admin or sGTM UI opt-out toggle exists",
      why: "Neither GA4 Admin nor sGTM offers a global checkbox to disable the Jan 11 or Feb 1, 2027 IP changes: only architectural controls enforce compliance.",
    },
    {
      title: "Google Signals stopped governing Ads sharing (June 15, 2026)",
      why: st.consent === "legacy"
        ? "Critical: Disabling Google Signals or using obsolete anonymize_ip / Consent Mode v1 no longer blocks data flow to linked Google Ads."
        : "Consent Mode signals (ad_storage, ad_user_data, ad_personalization) are now the sole control plane for Google Ads data sharing.",
    },
  ];
  if (hasEea) {
    exposures.push({
      title: "Regulated personal data under GDPR, UK GDPR & Swiss FADP",
      why: st.tcf === "yes"
        ? "Google's Aug 3, 2026 update requires IAB TCF v2.2 Feature 3 ('Identify devices based on information transmitted automatically') disclosure in your CMP."
        : "Full visitor IP addresses qualify as personal data in EEA/UK/CH; EU User Consent Policy places verifiable consent liability on the site/app owner.",
    });
  }
  if (hasUsReg) {
    exposures.push({
      title: "HIPAA Safe Harbor & Basic vs. Advanced TCP/IP ping nuance",
      why: "Under HIPAA Safe Harbor, IP addresses are enumerated identifiers. Advanced Consent Mode still sends cookieless pings (gcs=G100) exposing IPs at TCP/HTTP level unless edge-masked or switched to Basic Mode.",
    });
  } else if (st.consent === "cmv2-advanced") {
    exposures.push({
      title: "Advanced Mode cookieless pings still transmit network IPs",
      why: "Pre-consent pings (gcs=G100) carry the client's IP in the HTTP/TCP request to Google or sGTM unless masked at an edge worker or gated with Basic Mode.",
    });
  }
  if (hasMp) {
    exposures.push({
      title: "Measurement Protocol v2 ip_override propagation",
      why: "Server-to-server payloads sending raw ip_override without explicit ad_user_data / ad_personalization consent or Sec-GPC honoring bypass client-side CMP guards.",
    });
  }

  const checklist = [
    {
      role: "Digital Strategist",
      items: [
        { id: "strat-inventory", text: "Inventory all GA4, Firebase, Google Ads, DV360, SA360, and CM360 links by region (EEA/UK/CH vs. US regulated)." },
        { id: "strat-unlink", text: hasUsReg ? "Unlink GA4/Firebase from Google Ads on HIPAA/regulated properties lacking explicit ad authorization." : "Quantify conversion modeling impact and confirm every active GA4-to-Google Ads link is commercially required." },
      ],
    },
    {
      role: "Legal / DPO",
      items: [
        { id: "legal-mode", text: hasUsReg ? "Mandate Basic Consent Mode (zero pre-consent beacons) and edge IP masking for regulated properties." : `Sign off on ${findLabel(CONSENT_OPTIONS, st.consent)} and ${findLabel(POSTURE_OPTIONS, st.posture)} per jurisdiction.` },
        { id: "legal-tcf", text: st.tcf === "yes" ? "Confirm privacy notice and IAB TCF v2.2 CMP disclose Feature 3 (Aug 3, 2026 Google update)." : "Update privacy notice disclosures covering IP-based ad measurement, personalization, and EU UCP liability." },
      ],
    },
    {
      role: "Analytics & sGTM Eng",
      items: [
        { id: "sgtm-transform", text: hasSgtm ? "Ship getAnonymizedIpAddress() Custom Variable + Augment event ip_override Transformation on Ads/Floodlight/DV360/SA360 tags before Jan 11, 2027." : "Confirm Google Signals is not assumed to block Ads sharing and audit Consent Mode v2 gcd/gcs parameters." },
        { id: "sgtm-mp", text: hasMp ? "Enforce ad_user_data/ad_personalization flags and drop or truncate ip_override in Measurement Protocol v2 payloads." : "Verify in sGTM Container Preview that advertising Event Data emits masked (/24 or /48) or omitted ip_override when unconsented." },
      ],
    },
    {
      role: "Web / App Eng",
      items: [
        { id: "web-head", text: isBasic ? "Gate all Google/sGTM script execution behind CMP opt-in (zero pre-consent requests) and honor Sec-GPC: 1." : "Load synchronous <head> Consent Mode v2 default-deny (all 4 ad/analytics signals) + ads_data_redaction: true before gtm.js." },
        { id: "web-edge-fb", text: hasFirebase ? "Set Firebase SDK default-denied in Info.plist / AndroidManifest.xml and invoke setConsent() from mobile CMP." : "Mask X-Forwarded-For (/24 IPv4, /48 IPv6) at edge worker before sGTM whenever consent is denied or Sec-GPC: 1 is set." },
      ],
    },
    {
      role: "QA / CI",
      items: [
        { id: "qa-playwright", text: isBasic ? "Add Playwright CI assertion verifying zero /g/collect or /metrics/ requests and zero _ga/_gcl cookies pre-consent." : "Add Playwright CI assertion verifying gcs=G100, redacted gclid, masked ip_override pre-consent, and gcs=G111 post-consent." },
        { id: "qa-cli", text: "Run modern-dx-guidance legacy-scan --format sarif in CI across EEA/UK/CH and Sec-GPC: 1 browser profiles." },
      ],
    },
  ];

  return { risk, janMilestone, febMilestone, exposures, checklist };
}

function getBlueprintSnippet(tabId, st) {
  const isBasic = st.consent === "cmv2-basic" || st.posture === "zero-beacons";
  const hasEea = st.regions.has("eea");
  const hasFirebase = st.stack.has("firebase");
  const hasMp = st.stack.has("mp");

  if (tabId === "sgtm") {
    return {
      file: "sgtm/anonymized-ip-transformation.json",
      lang: "ts",
      code: [
        "// 1. sGTM Custom Variable Template (Permission: Read IP Address / user_ip)",
        "// Name: \"Anonymized Visitor IP\" — masks IPv4 to /24 (.0) & IPv6 to /48 (::)",
        "const getAnonymizedIpAddress = require('getAnonymizedIpAddress');",
        "return getAnonymizedIpAddress();",
        "",
        "// 2. Augment Event Transformation (deploy before Jan 11, 2027)",
        "const transformation = {",
        "  transformationType: 'AUGMENT_EVENT',",
        "  name: 'Mask ip_override for Google Advertising Server Tags',",
        "  parametersToAugment: [{ name: 'ip_override', value: '{{Anonymized Visitor IP}}' }],",
        "  affectedTags: ['GOOGLE_ADS_CONVERSION_TRACKING', 'GOOGLE_ADS_REMARKETING', 'FLOODLIGHT_COUNTER', 'DV360_TAG', 'SA360_TAG'],",
        ...(hasMp ? ["  // Measurement Protocol v2: also strip/mask client ip_override upstream when consent is denied"] : []),
        "};",
      ].join("\n"),
    };
  }

  if (tabId === "consent") {
    const lines = [
      "<!-- Synchronous <head> Consent Mode v2 bootstrap (BEFORE gtm.js / gtag.js) -->",
      "<script>",
      "  window.dataLayer = window.dataLayer || [];",
      "  function gtag(){dataLayer.push(arguments);}",
      ...(st.tcf === "yes" ? ["  window['gtag_enable_tcf_support'] = true; // Aligns with IAB TCF v2.2 Feature 3 (Aug 2026)"] : []),
      "  gtag('consent', 'default', {",
      "    ad_storage: 'denied', analytics_storage: 'denied',",
      "    ad_user_data: 'denied', ad_personalization: 'denied',",
      ...(hasEea ? ["    region: ['AT','BE','BG','CH','CY','CZ','DE','DK','EE','ES','FI','FR','GB','GR','HR','HU','IE','IS','IT','LI','LT','LU','LV','MT','NL','NO','PL','PT','RO','SE','SI','SK'],"] : []),
      "    wait_for_update: 500",
      "  });",
      `  gtag('set', 'ads_data_redaction', true); // ${isBasic ? "Basic Mode: block GTM/gtag script load until CMP opt-in" : "Advanced Mode: redact click IDs on denied pings"}`,
      "</script>",
    ];
    if (hasFirebase) {
      lines.push(
        "",
        "// Firebase Analytics SDK: mirror Info.plist / AndroidManifest.xml defaults + sync CMP",
        "// setConsent({ analytics_storage: ok, ad_storage: ok, ad_user_data: ok, ad_personalization: ok });",
      );
    }
    return { file: "app/layout-consent-head.html", lang: "html", code: lines.join("\n") };
  }

  if (tabId === "edge") {
    const forceZero = st.posture === "zero-beacons";
    return {
      file: "workers/edge-ip-anonymizer.ts",
      lang: "ts",
      code: [
        "export function anonymizeIpAddress(rawIp: string | null): string {",
        "  if (!rawIp) return '::';",
        "  const ip = rawIp.trim();",
        "  if (ip.includes('.') && !ip.includes(':')) {",
        "    const o = ip.split('.');",
        "    return o.length === 4 ? `${o[0]}.${o[1]}.${o[2]}.0` : '0.0.0.0';",
        "  }",
        "  const head = ip.split('%')[0].split('::')[0].split(':').filter(Boolean).slice(0, 3);",
        "  while (head.length < 3) head.push('0');",
        "  return `${head.join(':')}::`;",
        "}",
        "",
        "export function forwardToSgtmHeaders(request: Request, adConsentGranted: boolean): Headers {",
        "  const headers = new Headers(request.headers);",
        "  const gpcActive = request.headers.get('sec-gpc') === '1';",
        "  const rawIp = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-real-ip') ?? null;",
        `  // Posture: ${findLabel(POSTURE_OPTIONS, st.posture)}`,
        forceZero
          ? "  if (gpcActive || !adConsentGranted) throw new Response(null, { status: 204 }); // Block unconsented beacons"
          : st.posture === "strict-truncation"
            ? "  if (rawIp) headers.set('X-Forwarded-For', anonymizeIpAddress(rawIp)); // Always mask IP to /24 or /48"
            : "  if (rawIp) headers.set('X-Forwarded-For', gpcActive || !adConsentGranted ? anonymizeIpAddress(rawIp) : rawIp);",
        "  return headers;",
        "}",
      ].join("\n"),
    };
  }

  return {
    file: "tests/e2e/privacy-ip-consent.spec.ts",
    lang: "ts",
    code: isBasic
      ? [
          "import { expect, test } from '@playwright/test';",
          "",
          "test('Basic Mode emits zero Google/sGTM beacons and zero tracking cookies pre-consent', async ({ page }) => {",
          "  const collectRequests: string[] = [];",
          "  page.on('request', (req) => {",
          "    if (req.url().includes('/g/collect') || req.url().includes('/metrics/')) collectRequests.push(req.url());",
          "  });",
          "  await page.goto('/?gclid=TestClickId123');",
          "  await page.waitForTimeout(800);",
          "  expect(collectRequests).toEqual([]);",
          "  const gaCookies = (await page.context().cookies()).filter((c) => c.name.startsWith('_ga') || c.name.startsWith('_gcl'));",
          "  expect(gaCookies).toEqual([]);",
          "});",
        ].join("\n")
      : [
          "import { expect, test } from '@playwright/test';",
          "",
          "test('Advanced Mode sends gcs=G100 + masked ip_override pre-consent, gcs=G111 post-consent', async ({ page }) => {",
          "  const pre: string[] = [], post: string[] = []; let consented = false;",
          "  page.on('request', (req) => {",
          "    if (req.url().includes('/g/collect') || req.url().includes('/metrics/')) (consented ? post : pre).push(req.url());",
          "  });",
          "  await page.goto('/?gclid=TestClickId123');",
          "  expect(pre.length).toBeGreaterThan(0);",
          "  for (const url of pre) {",
          "    const p = new URL(url).searchParams;",
          "    expect(p.get('gcs')).toBe('G100');",
          "    expect(url).not.toContain('TestClickId123');",
          "    const uip = p.get('ip_override') ?? p.get('uip');",
          "    if (uip) expect(uip).toMatch(/(\\.0$|::$)/);",
          "  }",
          "  consented = true;",
          "  await page.click('[data-testid=\"cmp-accept-all\"]');",
          "  expect(post.some((u) => new URL(u).searchParams.get('gcs') === 'G111')).toBe(true);",
          "});",
        ].join("\n"),
  };
}

function buildMarkdownBrief(st, evaluation) {
  const sgtmCode = getBlueprintSnippet("sgtm", st).code;
  const consentCode = getBlueprintSnippet("consent", st).code;
  const lines = [
    "# GA4 \u2192 Google Ads & sGTM IP Readiness Brief (2027 Deadlines)",
    "",
    `- **Risk Verdict:** ${evaluation.risk.level} \u2014 ${evaluation.risk.summary}`,
    `- **Client Regions:** ${formatSelectedLabels(REGIONS, st.regions)}`,
    `- **Google Stack:** ${formatSelectedLabels(STACK_OPTIONS, st.stack)}`,
    `- **Consent Setup:** ${findLabel(CONSENT_OPTIONS, st.consent)}`,
    `- **IAB TCF v2.2 Active:** ${st.tcf === "yes" ? "Yes (Feature 3 required)" : "No"}`,
    `- **Legal IP Posture:** ${findLabel(POSTURE_OPTIONS, st.posture)}`,
    "",
    "## Two Active 2027 Deadlines",
    "",
    `1. **Jan 11, 2027 \u2014 sGTM Per-Tag Full IP Default (${evaluation.janMilestone.badge})**: ${evaluation.janMilestone.action}`,
    `2. **Feb 1, 2027: GA4 / Firebase \u2192 Google Ads IP Flow (${evaluation.febMilestone.badge})**: ${evaluation.febMilestone.action}`,
    "",
    "## Why This Is a Consent & Architecture Issue",
    "",
    ...evaluation.exposures.map((e) => `- **${e.title}**: ${e.why}`),
    "",
    "## Role-by-Role Readiness Checklist",
    "",
    ...evaluation.checklist.flatMap((group) => [
      `### ${group.role}`,
      ...group.items.map((item) => `- [${st.checked.has(item.id) ? "x" : " "}] ${item.text}`),
      "",
    ]),
    "## Tailored CLI Verification Commands",
    "",
    "```bash",
    "npx -y modern-dx-guidance@latest doctor . --json",
    "npx -y modern-dx-guidance@latest legacy-scan . --guide google-analytics-ads-ip-consent-governance --format sarif --output results.sarif",
    "```",
    "",
    "## Production Code Blueprints",
    "",
    "```javascript",
    sgtmCode,
    "```",
    "",
    "```html",
    consentCode,
    "```",
    "",
  ];
  return lines.join("\n");
}

function downloadMarkdownBrief(filename, content) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function initReadinessStudio({ container, onCopy, onOpenGuide, onNotify }) {
  if (!container) return { focusWorkspace: () => {} };

  const st = {
    regions: new Set(["eea"]),
    stack: new Set(["ga4-ads", "sgtm"]),
    consent: "cmv2-advanced",
    tcf: "no",
    posture: "strict-truncation",
    blueprintTab: "sgtm",
    checked: new Set(),
  };

  const controlButtons = new Map();
  const blueprintButtons = new Map();
  const checkRecords = new Map();

  function buildControlRow(groupKey, label, hint, options, onPick) {
    const map = new Map();
    const pills = options.map((opt) => {
      const btn = el("button", "pill-btn", opt.label, { type: "button", "aria-pressed": "false" });
      btn.addEventListener("click", () => onPick(opt.id));
      map.set(opt.id, btn);
      return btn;
    });
    controlButtons.set(groupKey, map);
    return el("div", "studio-control-row", [
      el("div", "builder-group-head", [
        el("span", "builder-label", label),
        el("span", "builder-hint", hint),
      ]),
      el("div", "pill-group", pills, { role: "group", "aria-label": label }),
    ]);
  }

  function toggleSet(set, value) {
    if (set.has(value)) {
      if (set.size > 1 || set === st.stack) set.delete(value);
    } else {
      set.add(value);
    }
    updateView();
  }

  const headingEl = el("h2", "panel-heading", "2027 IP Readiness", {
    id: "readiness-heading",
    tabindex: "-1",
  });
  const verdictBadge = el("span", "badge", "Risk: Moderate", { id: "readiness-verdict-badge" });
  const verdictNote = el("p", "studio-verdict-note", "");

  const dlBtn = el("button", "btn btn-primary btn-sm", "Download Brief (.md)", { type: "button" });
  dlBtn.addEventListener("click", () => {
    const evalData = evaluateReadiness(st);
    downloadMarkdownBrief("ga4-ads-ip-readiness-brief.md", buildMarkdownBrief(st, evalData));
    onNotify?.("Downloaded ga4-ads-ip-readiness-brief.md");
  });

  const headerRow = el("div", "panel-header-row", [
    el("div", "", [
      headingEl,
      el(
        "p",
        "panel-sub",
        "Check exposure to Google's Jan 11 (sGTM) and Feb 1, 2027 (GA4 & Firebase) IP changes and export a client-ready Markdown brief.",
      ),
    ]),
    el("div", "studio-header-actions", [verdictBadge, dlBtn]),
  ]);

  const controlsPanel = el("div", "studio-controls", [
    buildControlRow("regions", "Client regions", "Multi-select", REGIONS, (id) => toggleSet(st.regions, id)),
    buildControlRow("stack", "Google stack", "Multi-select", STACK_OPTIONS, (id) => toggleSet(st.stack, id)),
    buildControlRow("consent", "Consent setup", "Choose one", CONSENT_OPTIONS, (id) => {
      st.consent = id;
      updateView();
    }),
    buildControlRow("tcf", "IAB TCF v2.2 active?", "Choose one", TCF_OPTIONS, (id) => {
      st.tcf = id;
      updateView();
    }),
    buildControlRow("posture", "Legal IP posture", "Choose one", POSTURE_OPTIONS, (id) => {
      st.posture = id;
      updateView();
    }),
  ]);

  const copyBriefBtn = el(
    "button",
    "btn btn-secondary btn-sm btn-copy",
    [
      el("span", "copy-state copy-state-idle", "Copy Brief"),
      el("span", "copy-state copy-state-done", "Copied", { "aria-hidden": "true" }),
    ],
    { type: "button" },
  );
  copyBriefBtn.addEventListener("click", () => {
    const evalData = evaluateReadiness(st);
    void onCopy(buildMarkdownBrief(st, evalData), copyBriefBtn, "Copied Client Brief (.md)");
  });

  const playbookBtn = el("button", "btn btn-ghost btn-sm", "Open Playbook", { type: "button" });
  playbookBtn.addEventListener("click", () => onOpenGuide("google-analytics-ads-ip-consent-governance", playbookBtn));

  const verdictBar = el("div", "studio-verdict-bar", [
    verdictNote,
    el("div", "studio-verdict-actions", [copyBriefBtn, playbookBtn]),
  ]);

  function makeMilestoneDom(dateLabel, title) {
    const badgeEl = el("span", "badge", "");
    const detailEl = el("p", "studio-card-copy", "");
    const actionText = document.createTextNode("");
    const card = el("article", "studio-card", [
      el("div", "studio-card-head", [el("span", "studio-date", dateLabel), badgeEl]),
      el("h3", "studio-card-title", title),
      detailEl,
      el("p", "studio-card-action", [el("strong", "", "Next action: "), actionText]),
    ]);
    return { card, badgeEl, detailEl, actionText };
  }

  const janCard = makeMilestoneDom("Jan 11, 2027", "sGTM Per-Tag Full IP Default");
  const febCard = makeMilestoneDom("Feb 1, 2027", "GA4 / Firebase \u2192 Google Ads IP Flow");
  const milestonesRow = el("div", "studio-milestones", [janCard.card, febCard.card]);

  const progressHint = el("span", "disclosure-hint", "0/10 completed", { id: "readiness-progress-badge" });
  const roleGrid = el("div", "studio-checklist-grid");
  const roleGroups = new Map();
  const checklistDisclosure = el("details", "disclosure-panel", [
    el("summary", "", [
      el("span", "disclosure-title", "Role-by-role action checklist"),
      progressHint,
    ]),
    el("div", "disclosure-body", [roleGrid]),
  ], { open: "" });

  const exposureHint = el("span", "disclosure-hint", "2 factors", { id: "readiness-exposure-hint" });
  const exposureList = el("ul", "studio-exposure-list");
  const exposuresDisclosure = el("details", "disclosure-panel", [
    el("summary", "", [
      el("span", "disclosure-title", "Why this requires architecture changes"),
      exposureHint,
    ]),
    el("div", "disclosure-body", [exposureList]),
  ]);

  const segSwitch = el(
    "div",
    "segmented-switch",
    BLUEPRINT_TABS.map((t) => {
      const btn = el("button", "seg-btn", t.label, { type: "button", "aria-pressed": "false" });
      btn.addEventListener("click", () => {
        st.blueprintTab = t.id;
        updateView();
      });
      blueprintButtons.set(t.id, btn);
      return btn;
    }),
    { role: "group", "aria-label": "Implementation blueprints" },
  );

  const snippetFileEl = el("span", "pane-file", "");
  const codeNode = el("code");
  const copySnippetBtn = el(
    "button",
    "btn btn-ghost btn-sm btn-copy",
    [
      el("span", "copy-state copy-state-idle", "Copy snippet"),
      el("span", "copy-state copy-state-done", "Copied", { "aria-hidden": "true" }),
    ],
    { type: "button" },
  );
  copySnippetBtn.addEventListener("click", () => {
    const snippet = getBlueprintSnippet(st.blueprintTab, st);
    void onCopy(snippet.code, copySnippetBtn, "Copied blueprint snippet");
  });

  const blueprintDisclosure = el("details", "disclosure-panel", [
    el("summary", "", [
      el("span", "disclosure-title", "Tailored implementation blueprints"),
      el("span", "disclosure-hint", "sGTM \u00b7 Consent \u00b7 Edge \u00b7 Playwright"),
    ]),
    el("div", "disclosure-body", [
      el("div", "studio-section-head", [segSwitch]),
      el("div", "drawer-code-wrap", [
        el("div", "pane-bar", [snippetFileEl, copySnippetBtn]),
        el("pre", "cmd-pre", [codeNode]),
      ]),
    ]),
  ]);

  const layoutGrid = el("div", "readiness-layout", [
    el("aside", "readiness-sidebar", [controlsPanel]),
    el("div", "readiness-main", [
      verdictBar,
      milestonesRow,
      el("div", "disclosure-stack", [
        checklistDisclosure,
        exposuresDisclosure,
        blueprintDisclosure,
      ]),
    ]),
  ]);

  function syncChecklistInPlace(checklist) {
    for (const group of checklist) {
      let grpRec = roleGroups.get(group.role);
      if (!grpRec) {
        const itemsWrap = el("div", "studio-role-items");
        const groupEl = el("div", "studio-role-group", [
          el("h3", "studio-role-title", group.role),
          itemsWrap,
        ]);
        grpRec = { groupEl, itemsWrap };
        roleGroups.set(group.role, grpRec);
        roleGrid.appendChild(groupEl);
      }

      for (const item of group.items) {
        let rec = checkRecords.get(item.id);
        if (!rec) {
          const cb = el("input", "", "", { type: "checkbox" });
          const textNode = el("span", "", item.text);
          const labelEl = el("label", "toggle-inline studio-check-item", [cb, textNode]);
          cb.addEventListener("change", () => {
            if (cb.checked) st.checked.add(item.id);
            else st.checked.delete(item.id);
            updateProgressOnly();
          });
          rec = { labelEl, cb, textNode };
          checkRecords.set(item.id, rec);
        }
        rec.cb.checked = st.checked.has(item.id);
        if (rec.textNode.textContent !== item.text) rec.textNode.textContent = item.text;
        if (rec.labelEl.parentNode !== grpRec.itemsWrap) grpRec.itemsWrap.appendChild(rec.labelEl);
      }
    }
  }

  function updateProgressOnly() {
    const evalData = evaluateReadiness(st);
    const totalTasks = evalData.checklist.reduce((acc, g) => acc + g.items.length, 0);
    const doneTasks = evalData.checklist.reduce(
      (acc, g) => acc + g.items.filter((i) => st.checked.has(i.id)).length,
      0,
    );
    progressHint.textContent = `${doneTasks}/${totalTasks} completed`;
  }

  function updateView() {
    const evalData = evaluateReadiness(st);

    for (const [id, btn] of controlButtons.get("regions").entries()) {
      const active = st.regions.has(id);
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    }
    for (const [id, btn] of controlButtons.get("stack").entries()) {
      const active = st.stack.has(id);
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    }
    for (const [key, val] of [
      ["consent", st.consent],
      ["tcf", st.tcf],
      ["posture", st.posture],
    ]) {
      for (const [id, btn] of controlButtons.get(key).entries()) {
        const active = id === val;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      }
    }

    verdictBadge.className = `badge ${evalData.risk.badgeClass}`;
    verdictBadge.textContent = `Risk: ${evalData.risk.level}`;
    verdictNote.textContent = evalData.risk.summary;

    for (const [cardDom, data] of [
      [janCard, evalData.janMilestone],
      [febCard, evalData.febMilestone],
    ]) {
      cardDom.badgeEl.className = `badge ${data.badgeClass}`;
      cardDom.badgeEl.textContent = data.badge;
      cardDom.detailEl.textContent = data.detail;
      cardDom.actionText.nodeValue = data.action;
    }

    exposureHint.textContent = pluralize(evalData.exposures.length, "factor", "factors");
    exposureList.replaceChildren(
      ...evalData.exposures.map((ex) => el("li", "", [el("strong", "", `${ex.title}: `), document.createTextNode(ex.why)])),
    );

    syncChecklistInPlace(evalData.checklist);
    updateProgressOnly();

    for (const [id, btn] of blueprintButtons.entries()) {
      const active = id === st.blueprintTab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    }
    const snippet = getBlueprintSnippet(st.blueprintTab, st);
    snippetFileEl.textContent = snippet.file;
    renderHighlightedCode(codeNode, snippet.code, snippet.lang);
  }

  container.replaceChildren(headerRow, layoutGrid);
  updateView();

  return {
    focusWorkspace() {
      headingEl.focus();
    },
  };
}
