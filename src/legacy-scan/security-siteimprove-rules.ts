import type { LegacyFinding, ScanContext } from "./rules.ts";

export type FindingFactory = (
  ruleId: string,
  file: string,
  line: number,
  lines: string[],
  customSnippet?: string,
) => LegacyFinding;

export type ScanHit = { guideId: string; finding: LegacyFinding };

interface ParsedAttr {
  value: string;
  isDynamic: boolean;
}

interface ParsedTag {
  tagName: string;
  rawTagName: string;
  raw: string;
  startIndex: number;
  endIndex: number;
  line: number;
  selfClosing: boolean;
  attrs: Map<string, ParsedAttr>;
}

const SECURITY_GUIDE_ID = "frontend-security-and-csp";
const SITEIMPROVE_GUIDE_ID = "site-quality-links-and-seo-qa";

const EXEMPT_DYNAMIC_MARTECH_SCRIPTS = [
  "googletagmanager.com/gtag/js",
  "googletagmanager.com/gtm.js",
  "cdn.cookielaw.org",
  "consent.cookiebot.com",
  "cdn.optimizely.com",
  "cdn.segment.com",
] as const;

const EXEMPT_HTTP_HOSTS = /(?:^|\/\/)(?:localhost|127\.0\.0\.1|schema\.org|www\.schema\.org|w3\.org|www\.w3\.org)(?::|\/|$)/i;

type SemverTuple = [number, number, number];

interface VulnerablePkgRule {
  name: string;
  below?: SemverTuple;
  anyVersion?: boolean;
}

const VULNERABLE_PACKAGES: readonly VulnerablePkgRule[] = [
  { name: "lodash", below: [4, 17, 21] },
  { name: "axios", below: [1, 6, 0] },
  { name: "jsonwebtoken", below: [9, 0, 0] },
  { name: "minimist", below: [1, 2, 6] },
  { name: "semver", below: [7, 5, 2] },
  { name: "node-serialize", anyVersion: true },
  { name: "vm2", anyVersion: true },
  { name: "event-stream", anyVersion: true },
  { name: "request", anyVersion: true },
];

const VULNERABLE_PKG_MAP = new Map<string, VulnerablePkgRule>(
  VULNERABLE_PACKAGES.map((r) => [r.name, r]),
);

function compareSemver(a: SemverTuple, b: SemverTuple): number {
  for (let i = 0; i < 3; i++) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return 0;
}

function parsePartialSemver(raw: string): SemverTuple | null {
  const cleaned = raw.trim().replace(/^v/i, "").split(/[-+]/)[0];
  const m = /^(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?$/i.exec(cleaned);
  if (!m) return null;
  const maj = Number(m[1]);
  const min = m[2] && /^\d+$/.test(m[2]) ? Number(m[2]) : 0;
  const pat = m[3] && /^\d+$/.test(m[3]) ? Number(m[3]) : 0;
  return [maj, min, pat];
}

function branchMinVersion(branch: string): { min: SemverTuple | null; hasUpperBound: boolean } {
  const trimmed = branch.trim();
  if (!trimmed) {
    return { min: [0, 0, 0], hasUpperBound: false };
  }
  // Hyphen range: A - B
  const hyphenParts = trimmed.split(/\s+-\s+/);
  if (hyphenParts.length === 2) {
    const lo = parsePartialSemver(hyphenParts[0]);
    return { min: lo, hasUpperBound: true };
  }

  const tokens = trimmed.split(/\s+/);
  let minVer: SemverTuple | null = null;
  let hasUpperBound = false;

  for (let idx = 0; idx < tokens.length; idx++) {
    let tok = tokens[idx];
    // Handle space between operator and version like ">= 1.2.3"
    if (/^(?:>=|<=|>|<|=|\^|~)$/.test(tok) && idx + 1 < tokens.length) {
      tok += tokens[++idx];
    }

    if (tok === "*" || /^x$/i.test(tok)) {
      minVer = minVer ?? [0, 0, 0];
      continue;
    }

    if (tok.startsWith("<=") || tok.startsWith("<")) {
      hasUpperBound = true;
      if (!minVer) minVer = [0, 0, 0];
      continue;
    }

    if (tok.startsWith(">=")) {
      const v = parsePartialSemver(tok.slice(2));
      if (v && (!minVer || compareSemver(v, minVer) > 0)) {
        minVer = v;
      }
      continue;
    }

    if (tok.startsWith(">")) {
      const v = parsePartialSemver(tok.slice(1));
      if (v) {
        const nextPatch: SemverTuple = [v[0], v[1], v[2] + 1];
        if (!minVer || compareSemver(nextPatch, minVer) > 0) {
          minVer = nextPatch;
        }
      }
      continue;
    }

    if (tok.startsWith("^") || tok.startsWith("~")) {
      hasUpperBound = true;
      const v = parsePartialSemver(tok.slice(1));
      if (v && (!minVer || compareSemver(v, minVer) > 0)) {
        minVer = v;
      }
      continue;
    }

    const eqStripped = tok.startsWith("=") ? tok.slice(1) : tok;
    const v = parsePartialSemver(eqStripped);
    if (v) {
      hasUpperBound = true;
      if (!minVer || compareSemver(v, minVer) > 0) {
        minVer = v;
      }
    }
  }

  return { min: minVer, hasUpperBound };
}

function isRangePossiblyBelow(spec: string, threshold: SemverTuple): boolean {
  const branches = spec.split("||");
  for (const branch of branches) {
    const { min } = branchMinVersion(branch);
    if (!min || compareSemver(min, threshold) < 0) {
      return true;
    }
  }
  return false;
}

function hasUnboundedGteRange(spec: string): boolean {
  const branches = spec.split("||");
  for (const branch of branches) {
    const trimmed = branch.trim();
    if (!trimmed.includes(">=")) continue;
    const { hasUpperBound } = branchMinVersion(trimmed);
    if (!hasUpperBound) {
      return true;
    }
  }
  return false;
}

function splitTopLevelArgs(callBlock: string): string[] {
  const inner =
    callBlock.startsWith("(") && callBlock.endsWith(")")
      ? callBlock.slice(1, -1)
      : callBlock.startsWith("(")
        ? callBlock.slice(1)
        : callBlock;
  const args: string[] = [];
  let parenDepth = 0;
  let braceDepth = 0;
  let bracketDepth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let escaped = false;
  let start = 0;

  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '"') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === "`") inTemplate = false;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
    } else if (ch === '"') {
      inDouble = true;
    } else if (ch === "`") {
      inTemplate = true;
    } else if (ch === "(") {
      parenDepth++;
    } else if (ch === ")") {
      if (parenDepth > 0) parenDepth--;
    } else if (ch === "{") {
      braceDepth++;
    } else if (ch === "}") {
      if (braceDepth > 0) braceDepth--;
    } else if (ch === "[") {
      bracketDepth++;
    } else if (ch === "]") {
      if (bracketDepth > 0) bracketDepth--;
    } else if (
      ch === "," &&
      parenDepth === 0 &&
      braceDepth === 0 &&
      bracketDepth === 0
    ) {
      args.push(inner.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = inner.slice(start).trim();
  if (tail.length > 0) {
    args.push(tail);
  }
  return args;
}

function hasStringInterpolationOrConcat(expr: string): boolean {
  if (/`[^`]*\$\{[^}]+\}[^`]*`/.test(expr)) {
    return true;
  }
  if (/["'][^"']*["']\s*\+|\+\s*["'][^"']*["']/.test(expr)) {
    return true;
  }
  return false;
}

function findJsonKeyLine(lines: string[], keyName: string, sectionKey?: string): number {
  const escapedKey = keyName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const keyRegex = new RegExp(`"${escapedKey}"\\s*:`);
  let startIdx = 0;
  if (sectionKey) {
    const escapedSection = sectionKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const sectionRegex = new RegExp(`"${escapedSection}"\\s*:`);
    for (let i = 0; i < lines.length; i++) {
      if (sectionRegex.test(lines[i])) {
        startIdx = i;
        break;
      }
    }
  }
  for (let i = startIdx; i < lines.length; i++) {
    if (keyRegex.test(lines[i])) {
      return i + 1;
    }
  }
  for (let i = 0; i < lines.length; i++) {
    if (keyRegex.test(lines[i])) {
      return i + 1;
    }
  }
  return 1;
}

function lineNumberAtIndex(content: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < content.length; i++) {
    if (content.charCodeAt(i) === 10) {
      line++;
    }
  }
  return line;
}

function maskSpanPreservingNewlines(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    out += text.charCodeAt(i) === 10 ? "\n" : " ";
  }
  return out;
}

