import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";
import { VALID_CATEGORIES } from "../core/categories.ts";
import {
  getRuleSuite,
  LEGACY_RULES,
  scanFileContent,
  SECURITY_SUITE_RULE_IDS,
  SITEIMPROVE_SUITE_RULE_IDS,
  type RuleSeverity,
  type RuleSuite,
  type SecurityCategory,
} from "../legacy-scan/rules.ts";
import {
  WCAG_RULES,
  type WcagLevel,
  type WcagPrinciple,
  type WcagSeverity,
} from "../wcag-scan/rules.ts";

export interface DocsCodeSnippet {
  language: string;
  code: string;
}

export interface DocsFixtureSnippet {
  file: string;
  code: string;
  fileFindings: number;
  totalFiles: number;
  siblingFiles: string[];
}

export interface DocsGuideEntry {
  id: string;
  title: string;
  description: string;
  overview: string;
  whenToUse: string[];
  sections: string[];
  codeSample: DocsCodeSnippet | null;
  relatedRules: string[];
  category: string;
  guideType: string;
  platforms: string[];
  standards: string[];
  previewFeature: boolean;
  featured: boolean;
  tokenCount: number;
  retrieveCommand: string;
  sourcePath: string;
}

export interface DocsCategoryEntry {
  slug: string;
  title: string;
  description: string;
  guideCount: number;
}

export interface DocsRuleEntry {
  ruleId: string;
  guideId: string;
  severity: RuleSeverity;
  suite: RuleSuite;
  cwe?: string;
  owasp?: string;
  securityCategory?: SecurityCategory;
  message: string;
  keepWhen: string;
  dropWhen: string;
}

export interface DocsWcagRuleEntry {
  ruleId: string;
  criterion: string;
  criterionName: string;
  level: WcagLevel;
  principle: WcagPrinciple;
  severity: WcagSeverity;
  supportsStatic: boolean;
  supportsRendered: boolean;
  guideId: string;
  message: string;
  remediation: string;
  keepWhen: string;
  dropWhen: string;
}

export interface DocsEvalTaskEntry {
  id: string;
  category: string;
  title: string;
  prompt: string;
  expectedGuides: string[];
  disallowedLegacyRules: string[];
  requiredPatterns: string[];
  forbiddenPatterns: string[];
  baselinePassed: boolean;
  baselineFindings: number;
  goldenPassed: boolean;
  goldenFindings: number;
  baselineSnippet: DocsFixtureSnippet | null;
  goldenSnippet: DocsFixtureSnippet | null;
}

export interface DocsEcosystemEntry {
  id: string;
  name: string;
  agentFlag: string;
  skillsDir: string;
  pluginCommand: string | null;
}

export interface DocsGuideTypeOption {
  id: string;
  label: string;
  count: number;
}

export interface DocsBootGuideEntry {
  id: string;
  code: string;
  title: string;
  description: string;
  category: string;
  guideType: string;
  platforms: string[];
  standards: string[];
  relatedRules: string[];
  featured: boolean;
  tokenCount: number;
  retrieveCommand: string;
  sourcePath: string;
}

export interface DocsBootData {
  schemaVersion: string;
  generatedAt: string;
  package: {
    name: string;
    displayName: string;
    version: string;
    repositoryUrl: string;
  };
  stats: DocsData["stats"];
  upstreamWeb: {
    name: string;
    version: string;
    guideCount: number;
    repository: string;
  };
  categories: DocsCategoryEntry[];
  guideTypes: DocsGuideTypeOption[];
  guides: DocsBootGuideEntry[];
}

export interface DocsWebGuideEntry {
  id: string;
  code: string;
  title: string;
  description: string;
  category: string;
  featuresUsed: string[];
  preview: boolean;
  tokenCount: number;
  sourcePath: string;
  retrieveCommand: string;
}

export interface DocsWebCategoryEntry {
  slug: string;
  title: string;
  count: number;
}

export interface DocsWebGuidesData {
  schemaVersion: string;
  version: string;
  repository: string;
  totalCount: number;
  categories: DocsWebCategoryEntry[];
  guides: DocsWebGuideEntry[];
}

