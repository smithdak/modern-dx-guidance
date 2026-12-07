/* Interactive GA4 -> Google Ads & sGTM IP Readiness Studio (pure DOM construction) */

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

function formatSelectedLabels(options, set) {
  const active = options.filter((o) => set.has(o.id)).map((o) => o.label);
  return active.length ? active.join(", ") : "None selected";
}

function findLabel(options, id) {
  return options.find((o) => o.id === id)?.label || id;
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
        detail: "Neither linked GA4->Google Ads nor Firebase SDK is selected. Keep product links audited quarterly.",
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
      why: "Neither GA4 Admin nor sGTM offers a global checkbox to disable the Jan 11 or Feb 1, 2027 IP changes—only architectural controls enforce compliance.",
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
    "# GA4 -> Google Ads & sGTM IP Readiness Brief (2027 Deadlines)",
    "",
    `- **Risk Verdict:** ${evaluation.risk.level} — ${evaluation.risk.summary}`,
    `- **Client Regions:** ${formatSelectedLabels(REGIONS, st.regions)}`,
    `- **Google Stack:** ${formatSelectedLabels(STACK_OPTIONS, st.stack)}`,
    `- **Consent Setup:** ${findLabel(CONSENT_OPTIONS, st.consent)}`,
    `- **IAB TCF v2.2 Active:** ${st.tcf === "yes" ? "Yes (Feature 3 required)" : "No"}`,
    `- **Legal IP Posture:** ${findLabel(POSTURE_OPTIONS, st.posture)}`,
    "",
    "## Two Active 2027 Deadlines",
    "",
    `1. **Jan 11, 2027 — sGTM Per-Tag Full IP Default (${evaluation.janMilestone.badge})**: ${evaluation.janMilestone.action}`,
    `2. **Feb 1, 2027 — GA4 / Firebase -> Google Ads IP Flow (${evaluation.febMilestone.badge})**: ${evaluation.febMilestone.action}`,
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

export function initReadinessStudio({ container, onCopy, onOpenGuide, onOpenScanner, onNotify, renderHighlightedCode }) {
  if (!container) return;

  const st = {
    regions: new Set(["eea"]),
    stack: new Set(["ga4-ads", "sgtm"]),
    consent: "cmv2-advanced",
    tcf: "no",
    posture: "strict-truncation",
    blueprintTab: "sgtm",
    checked: new Set(),
  };

  function toggleSet(set, value) {
    if (set.has(value)) {
      if (set.size > 1 || set === st.stack) set.delete(value);
    } else {
      set.add(value);
    }
    render();
  }

  function buildControlRow(label, options, isSelected, onPick) {
    const pills = options.map((opt) => {
      const active = isSelected(opt.id);
      const btn = el("button", `pill-btn${active ? " active" : ""}`, opt.label, {
        type: "button",
        "aria-pressed": active ? "true" : "false",
      });
      btn.addEventListener("click", () => onPick(opt.id));
      return btn;
    });
    return el("div", "studio-control-row", [
      el("span", "builder-label", label),
      el("div", "pill-group", pills, { role: "group", "aria-label": label }),
    ]);
  }

  function render() {
    const evalData = evaluateReadiness(st);
    const totalTasks = evalData.checklist.reduce((acc, g) => acc + g.items.length, 0);
    const doneTasks = evalData.checklist.reduce(
      (acc, g) => acc + g.items.filter((i) => st.checked.has(i.id)).length,
      0,
    );

    const frag = document.createDocumentFragment();

    // 1. Header Row + Risk Verdict
    const verdictBadge = el("span", `badge ${evalData.risk.badgeClass}`, `Risk: ${evalData.risk.level}`);
    frag.appendChild(
      el("div", "panel-header-row", [
        el("div", "", [
          el("h2", "panel-heading", "GA4 → Google Ads & sGTM IP Readiness Studio"),
          el(
            "p",
            "panel-sub",
            "Assesses June 15, 2026 Google Signals deprecation, Aug 3, 2026 IAB TCF Feature 3 disclosure, Jan 11, 2027 sGTM per-tag full IP default, and Feb 1, 2027 GA4/Firebase → Google Ads IP flow.",
          ),
        ]),
        el("div", "studio-verdict", [verdictBadge]),
      ]),
    );

    // 2. 5 Plain-English Client Triage Controls
    frag.appendChild(
      el("div", "studio-controls", [
        buildControlRow("1. Client Regions", REGIONS, (id) => st.regions.has(id), (id) => toggleSet(st.regions, id)),
        buildControlRow("2. Google Stack", STACK_OPTIONS, (id) => st.stack.has(id), (id) => toggleSet(st.stack, id)),
        buildControlRow("3. Consent Setup", CONSENT_OPTIONS, (id) => st.consent === id, (id) => {
          st.consent = id;
          render();
        }),
        buildControlRow("4. IAB TCF v2.2 Active?", TCF_OPTIONS, (id) => st.tcf === id, (id) => {
          st.tcf = id;
          render();
        }),
        buildControlRow("5. Legal IP Posture", POSTURE_OPTIONS, (id) => st.posture === id, (id) => {
          st.posture = id;
          render();
        }),
      ]),
    );

    // Verdict Summary Note
    frag.appendChild(el("p", "studio-verdict-note", evalData.risk.summary));

    // 3. 2-Date Milestone Cards
    const buildMilestoneCard = (dateLabel, title, m) =>
      el("article", "studio-card", [
        el("div", "studio-card-head", [
          el("span", "studio-date", dateLabel),
          el("span", `badge ${m.badgeClass}`, m.badge),
        ]),
        el("h3", "studio-card-title", title),
        el("p", "studio-card-copy", m.detail),
        el("p", "studio-card-action", [el("strong", "", "Next action: "), document.createTextNode(m.action)]),
      ]);

    frag.appendChild(
      el("div", "studio-milestones", [
        buildMilestoneCard("Jan 11, 2027", "sGTM Per-Tag Full IP Default", evalData.janMilestone),
        buildMilestoneCard("Feb 1, 2027", "GA4 / Firebase → Google Ads IP Flow", evalData.febMilestone),
      ]),
    );

    // 4. Why This Is a Consent Issue (Dynamic Exposure List)
    frag.appendChild(
      el("section", "studio-section", [
        el("h3", "sub-heading", "Why this is a consent & architecture issue"),
        el(
          "ul",
          "studio-exposure-list",
          evalData.exposures.map((ex) =>
            el("li", "", [el("strong", "", `${ex.title}: `), document.createTextNode(ex.why)]),
          ),
        ),
      ]),
    );

    // 5. Role-by-Role Interactive Checklist
    const progressEl = el("span", "badge badge-mono", `${doneTasks}/${totalTasks} completed`);
    const roleGrid = el(
      "div",
      "studio-checklist-grid",
      evalData.checklist.map((group) =>
        el("div", "studio-role-group", [
          el("h4", "studio-role-title", group.role),
          el(
            "div",
            "studio-role-items",
            group.items.map((item) => {
              const cb = el("input", "", "", { type: "checkbox" });
              cb.checked = st.checked.has(item.id);
              cb.addEventListener("change", () => {
                if (cb.checked) st.checked.add(item.id);
                else st.checked.delete(item.id);
                render();
              });
              return el("label", "toggle-inline studio-check-item", [cb, el("span", "", item.text)]);
            }),
          ),
        ]),
      ),
    );
    frag.appendChild(
      el("section", "studio-section", [
        el("div", "studio-section-head", [el("h3", "sub-heading", "Role-by-role readiness checklist"), progressEl]),
        roleGrid,
      ]),
    );

    // 6. Tailored Implementation Blueprints
    const snippet = getBlueprintSnippet(st.blueprintTab, st);
    const segSwitch = el(
      "div",
      "segmented-switch",
      BLUEPRINT_TABS.map((t) => {
        const active = t.id === st.blueprintTab;
        const btn = el("button", `seg-btn${active ? " active" : ""}`, t.label, {
          type: "button",
          "aria-pressed": active ? "true" : "false",
        });
        btn.addEventListener("click", () => {
          st.blueprintTab = t.id;
          render();
        });
        return btn;
      }),
      { role: "group", "aria-label": "Implementation blueprints" },
    );

    const copySnippetBtn = el(
      "button",
      "btn btn-ghost btn-sm btn-copy",
      [
        el("span", "copy-state copy-state-idle", "Copy snippet"),
        el("span", "copy-state copy-state-done", "Copied", { "aria-hidden": "true" }),
      ],
      { type: "button" },
    );
    copySnippetBtn.addEventListener("click", () => void onCopy(snippet.code, copySnippetBtn, "Copied blueprint snippet"));

    const codeNode = el("code");
    renderHighlightedCode(codeNode, snippet.code, snippet.lang);

    frag.appendChild(
      el("section", "studio-section", [
        el("div", "studio-section-head", [el("h3", "sub-heading", "Tailored implementation blueprints"), segSwitch]),
        el("div", "drawer-code-wrap", [
          el("div", "pane-bar", [el("span", "pane-file", snippet.file), copySnippetBtn]),
          el("pre", "cmd-pre", [codeNode]),
        ]),
      ]),
    );

    // 7. Action & Export Bar
    const dlBtn = el("button", "btn btn-primary btn-sm", "Download Client Brief (.md)", { type: "button" });
    dlBtn.addEventListener("click", () => {
      downloadMarkdownBrief("ga4-ads-ip-readiness-brief.md", buildMarkdownBrief(st, evalData));
      onNotify?.("Downloaded ga4-ads-ip-readiness-brief.md");
    });

    const copyBriefBtn = el(
      "button",
      "btn btn-secondary btn-sm btn-copy",
      [
        el("span", "copy-state copy-state-idle", "Copy Client Brief"),
        el("span", "copy-state copy-state-done", "Copied", { "aria-hidden": "true" }),
      ],
      { type: "button" },
    );
    copyBriefBtn.addEventListener("click", () =>
      void onCopy(buildMarkdownBrief(st, evalData), copyBriefBtn, "Copied Client Brief (.md)"),
    );

    const scanBtn = el("button", "btn btn-secondary btn-sm", "Test in Live Scanner →", { type: "button" });
    scanBtn.addEventListener("click", () => onOpenScanner("ga4-ads-ip-consent-readiness"));

    const playbookBtn = el("button", "btn btn-ghost btn-sm", "Open Full Playbook", { type: "button" });
    playbookBtn.addEventListener("click", () => onOpenGuide("google-analytics-ads-ip-consent-governance", playbookBtn));

    frag.appendChild(el("div", "studio-actions", [dlBtn, copyBriefBtn, scanBtn, playbookBtn]));

    clearNode(container);
    container.appendChild(frag);
  }

  render();
}
