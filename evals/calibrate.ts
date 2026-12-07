import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  gradeSuiteFixtures,
  loadEvalTasks,
  type EvalSuiteGradeSummary,
} from "./grader.ts";

export interface EvalTaskCalibrationRecord {
  id: string;
  category: string;
  expectedGuides: string[];
  baselinePassed: boolean;
  baselineFindings: number;
  goldenPassed: boolean;
  goldenFindings: number;
}

export interface EvalResultsArtifact {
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
  tasks: EvalTaskCalibrationRecord[];
  runs: unknown[];
}

function readCorpusVersion(repoRoot: string): string {
  const pkgPath = path.join(repoRoot, "package.json");
  if (!existsSync(pkgPath)) {
    return "1.0.0";
  }
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { version?: unknown };
    return typeof pkg.version === "string" && pkg.version.trim().length > 0
      ? pkg.version.trim()
      : "1.0.0";
  } catch {
    return "1.0.0";
  }
}

export function buildCalibrationPayload(
  repoRoot: string,
  baseline: EvalSuiteGradeSummary,
  golden: EvalSuiteGradeSummary,
  existingRuns: unknown[] = [],
): EvalResultsArtifact {
  const calibrated =
    baseline.taskCount > 0 &&
    baseline.passCount === 0 &&
    baseline.passRate === 0 &&
    golden.passCount === golden.taskCount &&
    golden.passRate === 1 &&
    golden.totalFindings === 0;

  const tasks: EvalTaskCalibrationRecord[] = baseline.results.map((b, idx) => {
    const g = golden.results[idx];
    return {
      id: b.taskId,
      category: b.category,
      expectedGuides: b.expectedGuides,
      baselinePassed: b.passed,
      baselineFindings: b.legacyFindingsCount,
      goldenPassed: g.passed,
      goldenFindings: g.legacyFindingsCount,
    };
  });

  return {
    schemaVersion: "1.0.0",
    generatedAt: new Date().toISOString(),
    corpusVersion: readCorpusVersion(repoRoot),
    taskCount: tasks.length,
    calibration: {
      baselinePassCount: baseline.passCount,
      baselinePassRate: baseline.passRate,
      goldenPassCount: golden.passCount,
      goldenPassRate: golden.passRate,
      calibrated,
    },
    tasks,
    runs: existingRuns,
  };
}

export function validateResultsParity(
  resultsPath: string,
  expected: EvalResultsArtifact,
): string[] {
  const errors: string[] = [];
  if (!existsSync(resultsPath)) {
    errors.push(`Missing evals/results.json at ${resultsPath}`);
    return errors;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(resultsPath, "utf8")) as unknown;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(`Invalid JSON in evals/results.json: ${msg}`);
    return errors;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    errors.push("evals/results.json must be a JSON object");
    return errors;
  }

  const obj = parsed as Partial<EvalResultsArtifact>;
  if (obj.schemaVersion !== "1.0.0") {
    errors.push(`Expected schemaVersion "1.0.0", got ${String(obj.schemaVersion)}`);
  }
  if (
    typeof obj.generatedAt !== "string" ||
    Number.isNaN(Date.parse(obj.generatedAt))
  ) {
    errors.push(`Invalid generatedAt timestamp: ${String(obj.generatedAt)}`);
  }
  if (obj.corpusVersion !== expected.corpusVersion) {
    errors.push(
      `Expected corpusVersion "${expected.corpusVersion}", got ${String(obj.corpusVersion)}`,
    );
  }
  if (obj.taskCount !== expected.taskCount) {
    errors.push(
      `Expected taskCount ${expected.taskCount}, got ${String(obj.taskCount)}`,
    );
  }
  if (!Array.isArray(obj.runs)) {
    errors.push('evals/results.json "runs" must be an array');
  }

  if (!obj.calibration || typeof obj.calibration !== "object") {
    errors.push('evals/results.json missing "calibration" object');
  } else {
    const cal = obj.calibration;
    if (cal.baselinePassCount !== expected.calibration.baselinePassCount) {
      errors.push(
        `calibration.baselinePassCount mismatch: expected ${expected.calibration.baselinePassCount}, got ${String(cal.baselinePassCount)}`,
      );
    }
    if (cal.baselinePassRate !== expected.calibration.baselinePassRate) {
      errors.push(
        `calibration.baselinePassRate mismatch: expected ${expected.calibration.baselinePassRate}, got ${String(cal.baselinePassRate)}`,
      );
    }
    if (cal.goldenPassCount !== expected.calibration.goldenPassCount) {
      errors.push(
        `calibration.goldenPassCount mismatch: expected ${expected.calibration.goldenPassCount}, got ${String(cal.goldenPassCount)}`,
      );
    }
    if (cal.goldenPassRate !== expected.calibration.goldenPassRate) {
      errors.push(
        `calibration.goldenPassRate mismatch: expected ${expected.calibration.goldenPassRate}, got ${String(cal.goldenPassRate)}`,
      );
    }
    if (cal.calibrated !== true) {
      errors.push(`calibration.calibrated must be true, got ${String(cal.calibrated)}`);
    }
  }

  if (!Array.isArray(obj.tasks)) {
    errors.push('evals/results.json "tasks" must be an array');
  } else if (obj.tasks.length !== expected.tasks.length) {
    errors.push(
      `evals/results.json tasks length mismatch: expected ${expected.tasks.length}, got ${obj.tasks.length}`,
    );
  } else {
    for (let i = 0; i < expected.tasks.length; i++) {
      const exp = expected.tasks[i];
      const act = obj.tasks[i];
      if (!act || typeof act !== "object") {
        errors.push(`tasks[${i}] is not an object`);
        continue;
      }
      if (
        act.id !== exp.id ||
        act.category !== exp.category ||
        JSON.stringify(act.expectedGuides) !== JSON.stringify(exp.expectedGuides) ||
        act.baselinePassed !== exp.baselinePassed ||
        act.baselineFindings !== exp.baselineFindings ||
        act.goldenPassed !== exp.goldenPassed ||
        act.goldenFindings !== exp.goldenFindings
      ) {
        errors.push(
          `tasks[${i}] (${exp.id}) does not match live calibration results`,
        );
      }
    }
  }

  return errors;
}