export interface DocsData {
  schemaVersion: string;
  generatedAt: string;
  package: {
    name: string;
    displayName: string;
    version: string;
    description: string;
    license: string;
    homepage: string;
    repositoryUrl: string;
  };
  stats: {
    dxGuideCount: number;
    categoryCount: number;
    webGuideCount: number;
    legacyRuleCount: number;
    securityRuleCount: number;
    siteQualityRuleCount: number;
    wcagRuleCount: number;
    evalTaskCount: number;
    skillPackCount: number;
  };
  upstreamWeb: {
    name: string;
    version: string;
    guideCount: number;
    repository: string;
    syncedAt: string;
    codeLicense: string;
    guidesLicense: string;
  };
  ecosystems: DocsEcosystemEntry[];
  categories: DocsCategoryEntry[];
  guides: DocsGuideEntry[];
  rules: DocsRuleEntry[];
  wcagRules: DocsWcagRuleEntry[];
  evals: {
    schemaVersion: string;
    generatedAt: string;
    corpusVersion: string;
    taskCount: number;
    calibration: {
      baselinePassCount: number;
      baselinePassRate: number;
      goldenPassCount: number;
      goldenPassRate: number;
      calibrated: boolean;
    };
    tasks: DocsEvalTaskEntry[];
  };
}

interface RawBuiltGuide {
  id: string;
  description: string;
  category: string;
  guideType: string;
  platforms?: string[];
  standards?: string[];
  previewFeature?: boolean;
  featured?: boolean;
  tokenCount?: number;
}

interface RawUpstreamMeta {
  name?: string;
  repository?: string;
  version?: string;
  guideCount?: number;
  syncedAt?: string;
  codeLicense?: string;
  guidesLicense?: string;
}

interface RawEvalTaskDef {
  id: string;
  title?: string;
  prompt?: string;
  disallowedLegacyRules?: string[];
  requiredPatterns?: Array<{ label?: string }>;
  forbiddenPatterns?: Array<{ label?: string }>;
}

interface RawEvalResults {
  schemaVersion?: string;
  generatedAt?: string;
  corpusVersion?: string;
  taskCount?: number;
  calibration?: {
    baselinePassCount: number;
    baselinePassRate: number;
    goldenPassCount: number;
    goldenPassRate: number;
    calibrated: boolean;
  };
  tasks?: Array<{
    id: string;
    category: string;
    expectedGuides: string[];
    baselinePassed: boolean;
    baselineFindings: number;
    goldenPassed: boolean;
    goldenFindings: number;
  }>;
}

const SUPPORTED_ECOSYSTEMS: readonly DocsEcosystemEntry[] = [
  {
    id: "agents",
    name: "Universal (.agents/skills)",
    agentFlag: "agents",
    skillsDir: ".agents/skills",
    pluginCommand: "npx skills add smithdak/modern-dx-guidance",
  },
  {
    id: "claude",
    name: "Claude Code",
    agentFlag: "claude",
    skillsDir: ".claude/skills",
    pluginCommand: "/plugin marketplace add smithdak/modern-dx-guidance\n/plugin install modern-dx-guidance@modern-dx",
  },
  {
    id: "cursor",
    name: "Cursor",
    agentFlag: "cursor",
    skillsDir: ".cursor/skills",
    pluginCommand: null,
  },
  {
    id: "codex",
    name: "OpenAI Codex",
    agentFlag: "codex",
    skillsDir: ".codex/skills",
    pluginCommand: "codex plugin marketplace add smithdak/modern-dx-guidance\ncodex plugin add modern-dx-guidance@modern-dx",
  },
  {
    id: "copilot",
    name: "GitHub Copilot",
    agentFlag: "copilot",
    skillsDir: ".github/skills",
    pluginCommand: "/plugin marketplace add smithdak/modern-dx-guidance\n/plugin install modern-dx-guidance@modern-dx",
  },
  {
    id: "antigravity",
    name: "Google Antigravity",
    agentFlag: "antigravity",
    skillsDir: ".agents/skills",
    pluginCommand: "agy plugin install https://github.com/smithdak/modern-dx-guidance",
  },
  {
    id: "gemini",
    name: "Gemini CLI",
    agentFlag: "gemini",
    skillsDir: ".gemini/skills",
    pluginCommand: null,
  },
  {
    id: "grok",
    name: "Grok Build CLI",
    agentFlag: "agents",
    skillsDir: ".agents/skills",
    pluginCommand: "grok plugin install https://github.com/smithdak/modern-dx-guidance --trust",
  },
  {
    id: "kimi",
    name: "Kimi Code",
    agentFlag: "agents",
    skillsDir: ".agents/skills",
    pluginCommand: "/plugins install https://github.com/smithdak/modern-dx-guidance",
  },
  {
    id: "pi",
    name: "Pi / VS Code",
    agentFlag: "agents",
    skillsDir: ".agents/skills",
    pluginCommand: "pi install git:github.com/smithdak/modern-dx-guidance",
  },
  {
    id: "all",
    name: "All Agent Directories",
    agentFlag: "all",
    skillsDir: ".agents, .claude, .cursor, .codex, .github, .gemini",
    pluginCommand: null,
  },
];

