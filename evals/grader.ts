import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { scanTargets, toPosixPath } from "../src/legacy-scan/scanner.ts";

export interface EvalPatternCheck {
  label: string;
  regex: string;
  flags?: string;
  fileGlob?: string;
}

export interface EvalTaskDefinition {
  id: string;
  category: string;
  title: string;
  prompt: string;
  expectedGuides: string[];
  disallowedLegacyRules: string[];
  requiredPatterns: EvalPatternCheck[];
  forbiddenPatterns: EvalPatternCheck[];
}

export interface EvalTaskGradeResult {
  taskId: string;
  category: string;
  expectedGuides: string[];
  dirPath: string;
  exists: boolean;
  fileCount: number;
  passed: boolean;
  legacyFindingsCount: number;
  triggeredRuleIds: string[];
  disallowedRuleHits: string[];
  missingRequiredPatterns: string[];
  matchedForbiddenPatterns: string[];
  failureReasons: string[];
}

export interface EvalSuiteGradeSummary {
  mode: "baseline" | "golden" | "candidate";
  taskCount: number;
  passCount: number;
  passRate: number;
  totalFindings: number;
  results: EvalTaskGradeResult[];
}

const SKIP_DIRS = new Set<string>([".git", "node_modules", "dist", ".next"]);

const BINARY_EXTS = new Set<string>([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".woff",
  ".woff2",
  ".pdf",
  ".zip",
  ".gz",
]);

function isBinaryBuffer(buf: Buffer): boolean {
  const len = Math.min(buf.length, 8192);
  for (let i = 0; i < len; i++) {
    if (buf[i] === 0) {
      return true;
    }
  }
  return false;
}

function collectTextFiles(
  rootDir: string,
): Array<{ relPath: string; content: string }> {
  const files: Array<{ relPath: string; content: string }> = [];

  const walk = (dir: string): void => {
    const entries = readdirSync(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) {
          continue;
        }
        walk(fullPath);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (BINARY_EXTS.has(ext)) {
          continue;
        }
        let buf: Buffer;
        try {
          buf = readFileSync(fullPath);
        } catch {
          continue;
        }
        if (isBinaryBuffer(buf)) {
          continue;
        }
        files.push({
          relPath: toPosixPath(path.relative(rootDir, fullPath)),
          content: buf.toString("utf8"),
        });
      }
    }
  };

  walk(rootDir);
  return files;
}

function globToRegExp(glob: string): RegExp {
  const normalized = toPosixPath(glob.trim()).replace(/^\.\//, "");
  let pattern = "^";
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === "*") {
      if (normalized[i + 1] === "*") {
        if (normalized[i + 2] === "/") {
          pattern += "(?:.*/)?";
          i += 2;
        } else {
          pattern += ".*";
          i += 1;
        }
      } else {
        pattern += "[^/]*";
      }
    } else if (ch === "?") {
      pattern += "[^/]";
    } else if ("\\.^$+{}()|[]".includes(ch)) {
      pattern += `\\${ch}`;
    } else {
      pattern += ch;
    }
  }
  pattern += "$";
  return new RegExp(pattern);
}

function filterFilesByGlob(
  files: Array<{ relPath: string; content: string }>,
  fileGlob?: string,
): Array<{ relPath: string; content: string }> {
  if (!fileGlob || fileGlob.trim().length === 0) {
    return files;
  }
  const re = globToRegExp(fileGlob);
  return files.filter((f) => re.test(f.relPath));
}

function compileNonGlobalRegex(check: EvalPatternCheck): RegExp {
  const safeFlags = (check.flags ?? "").replace(/g/g, "");
  return new RegExp(check.regex, safeFlags);
}

export function loadEvalTasks(repoRoot: string): EvalTaskDefinition[] {
  const tasksPath = path.join(repoRoot, "evals", "tasks.json");
  if (!existsSync(tasksPath)) {
    throw new Error(`Missing evals/tasks.json at ${tasksPath}`);
  }
  const parsed = JSON.parse(readFileSync(tasksPath, "utf8")) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error("evals/tasks.json must contain a JSON array");
  }
  return parsed as EvalTaskDefinition[];
}

