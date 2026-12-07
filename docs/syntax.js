/* Shared pure-DOM helpers, syntax highlighter, and dialog fallbacks (zero unsafe DOM sinks) */

export const DOMAIN_LABELS = {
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

const pluralRules = new Intl.PluralRules("en");
export function pluralize(count, singular, plural) {
  return `${count} ${pluralRules.select(count) === "one" ? singular : plural}`;
}

export function formatDomainLabel(slug) {
  return DOMAIN_LABELS[slug] || slug;
}

export function el(tag, className, content, attrs) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (typeof content === "string") node.textContent = content;
  else if (Array.isArray(content)) node.append(...content);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "type" || k === "id" || k === "href" || k === "target" || k === "rel" || k === "title" || k === "sandbox") {
        node[k] = v;
      } else {
        node.setAttribute(k, v);
      }
    }
  }
  return node;
}

export function createSvgIcon(paths, size = 14) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [k, v] of [
    ["width", size],
    ["height", size],
    ["viewBox", "0 0 24 24"],
    ["fill", "none"],
    ["aria-hidden", "true"],
  ]) {
    svg.setAttribute(k, String(v));
  }
  svg.classList.add("icon");
  for (const d of paths) {
    const p = document.createElementNS(ns, "path");
    for (const [k, v] of [
      ["d", d],
      ["stroke", "currentColor"],
      ["stroke-width", "1.8"],
      ["stroke-linecap", "round"],
      ["stroke-linejoin", "round"],
    ]) {
      p.setAttribute(k, v);
    }
    svg.appendChild(p);
  }
  return svg;
}

export function createStatusDot(cls) {
  return el("span", `status-dot ${cls}`, "", { "aria-hidden": "true" });
}

export function severityDotClass(sev) {
  return sev === "error" ? "dot-fail" : sev === "warning" ? "dot-warn" : "dot-note";
}

export function badgeClassForSeverity(sev) {
  return sev === "error" ? "badge-error" : sev === "warning" ? "badge-warning" : "badge-domain";
}

export const prefersReducedMotion = () =>
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const scrollBehavior = () => (prefersReducedMotion() ? "auto" : "smooth");

export function installDialogLightDismissFallback(dialogEl) {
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
    if (pressedOutside && e.target === dialogEl && outside(e)) {
      dialogEl.close("backdrop");
    }
    pressedOutside = false;
  });
}

export function inferLanguageFromPath(filePath) {
  const ext = ((filePath || "").toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1];
  return (
    {
      json: "json",
      yml: "yaml",
      yaml: "yaml",
      html: "html",
      htm: "html",
      xml: "html",
      sh: "sh",
      bash: "sh",
      cs: "cs",
    }[ext] || "ts"
  );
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

export function renderHighlightedCode(codeEl, source, langHint = "ts") {
  if (!codeEl) return;
  const text = typeof source === "string" ? source : "";
  if (!text) {
    codeEl.replaceChildren();
    return;
  }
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
  codeEl.replaceChildren(frag);
}