function readJsonFile<T>(absPath: string): T {
  if (!existsSync(absPath)) {
    throw new Error(`Missing required file for docs build: ${absPath}`);
  }
  return JSON.parse(readFileSync(absPath, "utf8")) as T;
}

function stripInlineMarkdown(input: string): string {
  return input
    .replace(/\{\{GUIDE_REF:([^}]+)\}\}/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function stripFrontmatter(md: string): string {
  const normalized = md.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return normalized;
  }
  const endIdx = normalized.indexOf("\n---\n", 4);
  if (endIdx === -1) {
    return normalized;
  }
  return normalized.slice(endIdx + 5).trimStart();
}

function extractGuideRichMetadata(
  absPath: string,
  fallbackId: string,
  fallbackDesc: string,
): {
  title: string;
  overview: string;
  whenToUse: string[];
  sections: string[];
  codeSample: DocsCodeSnippet | null;
} {
  if (!existsSync(absPath)) {
    return {
      title: fallbackId,
      overview: fallbackDesc,
      whenToUse: [],
      sections: [],
      codeSample: null,
    };
  }

  const body = stripFrontmatter(readFileSync(absPath, "utf8"));
  const lines = body.split("\n");

  let title = fallbackId;
  let h1Line = -1;
  const sections: string[] = [];
  let inFence = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trimStart().startsWith("```")) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (h1Line === -1 && line.startsWith("# ")) {
      title = stripInlineMarkdown(line.slice(2));
      h1Line = i;
      continue;
    }
    if (line.startsWith("## ")) {
      const heading = stripInlineMarkdown(line.slice(3));
      if (heading) {
        sections.push(heading);
      }
    }
  }

  // Extract lead overview paragraph(s) between H1 and first H2
  const overviewParts: string[] = [];
  for (let i = h1Line + 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("## ")) break;
    if (trimmed.startsWith("```") || trimmed.startsWith(">")) break;
    if (trimmed.length === 0) {
      if (overviewParts.length > 0) break;
      continue;
    }
    overviewParts.push(trimmed);
  }
  const overview =
    overviewParts.length > 0
      ? stripInlineMarkdown(overviewParts.join(" "))
      : fallbackDesc;

  // Extract up to 4 "When to Use" bullets
  const whenToUse: string[] = [];
  let inWhenToUse = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("## ")) {
      if (inWhenToUse) break;
      if (/^##\s+when to use/i.test(trimmed)) {
        inWhenToUse = true;
      }
      continue;
    }
    if (inWhenToUse && (trimmed.startsWith("- ") || trimmed.startsWith("* "))) {
      const bullet = stripInlineMarkdown(trimmed.slice(2));
      if (bullet) {
        whenToUse.push(bullet);
      }
      if (whenToUse.length >= 4) break;
    }
  }

  // Extract first concise fenced code block (capped to 28 lines)
  let codeSample: DocsCodeSnippet | null = null;
  let fenceLang = "";
  let fenceLines: string[] = [];
  let capturingFence = false;
  for (const line of lines) {
    const trimmed = line.trimStart();
    if (!capturingFence && trimmed.startsWith("```")) {
      fenceLang = trimmed.slice(3).trim().split(/\s+/)[0] || "text";
      fenceLines = [];
      capturingFence = true;
      continue;
    }
    if (capturingFence && trimmed.startsWith("```")) {
      const codeText = fenceLines.slice(0, 28).join("\n").trimEnd();
      if (codeText.length > 0) {
        codeSample = { language: fenceLang, code: codeText };
        break;
      }
      capturingFence = false;
      continue;
    }
    if (capturingFence) {
      fenceLines.push(line);
    }
  }

  return {
    title,
    overview,
    whenToUse,
    sections: sections.slice(0, 10),
    codeSample,
  };
}