export function gradeTaskDirectory(
  task: EvalTaskDefinition,
  dirPath: string,
): EvalTaskGradeResult {
  const normalizedDir = toPosixPath(path.resolve(dirPath));

  if (!existsSync(dirPath) || !statSync(dirPath).isDirectory()) {
    return {
      taskId: task.id,
      category: task.category,
      expectedGuides: [...task.expectedGuides],
      dirPath: normalizedDir,
      exists: false,
      fileCount: 0,
      passed: false,
      legacyFindingsCount: 0,
      triggeredRuleIds: [],
      disallowedRuleHits: [],
      missingRequiredPatterns: task.requiredPatterns.map((p) => p.label),
      matchedForbiddenPatterns: [],
      failureReasons: [`Fixture or workspace directory does not exist: ${normalizedDir}`],
    };
  }

  const files = collectTextFiles(dirPath);
  if (files.length === 0) {
    return {
      taskId: task.id,
      category: task.category,
      expectedGuides: [...task.expectedGuides],
      dirPath: normalizedDir,
      exists: true,
      fileCount: 0,
      passed: false,
      legacyFindingsCount: 0,
      triggeredRuleIds: [],
      disallowedRuleHits: [],
      missingRequiredPatterns: task.requiredPatterns.map((p) => p.label),
      matchedForbiddenPatterns: [],
      failureReasons: ["Directory contains zero scannable text files"],
    };
  }

  const scanResult = scanTargets({
    targets: [dirPath],
    cwd: dirPath,
    includeSkills: false,
  });

  const triggeredSet = new Set<string>();
  for (const group of scanResult.guides) {
    for (const finding of group.findings) {
      triggeredSet.add(finding.ruleId);
    }
  }
  const triggeredRuleIds = Array.from(triggeredSet).sort((a, b) =>
    a.localeCompare(b),
  );
  const disallowedSet = new Set(task.disallowedLegacyRules);
  const disallowedRuleHits = triggeredRuleIds.filter((r) =>
    disallowedSet.has(r),
  );

  const missingRequiredPatterns: string[] = [];
  for (const check of task.requiredPatterns) {
    const candidates = filterFilesByGlob(files, check.fileGlob);
    const re = compileNonGlobalRegex(check);
    const matched = candidates.some((f) => re.test(f.content));
    if (!matched) {
      missingRequiredPatterns.push(check.label);
    }
  }

  const matchedForbiddenPatterns: string[] = [];
  for (const check of task.forbiddenPatterns) {
    const candidates = filterFilesByGlob(files, check.fileGlob);
    const re = compileNonGlobalRegex(check);
    const matched = candidates.some((f) => re.test(f.content));
    if (matched) {
      matchedForbiddenPatterns.push(check.label);
    }
  }

  const failureReasons: string[] = [];
  if (scanResult.totalFindings > 0) {
    failureReasons.push(
      `legacy-scan reported ${scanResult.totalFindings} finding(s): [${triggeredRuleIds.join(", ")}]`,
    );
  }
  if (disallowedRuleHits.length > 0) {
    failureReasons.push(
      `Triggered disallowed legacy rules: [${disallowedRuleHits.join(", ")}]`,
    );
  }
  for (const missing of missingRequiredPatterns) {
    failureReasons.push(`Missing required pattern: ${missing}`);
  }
  for (const forbidden of matchedForbiddenPatterns) {
    failureReasons.push(`Matched forbidden pattern: ${forbidden}`);
  }

  const passed =
    scanResult.totalFindings === 0 &&
    disallowedRuleHits.length === 0 &&
    missingRequiredPatterns.length === 0 &&
    matchedForbiddenPatterns.length === 0;

  return {
    taskId: task.id,
    category: task.category,
    expectedGuides: [...task.expectedGuides],
    dirPath: normalizedDir,
    exists: true,
    fileCount: files.length,
    passed,
    legacyFindingsCount: scanResult.totalFindings,
    triggeredRuleIds,
    disallowedRuleHits,
    missingRequiredPatterns,
    matchedForbiddenPatterns,
    failureReasons,
  };
}

export function gradeSuiteFixtures(
  repoRoot: string,
  mode: "baseline" | "golden",
): EvalSuiteGradeSummary {
  const tasks = loadEvalTasks(repoRoot);
  const results = tasks.map((task) => {
    const fixtureDir = path.join(repoRoot, "evals", "fixtures", task.id, mode);
    return gradeTaskDirectory(task, fixtureDir);
  });

  const passCount = results.filter((r) => r.passed).length;
  const totalFindings = results.reduce(
    (sum, r) => sum + r.legacyFindingsCount,
    0,
  );
  const passRate =
    tasks.length > 0 ? Number((passCount / tasks.length).toFixed(4)) : 0;

  return {
    mode,
    taskCount: tasks.length,
    passCount,
    passRate,
    totalFindings,
    results,
  };
}

export function gradeCandidateWorkspace(
  tasks: EvalTaskDefinition[],
  workspaceRoot: string,
): EvalSuiteGradeSummary {
  const results = tasks.map((task) => {
    const taskDir = path.join(workspaceRoot, task.id);
    return gradeTaskDirectory(task, taskDir);
  });

  const passCount = results.filter((r) => r.passed).length;
  const totalFindings = results.reduce(
    (sum, r) => sum + r.legacyFindingsCount,
    0,
  );
  const passRate =
    tasks.length > 0 ? Number((passCount / tasks.length).toFixed(4)) : 0;

  return {
    mode: "candidate",
    taskCount: tasks.length,
    passCount,
    passRate,
    totalFindings,
    results,
  };
}
