import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { VALID_CATEGORIES } from "../core/categories.ts";
import { LEGACY_RULES, type RuleSeverity } from "../legacy-scan/rules.ts";

export interface DocsGuideEntry {
  id: string;
  description: string;
  category: string;
  guideType: string;
  platforms: string[];
  standards: string[];
  previewFeature: boolean;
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
  message: string;
  keepWhen: string;
  dropWhen: string;
}

export interface DocsEvalTaskEntry {
  id: string;
  category: string;
  title: string;
  expectedGuides: string[];
  baselinePassed: boolean;
  baselineFindings: number;
  goldenPassed: boolean;
  goldenFindings: number;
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
  categories: DocsCategoryEntry[];
  guides: DocsGuideEntry[];
  rules: DocsRuleEntry[];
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

function readJsonFile<T>(absPath: string): T {
  if (!existsSync(absPath)) {
    throw new Error(`Missing required file for docs build: ${absPath}`);
  }
  return JSON.parse(readFileSync(absPath, "utf8")) as T;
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
  const evalTitleMap = new Map<string, string>(
    evalTasks.map((t) => [t.id, t.title ?? t.id]),
  );

  const evalResults = readJsonFile<RawEvalResults>(
    path.join(repoRoot, "evals", "results.json"),
  );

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

  const guides: DocsGuideEntry[] = builtGuides.map((g) => ({
    id: g.id,
    description: g.description,
    category: g.category,
    guideType: g.guideType,
    platforms: Array.isArray(g.platforms) ? g.platforms : [],
    standards: Array.isArray(g.standards) ? g.standards : [],
    previewFeature: Boolean(g.previewFeature),
    tokenCount: typeof g.tokenCount === "number" ? g.tokenCount : 0,
    retrieveCommand: `npx -y modern-dx-guidance@latest retrieve "${g.id}"`,
    sourcePath: `guides/${g.category}/${g.id}.md`,
  }));

  const rules: DocsRuleEntry[] = LEGACY_RULES.map((rule) => ({
    ruleId: rule.ruleId,
    guideId: rule.guideId,
    severity: rule.severity,
    message: rule.message,
    keepWhen: rule.keepWhen,
    dropWhen: rule.dropWhen,
  }));

  const tasks: DocsEvalTaskEntry[] = (evalResults.tasks ?? []).map((t) => ({
    id: t.id,
    category: t.category,
    title: evalTitleMap.get(t.id) ?? t.id,
    expectedGuides: t.expectedGuides,
    baselinePassed: t.baselinePassed,
    baselineFindings: t.baselineFindings,
    goldenPassed: t.goldenPassed,
    goldenFindings: t.goldenFindings,
  }));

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
    schemaVersion: "1.0.0",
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
    categories,
    guides,
    rules,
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

export function buildDocs(repoRoot: string): DocsData {
  const data = buildDocsData(repoRoot);
  const docsDir = path.join(repoRoot, "docs");
  mkdirSync(docsDir, { recursive: true });
  writeFileSync(
    path.join(docsDir, "data.json"),
    JSON.stringify(data, null, 2) + "\n",
    "utf8",
  );
  return data;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === import.meta.filename
) {
  const repoRoot = path.resolve(import.meta.dirname, "../..");
  const data = buildDocs(repoRoot);
  process.stdout.write(
    `Docs data built: ${data.stats.dxGuideCount} DX guides, ${data.stats.legacyRuleCount} legacy rules, ${data.stats.evalTaskCount} eval tasks -> docs/data.json\n`,
  );
}