function collectFixtureFiles(dirPath: string, baseDir: string): string[] {
  if (!existsSync(dirPath)) return [];
  const results: string[] = [];
  const entries = readdirSync(dirPath, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFixtureFiles(full, baseDir));
    } else if (entry.isFile()) {
      results.push(path.relative(baseDir, full).replace(/\\/g, "/"));
    }
  }
  return results;
}

function readPrimaryFixtureSnippet(
  fixtureVariantDir: string,
): DocsFixtureSnippet | null {
  const relFiles = collectFixtureFiles(fixtureVariantDir, fixtureVariantDir);
  if (relFiles.length === 0) return null;
  // Prefer TS/TSX/JS/HTML source files over json config when multiple exist
  const preferred =
    relFiles.find((f) => /\.(tsx|ts|jsx|js|html|mjs)$/i.test(f)) ?? relFiles[0];
  const raw = readFileSync(path.join(fixtureVariantDir, preferred), "utf8")
    .replace(/\r\n/g, "\n")
    .trimEnd();
  const capped = raw.split("\n").slice(0, 34).join("\n");
  const fileFindings = scanFileContent(preferred, capped, {}).length;
  return {
    file: preferred,
    code: capped,
    fileFindings,
    totalFiles: relFiles.length,
    siblingFiles: relFiles.filter((f) => f !== preferred),
  };
}