function maskCommentsPreservingLines(content: string): string {
  let masked = content.replace(/<!--[\s\S]*?-->/g, maskSpanPreservingNewlines);
  masked = masked.replace(/\{\/\*[\s\S]*?\*\/\}/g, maskSpanPreservingNewlines);
  masked = masked.replace(/(^|[\s{(;])(\/\*[\s\S]*?\*\/)/g, (_m, p1: string, p2: string) => {
    return p1 + maskSpanPreservingNewlines(p2);
  });
  masked = masked.replace(/^([ \t]*)\/\/.*$/gm, (_m, indent: string) => {
    return indent;
  });
  return masked;
}

function maskSvgDefsPreservingLines(content: string): string {
  return content.replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/gi, maskSpanPreservingNewlines);
}

function parseTagAttributes(attrText: string): Map<string, ParsedAttr> {
  const attrs = new Map<string, ParsedAttr>();
  const len = attrText.length;
  let i = 0;

  while (i < len) {
    while (i < len && /\s/.test(attrText[i])) {
      i++;
    }
    if (i >= len || attrText[i] === "/") {
      break;
    }

    if (attrText[i] === "{") {
      // JSX spread attribute {...props}
      let depth = 0;
      let inSingle = false;
      let inDouble = false;
      let inTemplate = false;
      let escaped = false;
      while (i < len) {
        const ch = attrText[i];
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (inSingle) {
          if (ch === "'") inSingle = false;
        } else if (inDouble) {
          if (ch === '"') inDouble = false;
        } else if (inTemplate) {
          if (ch === "`") inTemplate = false;
        } else if (ch === "'") {
          inSingle = true;
        } else if (ch === '"') {
          inDouble = true;
        } else if (ch === "`") {
          inTemplate = true;
        } else if (ch === "{") {
          depth++;
        } else if (ch === "}") {
          depth--;
          if (depth === 0) {
            i++;
            break;
          }
        }
        i++;
      }
      continue;
    }

    const nameStart = i;
    while (i < len && /[A-Za-z0-9_.:-]/.test(attrText[i])) {
      i++;
    }
    const rawName = attrText.slice(nameStart, i);
    if (!rawName) {
      i++;
      continue;
    }
    const name = rawName.toLowerCase();

    while (i < len && /\s/.test(attrText[i])) {
      i++;
    }

    if (i >= len || attrText[i] !== "=") {
      attrs.set(name, { value: "", isDynamic: false });
      continue;
    }
    i++; // skip '='

    while (i < len && /\s/.test(attrText[i])) {
      i++;
    }
    if (i >= len) {
      attrs.set(name, { value: "", isDynamic: false });
      break;
    }

    const quote = attrText[i];
    if (quote === '"' || quote === "'") {
      i++;
      const valStart = i;
      while (i < len && attrText[i] !== quote) {
        i++;
      }
      const value = attrText.slice(valStart, i);
      if (i < len && attrText[i] === quote) {
        i++;
      }
      attrs.set(name, { value, isDynamic: value.includes("${") });
    } else if (quote === "{") {
      const valStart = i;
      let depth = 0;
      let inSingle = false;
      let inDouble = false;
      let inTemplate = false;
      let escaped = false;
      while (i < len) {
        const ch = attrText[i];
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (inSingle) {
          if (ch === "'") inSingle = false;
        } else if (inDouble) {
          if (ch === '"') inDouble = false;
        } else if (inTemplate) {
          if (ch === "`") inTemplate = false;
        } else if (ch === "'") {
          inSingle = true;
        } else if (ch === '"') {
          inDouble = true;
        } else if (ch === "`") {
          inTemplate = true;
        } else if (ch === "{") {
          depth++;
        } else if (ch === "}") {
          depth--;
          if (depth === 0) {
            i++;
            break;
          }
        }
        i++;
      }
      const expr = attrText.slice(valStart, i);
      const literalMatch = /^\{\s*["']([^"']*)["']\s*\}$/.exec(expr);
      if (literalMatch) {
        attrs.set(name, { value: literalMatch[1], isDynamic: false });
      } else {
        attrs.set(name, { value: expr, isDynamic: true });
      }
    } else {
      const valStart = i;
      while (i < len && !/[\s/>]/.test(attrText[i])) {
        i++;
      }
      const value = attrText.slice(valStart, i);
      attrs.set(name, { value, isDynamic: false });
    }
  }

  return attrs;
}

function extractHtmlTags(content: string, tagFilter?: Set<string>): ParsedTag[] {
  const tags: ParsedTag[] = [];
  const len = content.length;

  for (let i = 0; i < len - 1; i++) {
    if (content[i] !== "<") {
      continue;
    }
    const nextChar = content[i + 1];
    if (!/[A-Za-z]/.test(nextChar)) {
      continue;
    }
    if (i > 0 && /[A-Za-z0-9_$]/.test(content[i - 1])) {
      continue;
    }

    let nameEnd = i + 1;
    while (nameEnd < len && /[A-Za-z0-9:-]/.test(content[nameEnd])) {
      nameEnd++;
    }
    if (nameEnd >= len || !/[\s/>]/.test(content[nameEnd])) {
      continue;
    }

    const rawTagName = content.slice(i + 1, nameEnd);
    const tagName = rawTagName.toLowerCase();
    if (tagFilter && !tagFilter.has(tagName)) {
      continue;
    }

    let j = nameEnd;
    let inSingle = false;
    let inDouble = false;
    let inTemplate = false;
    let braceDepth = 0;
    let escaped = false;
    const maxEnd = Math.min(len, i + 4096);
    let closedAt = -1;

    while (j < maxEnd) {
      const ch = content[j];
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (inSingle) {
        if (ch === "'") inSingle = false;
      } else if (inDouble) {
        if (ch === '"') inDouble = false;
      } else if (inTemplate) {
        if (ch === "`") inTemplate = false;
      } else if (ch === "'") {
        inSingle = true;
      } else if (ch === '"') {
        inDouble = true;
      } else if (ch === "`") {
        inTemplate = true;
      } else if (ch === "{") {
        braceDepth++;
      } else if (ch === "}") {
        if (braceDepth > 0) braceDepth--;
      } else if (ch === ">" && braceDepth === 0) {
        closedAt = j + 1;
        break;
      }
      j++;
    }

    if (closedAt === -1) {
      continue;
    }

    const raw = content.slice(i, closedAt);
    const inner = content.slice(nameEnd, closedAt - 1).trim();
    const selfClosing = inner.endsWith("/");
    const attrText = selfClosing ? inner.slice(0, -1).trim() : inner;

    tags.push({
      tagName,
      rawTagName,
      raw,
      startIndex: i,
      endIndex: closedAt,
      line: lineNumberAtIndex(content, i),
      selfClosing,
      attrs: parseTagAttributes(attrText),
    });

    i = closedAt - 1;
  }

  return tags;
}

function extractBalancedCallBlock(content: string, openParenIndex: number): string {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let escaped = false;
  const maxEnd = Math.min(content.length, openParenIndex + 2000);

  for (let i = openParenIndex; i < maxEnd; i++) {
    const ch = content[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '"') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === "`") inTemplate = false;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
    } else if (ch === '"') {
      inDouble = true;
    } else if (ch === "`") {
      inTemplate = true;
    } else if (ch === "(") {
      depth++;
    } else if (ch === ")") {
      depth--;
      if (depth === 0) {
        return content.slice(openParenIndex, i + 1);
      }
    }
  }
  return content.slice(openParenIndex, maxEnd);
}

function buildSecretPatterns(): {
  pemKey: RegExp;
  tokenPrefix: RegExp;
  clientEnvSecret: RegExp;
} {
  const pemKey = new RegExp(
    ["-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE", "KEY-----"].join(" "),
    "g",
  );
  const tokenAlt = [
    ["sk", "live_"].join("_") + "[0-9A-Za-z]{12,}",
    ["AK", "IA"].join("") + "[0-9A-Z]{16}",
    ["gh", "p_"].join("") + "[0-9A-Za-z]{16,}",
    ["xox", "[baprs]-"].join("") + "[0-9A-Za-z-]{10,}",
    ["AI", "za"].join("") + "[0-9A-Za-z_-]{16,}",
  ].join("|");
  const tokenPrefix = new RegExp(`(?:${tokenAlt})`, "g");
  const clientEnvSecret =
    /\b(?:NEXT_PUBLIC|VITE|REACT_APP)_[A-Z0-9_]*(?:_SECRET|_PRIVATE_KEY|_API_SECRET|_CLIENT_SECRET|_SERVICE_ROLE(?:_KEY)?)\b/g;

  return { pemKey, tokenPrefix, clientEnvSecret };
}