export function runCalibration(options: {
  repoRoot: string;
  checkOnly: boolean;
}): {
  ok: boolean;
  artifact: EvalResultsArtifact;
  errors: string[];
} {
  const { repoRoot, checkOnly } = options;
  const tasks = loadEvalTasks(repoRoot);
  const baseline = gradeSuiteFixtures(repoRoot, "baseline");
  const golden = gradeSuiteFixtures(repoRoot, "golden");

  const errors: string[] = [];

  if (tasks.length === 0) {
    errors.push("evals/tasks.json contains 0 tasks");
  }

  for (const res of baseline.results) {
    if (res.passed) {
      errors.push(
        `Baseline fixture unexpectedly passed for task "${res.taskId}"`,
      );
    }
  }

  for (const res of golden.results) {
    if (!res.passed) {
      errors.push(
        `Golden fixture failed for task "${res.taskId}": ${res.failureReasons.join("; ")}`,
      );
    }
  }

  if (baseline.passRate !== 0) {
    errors.push(
      `Expected baselinePassRate === 0, got ${baseline.passRate} (${baseline.passCount}/${baseline.taskCount})`,
    );
  }
  if (golden.passRate !== 1 || golden.totalFindings !== 0) {
    errors.push(
      `Expected goldenPassRate === 1 with 0 findings, got ${golden.passRate} (${golden.passCount}/${golden.taskCount}, ${golden.totalFindings} findings)`,
    );
  }

  const resultsPath = path.join(repoRoot, "evals", "results.json");
  let existingRuns: unknown[] = [];
  if (existsSync(resultsPath)) {
    try {
      const parsed = JSON.parse(readFileSync(resultsPath, "utf8")) as {
        runs?: unknown;
      };
      if (Array.isArray(parsed.runs)) {
        existingRuns = parsed.runs;
      }
    } catch {
      existingRuns = [];
    }
  }

  const artifact = buildCalibrationPayload(
    repoRoot,
    baseline,
    golden,
    existingRuns,
  );

  if (checkOnly) {
    errors.push(...validateResultsParity(resultsPath, artifact));
  } else if (errors.length === 0) {
    writeFileSync(
      resultsPath,
      JSON.stringify(artifact, null, 2) + "\n",
      "utf8",
    );
  }

  return {
    ok: errors.length === 0,
    artifact,
    errors,
  };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === import.meta.filename
) {
  const args = process.argv.slice(2);
  let checkOnly = false;

  for (const arg of args) {
    if (arg === "--check") {
      checkOnly = true;
    } else if (arg === "--help" || arg === "-h") {
      process.stdout.write(
        "Usage: node evals/calibrate.ts [--check]\n\n" +
          "  --check   Verify baseline (0%) & golden (100%) calibration and evals/results.json parity without modifying files.\n",
      );
      process.exit(0);
    } else {
      process.stderr.write(`Unknown argument: ${arg}\n`);
      process.exit(1);
    }
  }

  const repoRoot = path.resolve(import.meta.dirname, "..");
  const result = runCalibration({ repoRoot, checkOnly });

  if (!result.ok) {
    process.stderr.write(
      `Eval calibration ${checkOnly ? "check " : ""}failed:\n` +
        result.errors.map((e) => `  - ${e}`).join("\n") +
        "\n",
    );
    process.exitCode = 1;
  } else {
    const { calibration, taskCount } = result.artifact;
    const modeLabel = checkOnly ? "Check passed" : "Calibrated evals/results.json";
    process.stdout.write(
      `${modeLabel}: ${taskCount} tasks | baseline ${calibration.baselinePassCount}/${taskCount} (${Math.round(calibration.baselinePassRate * 100)}%) | golden ${calibration.goldenPassCount}/${taskCount} (${Math.round(calibration.goldenPassRate * 100)}%, 0 findings).\n`,
    );
  }
}