export function buildDocsData(repoRoot: string): DocsData {
  const pkg = readJsonFile<{
    name?: string;
    displayName?: string;
    version?: string;
    description?: string;
    license?: string;
    homepage?: string;
    repository?: { url?: string } | string;
    contributes?: { chatSkills?: unknown[] };
  }>(path.join(repoRoot, "package.json"));

  const builtGuides = readJsonFile<RawBuiltGuide[]>(
    path.join(repoRoot, "skills", "modern-dx-guidance", "gen", "guides.json"),
  );

  const upstream = readJsonFile<RawUpstreamMeta>(
    path.join(repoRoot, "vendor", "modern-web-guidance", "UPSTREAM.json"),
  );

  const evalTasks = readJsonFile<RawEvalTaskDef[]>(
    path.join(repoRoot, "evals", "tasks.json"),
  );
  const evalTaskMap = new Map<string, RawEvalTaskDef>(
    evalTasks.map((t) => [t.id, t]),
  );

  const evalResults = readJsonFile<RawEvalResults>(
    path.join(repoRoot, "evals", "results.json"),
  );

  const rulesByGuide = new Map<string, string[]>();
  for (const rule of LEGACY_RULES) {
    const existing = rulesByGuide.get(rule.guideId);
    if (existing) {
      existing.push(rule.ruleId);
    } else {
      rulesByGuide.set(rule.guideId, [rule.ruleId]);
    }
  }

  const categoryCounts = new Map<string, number>();
  for (const g of builtGuides) {
    categoryCounts.set(g.category, (categoryCounts.get(g.category) ?? 0) + 1);
  }

  const categories: DocsCategoryEntry[] = VALID_CATEGORIES.map((cat) => ({
    slug: cat.slug,
    title: cat.title,
    description: cat.description,
    guideCount: categoryCounts.get(cat.slug) ?? 0,
  }));

  const guides: DocsGuideEntry[] = builtGuides.map((g) => {
    const sourcePath = `guides/${g.category}/${g.id}.md`;
    const rich = extractGuideRichMetadata(
      path.join(repoRoot, sourcePath),
      g.id,
      g.description,
    );
    return {
      id: g.id,
      title: rich.title,
      description: g.description,
      overview: rich.overview,
      whenToUse: rich.whenToUse,
      sections: rich.sections,
      codeSample: rich.codeSample,
      relatedRules: rulesByGuide.get(g.id) ?? [],
      category: g.category,
      guideType: g.guideType,
      platforms: Array.isArray(g.platforms) ? g.platforms : [],
      standards: Array.isArray(g.standards) ? g.standards : [],
      previewFeature: Boolean(g.previewFeature),
      featured: Boolean(g.featured),
      tokenCount: typeof g.tokenCount === "number" ? g.tokenCount : 0,
      retrieveCommand: `npx -y modern-dx-guidance@latest retrieve "${g.id}"`,
      sourcePath,
    };
  });

  const rules: DocsRuleEntry[] = LEGACY_RULES.map((rule) => ({
    ruleId: rule.ruleId,
    guideId: rule.guideId,
    severity: rule.severity,
    suite: getRuleSuite(rule),
    ...(rule.cwe ? { cwe: rule.cwe } : {}),
    ...(rule.owasp ? { owasp: rule.owasp } : {}),
    ...(rule.securityCategory ? { securityCategory: rule.securityCategory } : {}),
    message: rule.message,
    keepWhen: rule.keepWhen,
    dropWhen: rule.dropWhen,
  }));

  const wcagRules: DocsWcagRuleEntry[] = WCAG_RULES.map((rule) => ({
    ruleId: rule.ruleId,
    criterion: rule.criterion,
    criterionName: rule.criterionName,
    level: rule.level,
    principle: rule.principle,
    severity: rule.severity,
    supportsStatic: rule.supportsStatic,
    supportsRendered: rule.supportsRendered,
    guideId: rule.guideId,
    message: rule.message,
    remediation: rule.remediation,
    keepWhen: rule.keepWhen,
    dropWhen: rule.dropWhen,
  }));

  const tasks: DocsEvalTaskEntry[] = (evalResults.tasks ?? []).map((t) => {
    const def = evalTaskMap.get(t.id);
    const fixtureBase = path.join(repoRoot, "evals", "fixtures", t.id);
    return {
      id: t.id,
      category: t.category,
      title: def?.title ?? t.id,
      prompt: def?.prompt ?? "",
      expectedGuides: t.expectedGuides,
      disallowedLegacyRules: def?.disallowedLegacyRules ?? [],
      requiredPatterns: (def?.requiredPatterns ?? [])
        .map((p) => p.label ?? "")
        .filter(Boolean),
      forbiddenPatterns: (def?.forbiddenPatterns ?? [])
        .map((p) => p.label ?? "")
        .filter(Boolean),
      baselinePassed: t.baselinePassed,
      baselineFindings: t.baselineFindings,
      goldenPassed: t.goldenPassed,
      goldenFindings: t.goldenFindings,
      baselineSnippet: readPrimaryFixtureSnippet(
        path.join(fixtureBase, "baseline"),
      ),
      goldenSnippet: readPrimaryFixtureSnippet(
        path.join(fixtureBase, "golden"),
      ),
    };
  });

  const syncedAt = upstream.syncedAt ?? "2026-12-06T00:00:00.000Z";
  const evalGenAt = evalResults.generatedAt ?? "2026-12-06T00:00:00.000Z";
  const deterministicTimestamp = syncedAt > evalGenAt ? syncedAt : evalGenAt;

  const rawRepoUrl =
    typeof pkg.repository === "string"
      ? pkg.repository
      : (pkg.repository?.url ?? "https://github.com/smithdak/modern-dx-guidance");
  const cleanRepoUrl = rawRepoUrl
    .replace(/^git\+/, "")
    .replace(/\.git$/, "");

  const skillPackCount = Array.isArray(pkg.contributes?.chatSkills)
    ? pkg.contributes.chatSkills.length
    : 6;

  return {
    schemaVersion: "1.1.0",
    generatedAt: deterministicTimestamp,
    package: {
      name: pkg.name ?? "modern-dx-guidance",
      displayName: pkg.displayName ?? "Modern DX Guidance",
      version: pkg.version ?? "1.0.0",
      description: pkg.description ?? "",
      license: pkg.license ?? "Apache-2.0",
      homepage: pkg.homepage ?? cleanRepoUrl,
      repositoryUrl: cleanRepoUrl,
    },
    stats: {
      dxGuideCount: guides.length,
      categoryCount: categories.length,
      webGuideCount: upstream.guideCount ?? 0,
      legacyRuleCount: rules.length,
      securityRuleCount: SECURITY_SUITE_RULE_IDS.size,
      siteQualityRuleCount: SITEIMPROVE_SUITE_RULE_IDS.size,
      wcagRuleCount: wcagRules.length,
      evalTaskCount: evalResults.taskCount ?? tasks.length,
      skillPackCount,
    },
    upstreamWeb: {
      name: upstream.name ?? "modern-web-guidance",
      version: upstream.version ?? "0.0.0",
      guideCount: upstream.guideCount ?? 0,
      repository:
        upstream.repository ?? "https://github.com/GoogleChrome/modern-web-guidance",
      syncedAt,
      codeLicense: upstream.codeLicense ?? "Apache-2.0",
      guidesLicense: upstream.guidesLicense ?? "CC-BY-4.0",
    },
    ecosystems: [...SUPPORTED_ECOSYSTEMS],
    categories,
    guides,
    rules,
    wcagRules,
    evals: {
      schemaVersion: evalResults.schemaVersion ?? "1.0.0",
      generatedAt: evalGenAt,
      corpusVersion: evalResults.corpusVersion ?? pkg.version ?? "1.0.0",
      taskCount: evalResults.taskCount ?? tasks.length,
      calibration: evalResults.calibration ?? {
        baselinePassCount: 0,
        baselinePassRate: 0,
        goldenPassCount: tasks.length,
        goldenPassRate: tasks.length > 0 ? 1 : 0,
        calibrated: true,
      },
      tasks,
    },
  };
}