const SECRET_PATTERNS = buildSecretPatterns();

export function scanSecurityAndSiteimproveRules(
  relFile: string,
  normalized: string,
  lines: string[],
  _ctx: ScanContext,
  makeFinding: FindingFactory,
): ScanHit[] {
  const findings: ScanHit[] = [];
  const lowerFile = relFile.toLowerCase();
  const isMarkdown = /\.(?:md|mdx)$/i.test(lowerFile);
  const isJson = /\.json$/i.test(lowerFile);
  const masked = maskCommentsPreservingLines(normalized);

  const pushHit = (
    ruleId: string,
    guideId: string,
    line: number,
    dedupeSet: Set<number>,
    customSnippet?: string,
  ): void => {
    if (dedupeSet.has(line)) {
      return;
    }
    dedupeSet.add(line);
    findings.push({
      guideId,
      finding: makeFinding(ruleId, relFile, line, lines, customSnippet),
    });
  };

  // =========================================================================
  // Rule 34: sec-xss-unsafe-dom-sink
  // =========================================================================
  if (!isMarkdown && !isJson) {
    const xssLines = new Set<number>();
    const sanitizerGuard =
      /\b(?:DOMPurify\.sanitize|Sanitizer|trustedTypes|sanitizeHtml|escapeHtml|serializeJsonLd)\b/;

    const domSinkRegex =
      /\.(?:innerHTML|outerHTML)\s*(?:\+=|=(?!=))|\.insertAdjacentHTML\s*\(|\bdocument\.write(?:ln)?\s*\(/g;
    let m: RegExpExecArray | null;
    while ((m = domSinkRegex.exec(masked)) !== null) {
      const after = masked.slice(m.index, Math.min(masked.length, m.index + 240));
      const firstLineEnd = after.indexOf("\n");
      const sameStatement =
        firstLineEnd === -1 ? after : after.slice(0, Math.max(firstLineEnd, after.indexOf(";") + 1));

      if (
        /\.(?:innerHTML|outerHTML)\s*=\s*(?:""|''|``)\s*(?:;|$|\n)/.test(sameStatement) ||
        /\bdocument\.write(?:ln)?\s*\(\s*(?:""|''|``)\s*\)/.test(sameStatement) ||
        /\.insertAdjacentHTML\s*\([^,]+,\s*(?:""|''|``)\s*\)/.test(sameStatement)
      ) {
        continue;
      }

      const callScope = m[0].includes("(")
        ? extractBalancedCallBlock(masked, m.index + m[0].length - 1)
        : sameStatement;

      if (sanitizerGuard.test(callScope) || sanitizerGuard.test(sameStatement)) {
        continue;
      }

      pushHit(
        "sec-xss-unsafe-dom-sink",
        SECURITY_GUIDE_ID,
        lineNumberAtIndex(masked, m.index),
        xssLines,
      );
    }

    const reactSinkRegex = /\bdangerouslySetInnerHTML\s*=\s*\{\s*\{\s*__html\s*:/g;
    while ((m = reactSinkRegex.exec(masked)) !== null) {
      const lookback = masked.slice(Math.max(0, m.index - 280), m.index);
      const lastScriptOpen = lookback.lastIndexOf("<script");
      const lastClose = lookback.lastIndexOf(">");
      const inJsonLdScript =
        lastScriptOpen !== -1 &&
        lastScriptOpen > lastClose &&
        /type\s*=\s*["']application\/ld\+json["']/i.test(lookback.slice(lastScriptOpen));

      if (inJsonLdScript) {
        continue;
      }

      const after = masked.slice(m.index, Math.min(masked.length, m.index + 260));
      if (
        sanitizerGuard.test(after) ||
        /__html\s*:\s*(?:""|''|``)\s*\}/.test(after)
      ) {
        continue;
      }

      pushHit(
        "sec-xss-unsafe-dom-sink",
        SECURITY_GUIDE_ID,
        lineNumberAtIndex(masked, m.index),
        xssLines,
      );
    }
  }

  // =========================================================================
  // Rule 35: sec-eval-dynamic-code
  // =========================================================================
  if (!isMarkdown && !isJson && !/@csp-evaluated-sandbox\b/.test(normalized)) {
    const evalLines = new Set<number>();
    const evalRegex =
      /(?<![.\w$])(?:(?:window|globalThis)\.)?eval\s*\(|(?<![.\w$])new\s+Function\s*\(|(?<![.\w$])(?:window\.)?(?:setTimeout|setInterval)\s*\(\s*["'`]/g;
    let m: RegExpExecArray | null;
    while ((m = evalRegex.exec(masked)) !== null) {
      pushHit(
        "sec-eval-dynamic-code",
        SECURITY_GUIDE_ID,
        lineNumberAtIndex(masked, m.index),
        evalLines,
      );
    }
  }

  // =========================================================================
  // Rule 36: sec-hardcoded-secrets
  // =========================================================================
  const isEnvExample = /(?:^|\/)\.env\.(?:example|sample|template)$/i.test(lowerFile);
  if (!isEnvExample && !/@secret-scan-ignore\b/.test(normalized)) {
    const secretLines = new Set<number>();
    const placeholderLineGuard =
      /\b(?:example|placeholder|dummy|mock|changeme|replace_me)\b|your_|test_|x{4,}|<your[-_]/i;

    for (let idx = 0; idx < lines.length; idx++) {
      const lineText = lines[idx];
      if (/@secret-scan-ignore\b/.test(lineText) || placeholderLineGuard.test(lineText)) {
        continue;
      }
      SECRET_PATTERNS.pemKey.lastIndex = 0;
      SECRET_PATTERNS.tokenPrefix.lastIndex = 0;
      SECRET_PATTERNS.clientEnvSecret.lastIndex = 0;

      if (
        SECRET_PATTERNS.pemKey.test(lineText) ||
        SECRET_PATTERNS.tokenPrefix.test(lineText) ||
        (!isMarkdown && SECRET_PATTERNS.clientEnvSecret.test(lineText))
      ) {
        pushHit("sec-hardcoded-secrets", SECURITY_GUIDE_ID, idx + 1, secretLines);
      }
    }
  }

  // =========================================================================
  // Rule 37: sec-unsafe-url-or-open-redirect
  // =========================================================================
  if (!isMarkdown && !isJson) {
    const redirectLines = new Set<number>();
    let m: RegExpExecArray | null;

    const jsUriRegex = /\b(?:href|src|action)\s*=\s*(?:\{\s*)?["'`]\s*javascript:/gi;
    while ((m = jsUriRegex.exec(masked)) !== null) {
      pushHit(
        "sec-unsafe-url-or-open-redirect",
        SECURITY_GUIDE_ID,
        lineNumberAtIndex(masked, m.index),
        redirectLines,
      );
    }

    const untrustedSourcePattern =
      /\b(?:req\.query|req\.nextUrl\.searchParams|searchParams\.get|location\.search|new\s+URLSearchParams)\b/;
    const redirectValidationGuard =
      /\b(?:isAllowedRedirectUrl|ALLOWED_HOSTS)\b|\.origin\s*===|new\s+URL\s*\([^)]+\)\s*\.origin\b/;

    const taintedVars = new Set<string>();
    const taintedAssignRegex =
      /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*[^\n;]*(?:req\.query|req\.nextUrl\.searchParams|searchParams\.get|location\.search|new\s+URLSearchParams)\b/g;
    while ((m = taintedAssignRegex.exec(masked)) !== null) {
      taintedVars.add(m[1]);
    }

    const usesUntrustedInput = (expr: string): boolean => {
      if (untrustedSourcePattern.test(expr)) {
        return true;
      }
      for (const v of taintedVars) {
        if (new RegExp(`\\b${v}\\b`).test(expr)) {
          return true;
        }
      }
      return false;
    };

    const redirectCallRegex = /\b(?:res|reply|NextResponse|Response)\s*\.redirect\s*\(/g;
    while ((m = redirectCallRegex.exec(masked)) !== null) {
      const openParen = masked.indexOf("(", m.index);
      const callBlock = extractBalancedCallBlock(masked, openParen);
      const nearby = masked.slice(
        Math.max(0, m.index - 450),
        Math.min(masked.length, m.index + callBlock.length + 250),
      );
      if (redirectValidationGuard.test(nearby)) {
        continue;
      }
      if (/^\(\s*["']\/(?!\/)/.test(callBlock)) {
        continue;
      }
      if (usesUntrustedInput(callBlock)) {
        pushHit(
          "sec-unsafe-url-or-open-redirect",
          SECURITY_GUIDE_ID,
          lineNumberAtIndex(masked, m.index),
          redirectLines,
        );
      }
    }

    const locationAssignRegex =
      /\b(?:window\.)?location(?:\.href)?\s*=(?!=)\s*([^;\n]+)|\b(?:window\.)?location\.(?:replace|assign)\s*\(/g;
    while ((m = locationAssignRegex.exec(masked)) !== null) {
      const expr = m[1]
        ? m[1]
        : extractBalancedCallBlock(masked, masked.indexOf("(", m.index));
      const nearby = masked.slice(
        Math.max(0, m.index - 450),
        Math.min(masked.length, m.index + expr.length + 250),
      );
      if (redirectValidationGuard.test(nearby)) {
        continue;
      }
      if (/^\s*["']\/(?!\/)/.test(expr)) {
        continue;
      }
      if (usesUntrustedInput(expr)) {
        pushHit(
          "sec-unsafe-url-or-open-redirect",
          SECURITY_GUIDE_ID,
          lineNumberAtIndex(masked, m.index),
          redirectLines,
        );
      }
    }
  }

  // =========================================================================
  // Rules 38, 40, 41, 42, 44 — Tag-based Security & Siteimprove Checks
  // =========================================================================
  const tagSet = new Set<string>([
    "a",
    "script",
    "iframe",
    "link",
    "html",
    "head",
    "body",
    "title",
    "meta",
    "h1",
    "img",
    "image",
    "video",
    "form",
  ]);
  const parsedTags = isMarkdown || isJson ? [] : extractHtmlTags(masked, tagSet);

  // Rule 38: sec-external-link-or-subresource
  if (!isMarkdown && !isJson) {
    const extSecLines = new Set<number>();
    const hasDynamicScriptMarker = /@dynamic-third-party-script\b/.test(normalized);

    for (const tag of parsedTags) {
      if (tag.tagName === "a") {
        const target = tag.attrs.get("target");
        if (target && !target.isDynamic && target.value.toLowerCase() === "_blank") {
          const rel = tag.attrs.get("rel");
          const relVal = rel && !rel.isDynamic ? rel.value.toLowerCase() : "";
          const hasNoopenerOrNoreferrer =
            /\bnoopener\b|\bnoreferrer\b/.test(relVal);
          if (!rel || (!rel.isDynamic && !hasNoopenerOrNoreferrer)) {
            pushHit("sec-external-link-or-subresource", SECURITY_GUIDE_ID, tag.line, extSecLines);
          }
        }
      } else if (tag.tagName === "script") {
        const src = tag.attrs.get("src");
        if (src && !src.isDynamic) {
          const srcVal = src.value.trim();
          if (/^http:\/\//i.test(srcVal)) {
            if (!EXEMPT_HTTP_HOSTS.test(srcVal)) {
              pushHit("sec-external-link-or-subresource", SECURITY_GUIDE_ID, tag.line, extSecLines);
            }
          } else if (/^(?:https:)?\/\//i.test(srcVal)) {
            const hasIntegrity = tag.attrs.has("integrity");
            const isExemptMartech = EXEMPT_DYNAMIC_MARTECH_SCRIPTS.some((host) =>
              srcVal.toLowerCase().includes(host),
            );
            const nearbyContext = normalized.slice(
              Math.max(0, tag.startIndex - 160),
              tag.endIndex,
            );
            if (
              !hasIntegrity &&
              !isExemptMartech &&
              !hasDynamicScriptMarker &&
              !/@dynamic-third-party-script\b/.test(nearbyContext)
            ) {
              pushHit("sec-external-link-or-subresource", SECURITY_GUIDE_ID, tag.line, extSecLines);
            }
          }
        }
      } else if (tag.tagName === "iframe") {
        const src = tag.attrs.get("src");
        if (src && !src.isDynamic && /^http:\/\//i.test(src.value.trim())) {
          if (!EXEMPT_HTTP_HOSTS.test(src.value.trim())) {
            pushHit("sec-external-link-or-subresource", SECURITY_GUIDE_ID, tag.line, extSecLines);
          }
        }
      } else if (tag.tagName === "link") {
        const href = tag.attrs.get("href");
        if (href && !href.isDynamic && /^http:\/\//i.test(href.value.trim())) {
          if (!EXEMPT_HTTP_HOSTS.test(href.value.trim())) {
            pushHit("sec-external-link-or-subresource", SECURITY_GUIDE_ID, tag.line, extSecLines);
          }
        }
      }
    }
  }

  // =========================================================================
  // Rule 39: sec-cors-tls-or-csp-weakness
  // =========================================================================
  if (!isMarkdown && !isJson) {
    const corsTlsCspLines = new Set<number>();
    const devGuardRegex =
      /NODE_ENV\s*[!=]==?\s*["']development["']|NODE_ENV\s*!==\s*["']production["']|\bisLocalDev\b/;
    let m: RegExpExecArray | null;

    // TLS verification disabled
    const tlsRegex =
      /\brejectUnauthorized\s*:\s*false\b|\bNODE_TLS_REJECT_UNAUTHORIZED\s*=\s*["']?0["']?/g;
    while ((m = tlsRegex.exec(masked)) !== null) {
      const nearby = masked.slice(
        Math.max(0, m.index - 300),
        Math.min(masked.length, m.index + 200),
      );
      if (devGuardRegex.test(nearby)) {
        continue;
      }
      pushHit(
        "sec-cors-tls-or-csp-weakness",
        SECURITY_GUIDE_ID,
        lineNumberAtIndex(masked, m.index),
        corsTlsCspLines,
      );
    }

    // Wildcard CORS + credentials: true
    const credRegex =
      /Access-Control-Allow-Credentials["']?\s*[:,]\s*["']?true\b|\bcredentials\s*:\s*true\b/gi;
    while ((m = credRegex.exec(masked)) !== null) {
      const nearby = masked.slice(
        Math.max(0, m.index - 500),
        Math.min(masked.length, m.index + 500),
      );
      if (devGuardRegex.test(nearby)) {
        continue;
      }
      const hasWildcardOrigin =
        /Access-Control-Allow-Origin["']?\s*[:,]\s*["']\*["']|\borigin\s*:\s*["']\*["']/i.test(
          nearby,
        );
      if (hasWildcardOrigin) {
        pushHit(
          "sec-cors-tls-or-csp-weakness",
          SECURITY_GUIDE_ID,
          lineNumberAtIndex(masked, m.index),
          corsTlsCspLines,
        );
      }
    }

    // Unsafe CSP script-src without nonce / strict-dynamic
    const cspScriptSrcRegex = /\bscript-src\b([^\n;]*)/gi;
    while ((m = cspScriptSrcRegex.exec(masked)) !== null) {
      const directive = m[1] ?? "";
      if (!/'unsafe-inline'|'unsafe-eval'|\\'unsafe-inline\\'|\\'unsafe-eval\\'/i.test(directive)) {
        continue;
      }
      if (/'nonce-|'strict-dynamic'|\\'nonce-|\\'strict-dynamic\\'/i.test(directive)) {
        continue;
      }
      const nearby = masked.slice(
        Math.max(0, m.index - 250),
        Math.min(masked.length, m.index + m[0].length + 150),
      );
      if (devGuardRegex.test(nearby)) {
        continue;
      }
      pushHit(
        "sec-cors-tls-or-csp-weakness",
        SECURITY_GUIDE_ID,
        lineNumberAtIndex(masked, m.index),
        corsTlsCspLines,
      );
    }
  }

  // =========================================================================
  // Rule 40: seo-missing-meta-basics
  // =========================================================================
  const hasPartialOrFrameworkMeta =
    /@partial-html-template\b|\bgenerateMetadata\b|<Head[\s>]|<svelte:head[\s>]/.test(
      normalized,
    );
  const htmlTags = parsedTags.filter((t) => t.tagName === "html");
  const headTags = parsedTags.filter((t) => t.tagName === "head");
  const isFullHtmlDoc = htmlTags.length > 0 && headTags.length > 0;

  if (!isMarkdown && !isJson && isFullHtmlDoc && !hasPartialOrFrameworkMeta) {
    const metaLines = new Set<number>();
    const headLine = headTags[0].line;

    // 1. <title> check
    const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(masked);
    if (!titleMatch) {
      pushHit("seo-missing-meta-basics", SITEIMPROVE_GUIDE_ID, headLine, metaLines);
    } else if (titleMatch[1].replace(/<[^>]+>/g, "").trim().length === 0) {
      pushHit(
        "seo-missing-meta-basics",
        SITEIMPROVE_GUIDE_ID,
        lineNumberAtIndex(masked, titleMatch.index),
        metaLines,
      );
    }

    // 2. <meta name="description"> check
    const descMeta = parsedTags.find(
      (t) =>
        t.tagName === "meta" &&
        t.attrs.get("name")?.value.toLowerCase() === "description",
    );
    if (!descMeta) {
      pushHit("seo-missing-meta-basics", SITEIMPROVE_GUIDE_ID, headLine, metaLines);
    } else {
      const contentAttr = descMeta.attrs.get("content");
      if (!contentAttr || (!contentAttr.isDynamic && contentAttr.value.trim().length === 0)) {
        pushHit("seo-missing-meta-basics", SITEIMPROVE_GUIDE_ID, descMeta.line, metaLines);
      }
    }

    // 3. <body> <h1> count check (must be exactly 1)
    const bodyTags = parsedTags.filter((t) => t.tagName === "body");
    if (bodyTags.length > 0) {
      const h1Tags = parsedTags.filter((t) => t.tagName === "h1");
      if (h1Tags.length === 0) {
        pushHit("seo-missing-meta-basics", SITEIMPROVE_GUIDE_ID, bodyTags[0].line, metaLines);
      } else if (h1Tags.length > 1) {
        pushHit("seo-missing-meta-basics", SITEIMPROVE_GUIDE_ID, h1Tags[1].line, metaLines);
      }
    }
  }

  // =========================================================================
  // Rule 41: seo-canonical-or-noindex-risk
  // =========================================================================
  if (!isMarkdown && !isJson) {
    const seoCanonLines = new Set<number>();
    const noindexGuardRegex =
      /\b(?:preview|staging|nonProd|VERCEL_ENV|IS_PREVIEW|noindex-intentional)\b/i;

    if (isFullHtmlDoc && !hasPartialOrFrameworkMeta) {
      const hasCanonical = parsedTags.some(
        (t) =>
          t.tagName === "link" &&
          /\bcanonical\b/i.test(t.attrs.get("rel")?.value ?? ""),
      );
      if (!hasCanonical) {
        pushHit(
          "seo-canonical-or-noindex-risk",
          SITEIMPROVE_GUIDE_ID,
          headTags[0].line,
          seoCanonLines,
        );
      }
    }

    for (const tag of parsedTags) {
      if (tag.tagName === "meta") {
        const nameVal = tag.attrs.get("name")?.value.toLowerCase() ?? "";
        const contentVal = tag.attrs.get("content")?.value ?? "";
        if ((nameVal === "robots" || nameVal === "googlebot") && /\bnoindex\b/i.test(contentVal)) {
          const nearby = normalized.slice(
            Math.max(0, tag.startIndex - 300),
            Math.min(normalized.length, tag.endIndex + 200),
          );
          if (!noindexGuardRegex.test(nearby) && !/noindex-intentional/i.test(normalized)) {
            pushHit("seo-canonical-or-noindex-risk", SITEIMPROVE_GUIDE_ID, tag.line, seoCanonLines);
          }
        }
      }
    }

    const xRobotsRegex = /X-Robots-Tag["']?\s*[:,]\s*["']?[^"'\n;]*\bnoindex\b/gi;
    let m: RegExpExecArray | null;
    while ((m = xRobotsRegex.exec(masked)) !== null) {
      const nearby = normalized.slice(
        Math.max(0, m.index - 350),
        Math.min(normalized.length, m.index + 250),
      );
      if (!noindexGuardRegex.test(nearby) && !/noindex-intentional/i.test(normalized)) {
        pushHit(
          "seo-canonical-or-noindex-risk",
          SITEIMPROVE_GUIDE_ID,
          lineNumberAtIndex(masked, m.index),
          seoCanonLines,
        );
      }
    }
  }

  // =========================================================================
  // Rule 42: qa-broken-or-empty-links
  // =========================================================================
  if (!isMarkdown && !isJson) {
    const linkLines = new Set<number>();
    const hasLocalhostDevOk = /\blocalhost-dev-ok\b/.test(normalized);

    for (const tag of parsedTags) {
      if (tag.tagName === "a") {
        const href = tag.attrs.get("href");
        const role = tag.attrs.get("role");
        const isRoleButton =
          role !== undefined && !role.isDynamic && role.value.toLowerCase() === "button";

        if (href && !href.isDynamic) {
          const hrefVal = href.value.trim();
          if (hrefVal === "#" || hrefVal === "") {
            if (!isRoleButton) {
              pushHit("qa-broken-or-empty-links", SITEIMPROVE_GUIDE_ID, tag.line, linkLines);
            }
          } else if (/^javascript:\s*void\s*\(\s*0\s*\)\s*;?$/i.test(hrefVal)) {
            pushHit("qa-broken-or-empty-links", SITEIMPROVE_GUIDE_ID, tag.line, linkLines);
          } else if (/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/i.test(hrefVal)) {
            const nearby = masked.slice(
              Math.max(0, tag.startIndex - 120),
              tag.endIndex,
            );
            if (!hasLocalhostDevOk && !/\b(?:process\.env|import\.meta\.env)\b/.test(nearby)) {
              pushHit("qa-broken-or-empty-links", SITEIMPROVE_GUIDE_ID, tag.line, linkLines);
            }
          }
        }

        // Empty <a>...</a> check (no accessible name / child text)
        const hasAccessibleAttr =
          tag.attrs.has("aria-label") ||
          tag.attrs.has("aria-labelledby") ||
          tag.attrs.has("title");
        if (!tag.selfClosing && !hasAccessibleAttr) {
          const rest = masked.slice(tag.endIndex, Math.min(masked.length, tag.endIndex + 1024));
          const closeIdx = rest.search(/<\/a\s*>/i);
          if (closeIdx !== -1) {
            const inner = rest.slice(0, closeIdx);
            const hasNestedAnchor = /<a[\s>]/i.test(inner);
            if (!hasNestedAnchor) {
              const hasDynamicChild = /\{[^}]+\}/.test(inner);
              const hasImgWithAlt = /<img\b[^>]*\balt\s*=\s*(?:\{[^}]+\}|["'][^"']+["'])/i.test(inner);
              const hasSvgTitle = /<svg\b[\s\S]*?<title\b[^>]*>[^<]+<\/title>/i.test(inner);
              const hasText = inner.replace(/<[^>]+>/g, "").trim().length > 0;
              if (!hasDynamicChild && !hasImgWithAlt && !hasSvgTitle && !hasText) {
                pushHit("qa-broken-or-empty-links", SITEIMPROVE_GUIDE_ID, tag.line, linkLines);
              }
            }
          }
        }
      } else {
        for (const attrName of ["href", "src", "action"] as const) {
          const attr = tag.attrs.get(attrName);
          if (
            attr &&
            !attr.isDynamic &&
            /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/i.test(attr.value.trim())
          ) {
            const nearby = masked.slice(
              Math.max(0, tag.startIndex - 120),
              tag.endIndex,
            );
            if (!hasLocalhostDevOk && !/\b(?:process\.env|import\.meta\.env)\b/.test(nearby)) {
              pushHit("qa-broken-or-empty-links", SITEIMPROVE_GUIDE_ID, tag.line, linkLines);
            }
          }
        }
      }
    }
  }

  // =========================================================================
  // Rule 43: qa-placeholder-or-todo-content
  // =========================================================================
  if (!isMarkdown && !isJson && !/@placeholder-exempt\b/.test(normalized)) {
    const placeholderLines = new Set<number>();
    let m: RegExpExecArray | null;

    const phraseRegex =
      /\b(?:lorem\s+ipsum|coming\s+soon\s+placeholder|insert\s+(?:copy|title|image)\s+here)\b/gi;
    while ((m = phraseRegex.exec(masked)) !== null) {
      pushHit(
        "qa-placeholder-or-todo-content",
        SITEIMPROVE_GUIDE_ID,
        lineNumberAtIndex(masked, m.index),
        placeholderLines,
      );
    }

    const visibleTodoRegex = />([^<{};]{0,240}\b(?:TODO|FIXME|TBD):[^<{};]{0,240})</g;
    while ((m = visibleTodoRegex.exec(masked)) !== null) {
      pushHit(
        "qa-placeholder-or-todo-content",
        SITEIMPROVE_GUIDE_ID,
        lineNumberAtIndex(masked, m.index + 1),
        placeholderLines,
      );
    }
  }

  // =========================================================================
  // Rule 44: qa-image-dimensions-or-broken-src
  // =========================================================================
  if (!isMarkdown && !isJson) {
    const mediaLines = new Set<number>();

    for (const tag of parsedTags) {
      if (tag.tagName === "img" || tag.rawTagName === "Image") {
        const src = tag.attrs.get("src");
        if (src && !src.isDynamic) {
          const srcVal = src.value.trim();
          if (srcVal === "" || srcVal === "#") {
            pushHit("qa-image-dimensions-or-broken-src", SITEIMPROVE_GUIDE_ID, tag.line, mediaLines);
            continue;
          }
        }

        const isNextFill = tag.rawTagName === "Image" && tag.attrs.has("fill");
        const isClsManaged = tag.attrs.has("data-cls-managed");
        const styleVal = tag.attrs.get("style")?.value ?? "";
        const hasStyleDimensions =
          /\baspect-?ratio\b/i.test(styleVal) ||
          (/\bwidth\s*:/i.test(styleVal) && /\bheight\s*:/i.test(styleVal));

        if (!isNextFill && !isClsManaged && !hasStyleDimensions) {
          const hasWidth = tag.attrs.has("width");
          const hasHeight = tag.attrs.has("height");
          if (!hasWidth || !hasHeight) {
            pushHit("qa-image-dimensions-or-broken-src", SITEIMPROVE_GUIDE_ID, tag.line, mediaLines);
          }
        }
      } else if (tag.tagName === "video") {
        if (tag.attrs.has("autoplay") && !tag.attrs.has("muted")) {
          pushHit("qa-image-dimensions-or-broken-src", SITEIMPROVE_GUIDE_ID, tag.line, mediaLines);
        }
      }
    }
  }

  // =========================================================================
  // Rule 45: qa-duplicate-dom-ids
  // =========================================================================
  if (!isMarkdown && !isJson) {
    const dupIdLines = new Set<number>();
    const maskedNoDefs = maskSvgDefsPreservingLines(masked);
    const allTags = extractHtmlTags(maskedNoDefs);
    const seenIds = new Map<string, number>();

    for (const tag of allTags) {
      const idAttr = tag.attrs.get("id");
      if (!idAttr || idAttr.isDynamic) {
        continue;
      }
      const idVal = idAttr.value.trim();
      if (!idVal) {
        continue;
      }
      if (seenIds.has(idVal)) {
        pushHit("qa-duplicate-dom-ids", SITEIMPROVE_GUIDE_ID, tag.line, dupIdLines);
      } else {
        seenIds.set(idVal, tag.line);
      }
    }
  }

  // =========================================================================
  // Shared untrusted-input variable tracking for Rules 46–47
  // =========================================================================
  const untrustedRequestPattern =
    /\b(?:req\.query|req\.params|req\.body|request\.query|request\.params|request\.body|req\.nextUrl\.searchParams|searchParams\.get|new\s+URLSearchParams)\b/;
  const taintedInputVars = new Set<string>();
  const pathSafeWrapperPattern = /\b(?:path\.(?:posix\.)?basename|isSafePath|resolveSafePath|isAllowedUrl|isAllowedRedirectUrl)\s*\(/;

  if (!isMarkdown && !isJson) {
    let tm: RegExpExecArray | null;
    const assignRegex =
      /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*([^\n;]+)/g;
    while ((tm = assignRegex.exec(masked)) !== null) {
      const varName = tm[1];
      const rhs = tm[2];
      if (untrustedRequestPattern.test(rhs) && !pathSafeWrapperPattern.test(rhs)) {
        taintedInputVars.add(varName);
      }
    }

    const destructureRegex =
      /\b(?:const|let|var)\s*\{([^}]+)\}\s*=\s*(?:req|request)\.(?:query|params|body)\b/g;
    while ((tm = destructureRegex.exec(masked)) !== null) {
      const parts = tm[1].split(",");
      for (const part of parts) {
        const cleaned = part.trim().split("=")[0].trim();
        const aliasSplit = cleaned.split(":");
        const localName = (aliasSplit[1] ?? aliasSplit[0]).trim();
        if (/^[A-Za-z_$][\w$]*$/.test(localName)) {
          taintedInputVars.add(localName);
        }
      }
    }
  }

  const usesUntrustedInputExpr = (expr: string): boolean => {
    if (untrustedRequestPattern.test(expr)) {
      return true;
    }
    for (const v of taintedInputVars) {
      if (new RegExp(`\\b${v}\\b`).test(expr)) {
        return true;
      }
    }
    return false;
  };

  // =========================================================================
  // Rule 46: sec-command-or-sql-injection
  // =========================================================================
  if (!isMarkdown && !isJson && !/@injection-safe-checked\b/.test(normalized)) {
    const injLines = new Set<number>();
    const dynamicStringVars = new Set<string>();
    const sqlStringVars = new Set<string>();
    const sqlKeywordPattern = /\b(?:SELECT|INSERT|UPDATE|DELETE|FROM|WHERE|DROP|ALTER|INTO|VALUES)\b/i;
    const taggedSqlPattern = /(?:\bPrisma\.sql|(?<![.\w$])sql)\s*`/;

    let m: RegExpExecArray | null;
    const strVarRegex = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*([^\n;]+)/g;
    while ((m = strVarRegex.exec(masked)) !== null) {
      const varName = m[1];
      const rhs = m[2];
      if (!taggedSqlPattern.test(rhs) && hasStringInterpolationOrConcat(rhs)) {
        dynamicStringVars.add(varName);
        if (sqlKeywordPattern.test(rhs)) {
          sqlStringVars.add(varName);
        }
      }
    }

    // 1. exec / execSync with interpolation or concatenation
    const execRegex = /(?:^|[^\w$.])(?:(?:child_process|childProcess|cp)\.)?(?:exec|execSync)\s*\(/g;
    while ((m = execRegex.exec(masked)) !== null) {
      const openParen = masked.indexOf("(", m.index);
      const callBlock = extractBalancedCallBlock(masked, openParen);
      const args = splitTopLevelArgs(callBlock);
      const cmdArg = args[0] ?? "";
      const isDynamicVar = /^[A-Za-z_$][\w$]*$/.test(cmdArg) && dynamicStringVars.has(cmdArg);
      if (hasStringInterpolationOrConcat(cmdArg) || isDynamicVar) {
        pushHit(
          "sec-command-or-sql-injection",
          SECURITY_GUIDE_ID,
          lineNumberAtIndex(masked, m.index),
          injLines,
        );
      }
    }

    // 2. spawn / spawnSync with shell: true + dynamic/interpolated command or args
    const spawnRegex = /(?:^|[^\w$.])(?:(?:child_process|childProcess|cp)\.)?(?:spawn|spawnSync)\s*\(/g;
    while ((m = spawnRegex.exec(masked)) !== null) {
      const openParen = masked.indexOf("(", m.index);
      const callBlock = extractBalancedCallBlock(masked, openParen);
      const args = splitTopLevelArgs(callBlock);
      const opts = args[2] ?? args[1] ?? "";
      if (!/\bshell\s*:\s*true\b/.test(opts)) {
        continue;
      }
      const cmdPart = args[0] ?? "";
      const argPart = args[1] ?? "";
      const cmdDynamic =
        hasStringInterpolationOrConcat(cmdPart) ||
        (/^[A-Za-z_$][\w$]*$/.test(cmdPart) &&
          (dynamicStringVars.has(cmdPart) || taintedInputVars.has(cmdPart)));
      const argsDynamic =
        hasStringInterpolationOrConcat(argPart) || usesUntrustedInputExpr(argPart);
      if (cmdDynamic || argsDynamic) {
        pushHit(
          "sec-command-or-sql-injection",
          SECURITY_GUIDE_ID,
          lineNumberAtIndex(masked, m.index),
          injLines,
        );
      }
    }

    // 3. Prisma .$queryRawUnsafe / .$executeRawUnsafe
    const prismaUnsafeRegex = /\.\$(?:query|execute)RawUnsafe\s*\(/g;
    while ((m = prismaUnsafeRegex.exec(masked)) !== null) {
      const openParen = masked.indexOf("(", m.index);
      const callBlock = extractBalancedCallBlock(masked, openParen);
      const args = splitTopLevelArgs(callBlock);
      const q = args[0] ?? "";
      const isStaticLiteral = /^["'`][^$`]*["'`]$/.test(q) && !q.includes("${");
      const isParameterized =
        args.length >= 2 && /(?:\$\d+|\?)/.test(q) && !hasStringInterpolationOrConcat(q);
      if (!isStaticLiteral && !isParameterized) {
        pushHit(
          "sec-command-or-sql-injection",
          SECURITY_GUIDE_ID,
          lineNumberAtIndex(masked, m.index),
          injLines,
        );
      }
    }

    // 4. .query(...) / .execute(...) with raw SQL interpolation/concatenation
    const sqlQueryRegex = /\.(?:query|execute)\s*\(/g;
    while ((m = sqlQueryRegex.exec(masked)) !== null) {
      const openParen = masked.indexOf("(", m.index);
      const callBlock = extractBalancedCallBlock(masked, openParen);
      const args = splitTopLevelArgs(callBlock);
      const q = args[0] ?? "";
      if (taggedSqlPattern.test(q)) {
        continue;
      }
      const isInterpolatedSql =
        hasStringInterpolationOrConcat(q) && sqlKeywordPattern.test(q);
      const isDynamicSqlVar =
        /^[A-Za-z_$][\w$]*$/.test(q) && sqlStringVars.has(q);
      if (isInterpolatedSql || isDynamicSqlVar) {
        pushHit(
          "sec-command-or-sql-injection",
          SECURITY_GUIDE_ID,
          lineNumberAtIndex(masked, m.index),
          injLines,
        );
      }
    }

    // 5. MongoDB $where operator
    const whereRegex = /(?:^|[{,\s])["']?\$where["']?\s*:/g;
    while ((m = whereRegex.exec(masked)) !== null) {
      pushHit(
        "sec-command-or-sql-injection",
        SECURITY_GUIDE_ID,
        lineNumberAtIndex(masked, m.index),
        injLines,
      );
    }
  }

  // =========================================================================
  // Rule 47: sec-path-traversal-or-ssrf
  // =========================================================================
  if (!isMarkdown && !isJson) {
    const traversalSsrfLines = new Set<number>();
    const pathContainmentGuard =
      /\b(?:startsWith|isSafePath|resolveSafePath)\s*\(|\bpath\.(?:posix\.)?basename\s*\(|@path-traversal-safe\b/;
    const ssrfAllowlistGuard =
      /\b(?:isAllowedUrl|ALLOWED_HOSTS|allowedHosts)\b|\.(?:hostname|origin)\s*[!=]==|@ssrf-safe\b/;

    let m: RegExpExecArray | null;

    // 1. Path traversal via fs.* / path.join / path.resolve
    const fsPathRegex =
      /\b(?:fs\.(?:readFile|readFileSync|writeFile|writeFileSync|createReadStream|createWriteStream|unlink|unlinkSync|rm|rmSync|readdir|readdirSync|stat|statSync|access|open|copyFile)|fs\.promises\.(?:readFile|writeFile|unlink|rm|readdir|stat|access|open|copyFile)|path\.(?:join|resolve))\s*\(/g;
    while ((m = fsPathRegex.exec(masked)) !== null) {
      const openParen = masked.indexOf("(", m.index);
      const callBlock = extractBalancedCallBlock(masked, openParen);
      if (!usesUntrustedInputExpr(callBlock)) {
        continue;
      }
      const nearby = masked.slice(
        Math.max(0, m.index - 450),
        Math.min(masked.length, openParen + callBlock.length + 300),
      );
      if (pathContainmentGuard.test(nearby)) {
        continue;
      }
      pushHit(
        "sec-path-traversal-or-ssrf",
        SECURITY_GUIDE_ID,
        lineNumberAtIndex(masked, m.index),
        traversalSsrfLines,
      );
    }

    // 2. SSRF via fetch / axios / http.request
    const outboundRegex =
      /(?<![.\w$])(?:fetch|axios(?:\.(?:get|post|put|patch|delete|head|request))?|https?\.(?:request|get))\s*\(/g;
    while ((m = outboundRegex.exec(masked)) !== null) {
      const openParen = masked.indexOf("(", m.index);
      const callBlock = extractBalancedCallBlock(masked, openParen);
      const args = splitTopLevelArgs(callBlock);
      const targetArg = args[0] ?? "";
      // Ignore static string literals and relative paths like `/api/${id}`
      if (/^(?:["'][^"']*["']|`\/[^`]*`|["']\/[^"']*["']\s*\+)/.test(targetArg)) {
        continue;
      }
      if (!usesUntrustedInputExpr(targetArg)) {
        continue;
      }
      const nearby = masked.slice(
        Math.max(0, m.index - 450),
        Math.min(masked.length, openParen + callBlock.length + 300),
      );
      if (ssrfAllowlistGuard.test(nearby)) {
        continue;
      }
      pushHit(
        "sec-path-traversal-or-ssrf",
        SECURITY_GUIDE_ID,
        lineNumberAtIndex(masked, m.index),
        traversalSsrfLines,
      );
    }
  }

  // =========================================================================
  // Rule 48: sec-prototype-pollution-or-deserialization
  // =========================================================================
  if (!isMarkdown && !isJson && !/@prototype-safe\b/.test(normalized)) {
    const protoLines = new Set<number>();
    let m: RegExpExecArray | null;

    // 1. Explicit ["__proto__"] / .__proto__ / .constructor.prototype mutation
    const explicitProtoRegex =
      /\[\s*["']__proto__["']\s*\](?:\.[A-Za-z_$][\w$]*|\s*\[\s*[^\]\n]+\s*\])?\s*(?:\+|-)?=(?!=)|(?<!\.)\.__proto__(?:\.[A-Za-z_$][\w$]*|\s*\[\s*[^\]\n]+\s*\])?\s*(?:\+|-)?=(?!=)|\.constructor\.prototype(?:\.[A-Za-z_$][\w$]*|\s*\[\s*[^\]\n]+\s*\])\s*(?:\+|-)?=(?!=)/g;
    while ((m = explicitProtoRegex.exec(masked)) !== null) {
      pushHit(
        "sec-prototype-pollution-or-deserialization",
        SECURITY_GUIDE_ID,
        lineNumberAtIndex(masked, m.index),
        protoLines,
      );
    }

    // 2. Dynamic bracket assignment obj[key] = ... in merge/assign helpers consuming untrusted input
    const dynamicAssignRegex =
      /\b([A-Za-z_$][\w$]*)\s*\[\s*([A-Za-z_$][\w$]*)\s*\]\s*(?:\+|-|\*|\/)?=(?!=)\s*([^\n;]+)/g;
    const protoGuardRegex =
      /(?:[!=]==?\s*["'](?:__proto__|constructor|prototype)["']|["'](?:__proto__|constructor|prototype)["']\s*[!=]==?|\.includes\s*\(\s*["'](?:__proto__|constructor)["']|\bhas\s*\(\s*["'](?:__proto__|constructor)["']|\bObject\.hasOwn\b|\bhasOwnProperty\b|\bObject\.create\s*\(\s*null\s*\)|\bnew\s+Map\b)/;
    const mergeHelperContextRegex =
      /\b(?:merge|deepMerge|assign|extend|clone|setByPath|setNested|unflatten)\b|for\s*\(\s*(?:const|let|var)?\s*\w+\s+in\s+|\bObject\.(?:keys|entries)\s*\(/i;

    while ((m = dynamicAssignRegex.exec(masked)) !== null) {
      const keyVar = m[2];
      const rhs = m[3];
      const rawBefore = masked.slice(Math.max(0, m.index - 500), m.index);
      const lastFnIdx = rawBefore.search(/\b(?:export\s+)?(?:async\s+)?function\b(?![\s\S]*\bfunction\b)/);
      const scopedBefore = lastFnIdx !== -1 ? rawBefore.slice(lastFnIdx) : rawBefore;
      const nearby = scopedBefore + masked.slice(m.index, Math.min(masked.length, m.index + m[0].length + 250));
      if (!mergeHelperContextRegex.test(nearby)) {
        continue;
      }
      const hasSourceIndexInRhs = new RegExp(`\\[\\s*${keyVar}\\s*\\]`).test(rhs);
      const hasUntrustedMergeInput =
        hasSourceIndexInRhs ||
        /\b(?:req\.body|req\.query|JSON\.parse|source|payload|input)\b/.test(nearby);
      if (!hasUntrustedMergeInput) {
        continue;
      }
      if (protoGuardRegex.test(nearby)) {
        continue;
      }
      pushHit(
        "sec-prototype-pollution-or-deserialization",
        SECURITY_GUIDE_ID,
        lineNumberAtIndex(masked, m.index),
        protoLines,
      );
    }

    // 3. Unsafe yaml.load(...) without JSON_SCHEMA / CORE_SCHEMA / FAILSAFE_SCHEMA
    const yamlLoadRegex = /\byaml\.load\s*\(/g;
    while ((m = yamlLoadRegex.exec(masked)) !== null) {
      const openParen = masked.indexOf("(", m.index);
      const callBlock = extractBalancedCallBlock(masked, openParen);
      if (!/\b(?:JSON_SCHEMA|CORE_SCHEMA|FAILSAFE_SCHEMA)\b/.test(callBlock)) {
        pushHit(
          "sec-prototype-pollution-or-deserialization",
          SECURITY_GUIDE_ID,
          lineNumberAtIndex(masked, m.index),
          protoLines,
        );
      }
    }

    // 4. node-serialize unserialize(...)
    const hasNodeSerializeImport = /\bnode-serialize\b/.test(normalized);
    const unserializeRegex = /(?<![.\w$])(?:([A-Za-z_$][\w$]*)\.)?unserialize\s*\(/g;
    while ((m = unserializeRegex.exec(masked)) !== null) {
      const objPrefix = m[1] ?? "";
      if (hasNodeSerializeImport || /^(?:serialize|nodeSerialize)$/i.test(objPrefix)) {
        pushHit(
          "sec-prototype-pollution-or-deserialization",
          SECURITY_GUIDE_ID,
          lineNumberAtIndex(masked, m.index),
          protoLines,
        );
      }
    }
  }

  // =========================================================================
  // Rule 49: sec-insecure-cookie-or-session
  // =========================================================================
  if (!isMarkdown && !isJson) {
    const cookieLines = new Set<number>();
    const nonSensitiveCookieRegex =
      /\b(?:theme|locale|lang|consent|OptanonConsent|CookieConsent|cookie_consent|cookieConsent)\b/i;
    const sensitiveCookieRegex =
      /\b(?:session|sessionid|session_id|connect\.sid|auth|token|jwt|sid|refresh_token|access_token|id_token)\b/i;
    const devProdSecureGuard =
      /NODE_ENV\s*[!=]==?\s*["'](?:development|production)["']|\bisProd\b|\bprocess\.env\.NODE_ENV\b/;

    let m: RegExpExecArray | null;

    // 1. cookies().set(...), (await cookies()).set(...), res.cookie(...), reply.setCookie(...), setCookie(...)
    const cookieApiRegex =
      /(?:\(\s*await\s+cookies\s*\(\s*\)\s*\)\s*\.set|\b(?:cookies\s*\(\s*\)\s*\.set|res\.cookie|reply\.setCookie|setCookie))\s*\(/g;
    while ((m = cookieApiRegex.exec(masked)) !== null) {
      const openParen = m.index + m[0].length - 1;
      const callBlock = extractBalancedCallBlock(masked, openParen);
      const nearby = normalized.slice(
        Math.max(0, m.index - 180),
        Math.min(normalized.length, openParen + callBlock.length + 120),
      );
      if (/@non-auth-cookie\b/.test(nearby)) {
        continue;
      }
      const args = splitTopLevelArgs(callBlock);
      const firstArg = args[0] ?? "";
      if (nonSensitiveCookieRegex.test(firstArg)) {
        continue;
      }

      const hasHttpOnlyFalse = /\bhttpOnly\s*:\s*false\b/i.test(callBlock);
      const hasSecureFalse = /\bsecure\s*:\s*false\b/i.test(callBlock);
      const hasSameSiteNone = /\bsameSite\s*:\s*["']none["']/i.test(callBlock);
      const hasHttpOnlyTrue = /\bhttpOnly\s*:\s*true\b/i.test(callBlock);
      const hasSecureTrueOrCond =
        /\bsecure\s*:\s*(?:true\b|[^\n,}]*(?:NODE_ENV|isProd))/i.test(callBlock);
      const hasAnySameSite = /\bsameSite\s*:/i.test(callBlock);
      const hasDevGuard = devProdSecureGuard.test(nearby);

      const insecureFlag =
        hasHttpOnlyFalse ||
        (hasSecureFalse && !hasDevGuard) ||
        (hasSameSiteNone && !hasSecureTrueOrCond);
      const isSensitiveMissingFlags =
        sensitiveCookieRegex.test(firstArg) &&
        (!hasHttpOnlyTrue || (!hasSecureTrueOrCond && !hasDevGuard) || !hasAnySameSite);

      if (insecureFlag || isSensitiveMissingFlags) {
        pushHit(
          "sec-insecure-cookie-or-session",
          SECURITY_GUIDE_ID,
          lineNumberAtIndex(masked, m.index),
          cookieLines,
        );
      }
    }

    // 2. Raw Set-Cookie header
    const setCookieHeaderRegex =
      /(?:["']Set-Cookie["']\s*[:,]|headers\.(?:set|append)\s*\(\s*["']Set-Cookie["']\s*,)\s*([^\n]+)/gi;
    while ((m = setCookieHeaderRegex.exec(masked)) !== null) {
      const headerVal = m[1] ?? "";
      const nearby = normalized.slice(
        Math.max(0, m.index - 180),
        Math.min(normalized.length, m.index + m[0].length + 120),
      );
      if (/@non-auth-cookie\b/.test(nearby) || nonSensitiveCookieRegex.test(headerVal)) {
        continue;
      }
      const hasSameSiteNone = /\bSameSite\s*=\s*None\b/i.test(headerVal);
      const hasSecure = /;\s*Secure\b|\bSecure\b/i.test(headerVal) || devProdSecureGuard.test(nearby);
      const hasHttpOnly = /\bHttpOnly\b/i.test(headerVal);
      const hasSameSite = /\bSameSite\s*=/i.test(headerVal);

      if (
        (hasSameSiteNone && !hasSecure) ||
        (sensitiveCookieRegex.test(headerVal) && (!hasHttpOnly || !hasSecure || !hasSameSite))
      ) {
        pushHit(
          "sec-insecure-cookie-or-session",
          SECURITY_GUIDE_ID,
          lineNumberAtIndex(masked, m.index),
          cookieLines,
        );
      }
    }
  }

  // =========================================================================
  // Rule 50: sec-package-supply-chain-hygiene
  // =========================================================================
  const normalizedPath = relFile.replace(/\\/g, "/");
  const baseName = normalizedPath.slice(normalizedPath.lastIndexOf("/") + 1);
  if (baseName === "package.json" && !/@supply-chain-exempt\b/.test(normalized)) {
    let pkgJson: Record<string, unknown> | null = null;
    try {
      const parsed = JSON.parse(normalized) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        pkgJson = parsed as Record<string, unknown>;
      }
    } catch {
      pkgJson = null;
    }

    if (pkgJson && !pkgJson._supplyChainExempt) {
      const pkgLines = new Set<number>();

      // 1. Risky lifecycle scripts
      const scripts = pkgJson.scripts;
      if (scripts && typeof scripts === "object" && !Array.isArray(scripts)) {
        const scriptRec = scripts as Record<string, unknown>;
        for (const hook of ["preinstall", "install", "postinstall"] as const) {
          const val = scriptRec[hook];
          if (
            typeof val === "string" &&
            /\b(?:curl|wget|powershell|pwsh|iex|Invoke-Expression|eval)\b/i.test(val)
          ) {
            const lineNum = findJsonKeyLine(lines, hook, "scripts");
            pushHit("sec-package-supply-chain-hygiene", SECURITY_GUIDE_ID, lineNum, pkgLines);
          }
        }
      }

      // 2. dependencies & devDependencies hygiene + pure-TS semver vulnerability checks
      for (const section of ["dependencies", "devDependencies"] as const) {
        const deps = pkgJson[section];
        if (!deps || typeof deps !== "object" || Array.isArray(deps)) {
          continue;
        }
        for (const [depName, rawSpec] of Object.entries(deps as Record<string, unknown>)) {
          if (typeof rawSpec !== "string") continue;
          const spec = rawSpec.trim();
          if (/^(?:workspace:|catalog:|file:)/i.test(spec)) {
            continue;
          }

          let flagged = false;

          // Unpinned wildcards or unbounded >=
          if (
            spec === "" ||
            spec === "*" ||
            /^latest$/i.test(spec) ||
            /^next$/i.test(spec) ||
            /^x$/i.test(spec) ||
            hasUnboundedGteRange(spec)
          ) {
            flagged = true;
          }

          // Insecure http:// or unpinned git:// / git+https:// lacking #<40-hex-sha>
          if (!flagged && /^http:\/\//i.test(spec)) {
            flagged = true;
          }
          if (
            !flagged &&
            /^(?:git:\/\/|git\+(?:https?|ssh|http):\/\/)/i.test(spec) &&
            !/#[0-9a-f]{40}$/i.test(spec)
          ) {
            flagged = true;
          }

          // Known vulnerable/deprecated packages & semver ranges
          if (!flagged) {
            const vulnRule = VULNERABLE_PKG_MAP.get(depName);
            if (vulnRule) {
              if (vulnRule.anyVersion) {
                flagged = true;
              } else if (vulnRule.below && isRangePossiblyBelow(spec, vulnRule.below)) {
                flagged = true;
              }
            }
          }

          if (flagged) {
            const lineNum = findJsonKeyLine(lines, depName, section);
            pushHit("sec-package-supply-chain-hygiene", SECURITY_GUIDE_ID, lineNum, pkgLines);
          }
        }
      }
    }
  }

  return findings;
}