function stripBrowserModule(
  repoRoot: string,
  srcRelPosix: string,
  importMap: Readonly<Record<string, string>>,
): string {
  const absPath = path.join(repoRoot, srcRelPosix);
  if (!existsSync(absPath)) {
    throw new Error(`Missing required source file for docs build: ${absPath}`);
  }
  const sourceTs = readFileSync(absPath, "utf8").replace(/\r\n/g, "\n");
  let strippedJs = stripTypeScriptTypes(sourceTs, { mode: "strip" })
    .replace(/\r\n/g, "\n")
    .trimEnd();

  const rewriteSpec = (spec: string): string => {
    if (Object.prototype.hasOwnProperty.call(importMap, spec)) {
      return importMap[spec];
    }
    if (spec.startsWith("./") && spec.endsWith(".ts")) {
      return `${spec.slice(0, -3)}.js`;
    }
    return spec;
  };

  strippedJs = strippedJs
    .replace(
      /(from\s+)(["'])(\.[^"']+\.ts)\2/g,
      (_full, prefix: string, quote: string, spec: string) =>
        `${prefix}${quote}${rewriteSpec(spec)}${quote}`,
    )
    .replace(
      /(import\s*\(\s*)(["'])(\.[^"']+\.ts)\2(\s*\))/g,
      (_full, prefix: string, quote: string, spec: string, suffix: string) =>
        `${prefix}${quote}${rewriteSpec(spec)}${quote}${suffix}`,
    )
    .replace(
      /(import\s+)(["'])(\.[^"']+\.ts)\2/g,
      (_full, prefix: string, quote: string, spec: string) =>
        `${prefix}${quote}${rewriteSpec(spec)}${quote}`,
    );

  if (/(?:from\s+|import\s*\(?\s*)["']node:[^"']+["']/.test(strippedJs)) {
    throw new Error(
      `Browser module ${srcRelPosix} must not contain node: imports`,
    );
  }
  if (/(?:from\s+|import\s*\(?\s*)["']\.[^"']+\.ts["']/.test(strippedJs)) {
    throw new Error(
      `Browser module ${srcRelPosix} still contains unrewritten .ts import`,
    );
  }

  return (
    `// Generated by npm run build:docs from ${srcRelPosix} — do not hand-edit.\n` +
    strippedJs +
    "\n"
  );
}

const WCAG_BROWSER_IMPORT_MAP: Readonly<Record<string, string>> = {
  "./rules.ts": "./wcag-rules.js",
  "./contrast.ts": "./wcag-contrast.js",
  "./dom-parser.ts": "./wcag-dom-parser.js",
  "./analyzer.ts": "./wcag-analyzer.js",
};

export function buildDocsLegacyRulesModule(repoRoot: string): string {
  return stripBrowserModule(repoRoot, "src/legacy-scan/rules.ts", {
    "./security-siteimprove-rules.ts": "./security-siteimprove-rules.js",
  });
}

export function buildDocsSecurityRulesModule(repoRoot: string): string {
  return stripBrowserModule(
    repoRoot,
    "src/legacy-scan/security-siteimprove-rules.ts",
    {
      "./rules.ts": "./legacy-rules.js",
    },
  );
}

export function buildDocsWcagModules(repoRoot: string): Record<string, string> {
  return {
    "wcag-rules.js": stripBrowserModule(
      repoRoot,
      "src/wcag-scan/rules.ts",
      WCAG_BROWSER_IMPORT_MAP,
    ),
    "wcag-contrast.js": stripBrowserModule(
      repoRoot,
      "src/wcag-scan/contrast.ts",
      WCAG_BROWSER_IMPORT_MAP,
    ),
    "wcag-dom-parser.js": stripBrowserModule(
      repoRoot,
      "src/wcag-scan/dom-parser.ts",
      WCAG_BROWSER_IMPORT_MAP,
    ),
    "wcag-analyzer.js": stripBrowserModule(
      repoRoot,
      "src/wcag-scan/analyzer.ts",
      WCAG_BROWSER_IMPORT_MAP,
    ),
  };
}

interface RawUpstreamWebGuide {
  id: string;
  description: string;
  category: string;
  featuresUsed?: string[];
  tokenCount?: number;
  volatileFeatures?: unknown[];
}

const DX_GUIDE_TYPE_LABELS: Readonly<Record<string, string>> = {
  platform: "Platform SDKs",
  discipline: "Domain Disciplines",
  pattern: "Architecture Patterns",
  integration: "Integrations & Standards",
};

const WEB_CATEGORY_LABELS: Readonly<Record<string, string>> = {
  accessibility: "Accessibility",
  "built-in-ai": "Built-in AI",
  css: "CSS & Layout",
  forms: "Forms & Input",
  html: "HTML",
  js: "JavaScript",
  performance: "Performance",
  privacy: "Privacy & Security",
  pwa: "PWA & Offline",
  security: "Security",
  "ui-atoms": "UI Atoms",
  "ui-behaviors": "UI Behaviors",
  "ui-components": "UI Components",
  "user-experience": "User Experience",
  "visual-design": "Visual Design",
  wasm: "WebAssembly",
  webmcp: "WebMCP",
};

function formatSlugTitle(slug: string): string {
  return (
    WEB_CATEGORY_LABELS[slug] ??
    slug
      .split("-")
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ")
  );
}

export function buildDocsBootData(
  repoRoot: string,
  prebuiltData?: DocsData,
): DocsBootData {
  const data = prebuiltData ?? buildDocsData(repoRoot);
  const typeCounts = new Map<string, number>();
  for (const g of data.guides) {
    typeCounts.set(g.guideType, (typeCounts.get(g.guideType) ?? 0) + 1);
  }
  const guideTypes: DocsGuideTypeOption[] = [...typeCounts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([id, count]) => ({
      id,
      label: DX_GUIDE_TYPE_LABELS[id] ?? formatSlugTitle(id),
      count,
    }));

  const guides: DocsBootGuideEntry[] = data.guides.map((g, idx) => ({
    id: g.id,
    code: `DX-${String(idx + 1).padStart(2, "0")}`,
    title: g.title,
    description: g.description,
    category: g.category,
    guideType: g.guideType,
    platforms: g.platforms,
    standards: g.standards,
    relatedRules: g.relatedRules,
    featured: g.featured,
    tokenCount: g.tokenCount,
    retrieveCommand: g.retrieveCommand,
    sourcePath: g.sourcePath,
  }));

  return {
    schemaVersion: "1.0.0",
    generatedAt: data.generatedAt,
    package: {
      name: data.package.name,
      displayName: data.package.displayName,
      version: data.package.version,
      repositoryUrl: data.package.repositoryUrl,
    },
    stats: data.stats,
    upstreamWeb: {
      name: data.upstreamWeb.name,
      version: data.upstreamWeb.version,
      guideCount: data.upstreamWeb.guideCount,
      repository: data.upstreamWeb.repository,
    },
    categories: data.categories,
    guideTypes,
    guides,
  };
}

export function buildDocsWebGuidesData(repoRoot: string): DocsWebGuidesData {
  const upstream = readJsonFile<RawUpstreamMeta>(
    path.join(repoRoot, "vendor", "modern-web-guidance", "UPSTREAM.json"),
  );
  const indexedGuides = readJsonFile<RawUpstreamWebGuide[]>(
    path.join(repoRoot, "vendor", "modern-web-guidance", "skill", "gen", "guides.json"),
  );
  const indexedMap = new Map<string, RawUpstreamWebGuide>(
    indexedGuides.map((g) => [g.id, g]),
  );

  const webGuidesRoot = path.join(
    repoRoot,
    "vendor",
    "modern-web-guidance",
    "skill",
    "guides",
  );
  const relFiles = collectFixtureFiles(webGuidesRoot, webGuidesRoot).filter((f) =>
    f.endsWith(".md"),
  );

  const rawEntries = relFiles.map((relPosix) => {
    const absPath = path.join(webGuidesRoot, relPosix);
    const id = path.posix.basename(relPosix, ".md");
    const relDir = path.posix.dirname(relPosix);
    const fromJson = indexedMap.get(id);
    const category =
      fromJson?.category || (relDir && relDir !== "." ? relDir : "web-platform");
    const rawMd = readFileSync(absPath, "utf8");
    const rich = extractGuideRichMetadata(absPath, formatSlugTitle(id), "");
    const title = rich.title || formatSlugTitle(id);
    const description = fromJson?.description || rich.overview || title;
    const featuresUsed = Array.isArray(fromJson?.featuresUsed)
      ? fromJson.featuresUsed
      : id === "prompt-api"
        ? ["Prompt API (Gemini Nano)"]
        : [];
    const preview = !fromJson;
    const tokenCount =
      typeof fromJson?.tokenCount === "number"
        ? fromJson.tokenCount
        : Math.round(rawMd.length / 4);

    return {
      id,
      title,
      description,
      category,
      featuresUsed,
      preview,
      tokenCount,
      sourcePath: `vendor/modern-web-guidance/skill/guides/${relPosix}`,
      retrieveCommand: `npx -y modern-web-guidance@latest retrieve "${id}"`,
    };
  });

  rawEntries.sort((a, b) =>
    a.category === b.category
      ? a.id.localeCompare(b.id)
      : a.category.localeCompare(b.category),
  );

  const categoryCounts = new Map<string, number>();
  const guides: DocsWebGuideEntry[] = rawEntries.map((entry, idx) => {
    categoryCounts.set(
      entry.category,
      (categoryCounts.get(entry.category) ?? 0) + 1,
    );
    return {
      id: entry.id,
      code: `WEB-${String(idx + 1).padStart(3, "0")}`,
      title: entry.title,
      description: entry.description,
      category: entry.category,
      featuresUsed: entry.featuresUsed,
      preview: entry.preview,
      tokenCount: entry.tokenCount,
      sourcePath: entry.sourcePath,
      retrieveCommand: entry.retrieveCommand,
    };
  });

  const categories: DocsWebCategoryEntry[] = [...categoryCounts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([slug, count]) => ({
      slug,
      title: formatSlugTitle(slug),
      count,
    }));

  return {
    schemaVersion: "1.0.0",
    version: upstream.version ?? "1.0.0",
    repository:
      upstream.repository ?? "https://github.com/GoogleChrome/modern-web-guidance",
    totalCount: guides.length,
    categories,
    guides,
  };
}

export function buildDocs(repoRoot: string): DocsData {
  const data = buildDocsData(repoRoot);
  const boot = buildDocsBootData(repoRoot, data);
  const webGuides = buildDocsWebGuidesData(repoRoot);
  if (
    data.upstreamWeb.guideCount > 0 &&
    webGuides.totalCount !== data.upstreamWeb.guideCount
  ) {
    throw new Error(
      `Vendored web guides mismatch: UPSTREAM.json=${data.upstreamWeb.guideCount}, files=${webGuides.totalCount}`,
    );
  }
  const docsDir = path.join(repoRoot, "docs");
  mkdirSync(docsDir, { recursive: true });
  writeFileSync(
    path.join(docsDir, "data.json"),
    JSON.stringify(data, null, 2) + "\n",
    "utf8",
  );
  writeFileSync(
    path.join(docsDir, "boot.json"),
    JSON.stringify(boot) + "\n",
    "utf8",
  );
  writeFileSync(
    path.join(docsDir, "web-guides.json"),
    JSON.stringify(webGuides) + "\n",
    "utf8",
  );
  writeFileSync(
    path.join(docsDir, "legacy-rules.js"),
    buildDocsLegacyRulesModule(repoRoot),
    "utf8",
  );
  writeFileSync(
    path.join(docsDir, "security-siteimprove-rules.js"),
    buildDocsSecurityRulesModule(repoRoot),
    "utf8",
  );
  const wcagModules = buildDocsWcagModules(repoRoot);
  for (const [filename, content] of Object.entries(wcagModules)) {
    writeFileSync(path.join(docsDir, filename), content, "utf8");
  }
  return data;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === import.meta.filename
) {
  const repoRoot = path.resolve(import.meta.dirname, "../..");
  const data = buildDocs(repoRoot);
  process.stdout.write(
    `Docs data built: ${data.stats.dxGuideCount} DX guides, ${data.stats.legacyRuleCount} legacy rules, ${data.stats.wcagRuleCount} WCAG rules, ${data.stats.evalTaskCount} eval tasks -> docs/data.json + browser modules\n`,
  );
}
