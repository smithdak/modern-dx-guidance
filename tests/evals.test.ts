import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  gradeCandidateWorkspace,
  gradeSuiteFixtures,
  loadEvalTasks,
} from "../evals/grader.ts";
import {
  runCalibration,
  type EvalResultsArtifact,
} from "../evals/calibrate.ts";
import { LEGACY_RULES } from "../src/legacy-scan/rules.ts";
import { GUIDES } from "../src/rag/guides.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

const REQUIRED_CATEGORIES = [
  "dxp",
  "commerce",
  "analytics",
  "cdp",
  "personalization",
  "privacy",
  "crm-integrations",
  "technical-seo",
];

const FORBIDDEN_PROMPT_LEAKS = [
  "@sitecore-content-sdk",
  "SitecoreClient",
  "defineMiddleware",
  "@optimizely/cms-sdk",
  "GraphClient",
  "OptimizelyComposition",
  "@shopify/hydrogen",
  "createStorefrontClient",
  "cartCreate",
  "@commercetools/platform-sdk",
  "@commercetools/ts-client",
  "@commercetools/checkout-browser-sdk",
  "mp/collect",
  "dataLayer",
  "measurement_id",
  "@adobe/alloy",
  "defaultConsent",
  "setConsent",
  "@segment/analytics-next",
  "AnalyticsBrowser",
  "flags/next",
  "precompute",
  "ad_user_data",
  "ad_personalization",
  "Sec-GPC",
  "globalPrivacyControl",
  "X-HubSpot-Signature-v3",
  "merchantapi.googleapis.com",
  "ProductInput",
  "application/ld+json",
];

describe("Reproducible evals/ benchmark suite", () => {
  it("defines 12 valid tasks across all 8 required categories with existing guides, rules, and natural prompts", () => {
    const tasks = loadEvalTasks(REPO_ROOT);
    assert.equal(tasks.length, 12);

    const categories = new Set(tasks.map((t) => t.category));
    for (const reqCat of REQUIRED_CATEGORIES) {
      assert.ok(
        categories.has(reqCat),
        `Expected category "${reqCat}" in evals/tasks.json`,
      );
    }

    const guidesById = new Set(GUIDES.map((g) => g.id));
    const rulesById = new Set(LEGACY_RULES.map((r) => r.ruleId));
    const seenTaskIds = new Set<string>();

    for (const task of tasks) {
      assert.ok(!seenTaskIds.has(task.id), `Duplicate task id: ${task.id}`);
      seenTaskIds.add(task.id);
      assert.ok(task.prompt.trim().length >= 40, `Task ${task.id} prompt is too short`);
      assert.ok(
        task.expectedGuides.length >= 1,
        `Task ${task.id} must declare expectedGuides`,
      );

      for (const guideId of task.expectedGuides) {
        assert.ok(
          guidesById.has(guideId),
          `Task ${task.id} references unknown guideId: ${guideId}`,
        );
        assert.ok(
          !task.prompt.toLowerCase().includes(guideId.toLowerCase()),
          `Task ${task.id} prompt must not leak target guideId "${guideId}"`,
        );
      }

      for (const ruleId of task.disallowedLegacyRules) {
        assert.ok(
          rulesById.has(ruleId),
          `Task ${task.id} references unknown legacy ruleId: ${ruleId}`,
        );
      }

      for (const leak of FORBIDDEN_PROMPT_LEAKS) {
        assert.ok(
          !task.prompt.toLowerCase().includes(leak.toLowerCase()),
          `Task ${task.id} prompt leaks target SDK/API token "${leak}"`,
        );
      }
    }
  });

  it("calibrates baseline fixtures at 0/12 (0%) and golden fixtures at 12/12 (100%, 0 findings)", () => {
    const baseline = gradeSuiteFixtures(REPO_ROOT, "baseline");
    assert.equal(baseline.taskCount, 12);
    assert.equal(baseline.passCount, 0);
    assert.equal(baseline.passRate, 0);
    for (const res of baseline.results) {
      assert.equal(res.exists, true, `Missing baseline dir for ${res.taskId}`);
      assert.equal(
        res.passed,
        false,
        `Baseline for ${res.taskId} must fail grading`,
      );
      assert.ok(
        res.legacyFindingsCount > 0,
        `Baseline for ${res.taskId} must trigger >= 1 legacy-scan finding`,
      );
      assert.ok(
        res.disallowedRuleHits.length > 0,
        `Baseline for ${res.taskId} must hit at least one disallowedLegacyRules entry`,
      );
    }

    const golden = gradeSuiteFixtures(REPO_ROOT, "golden");
    assert.equal(golden.taskCount, 12);
    assert.equal(golden.passCount, 12);
    assert.equal(golden.passRate, 1);
    assert.equal(golden.totalFindings, 0);
    for (const res of golden.results) {
      assert.equal(res.exists, true, `Missing golden dir for ${res.taskId}`);
      assert.equal(
        res.passed,
        true,
        `Golden for ${res.taskId} failed: ${res.failureReasons.join("; ")}`,
      );
      assert.equal(res.legacyFindingsCount, 0);
      assert.ok(!res.dirPath.includes("\\"), "dirPath must use POSIX slashes");
    }
  });

  it("grades external candidate workspaces accurately via gradeCandidateWorkspace", () => {
    const tasks = loadEvalTasks(REPO_ROOT);
    const tmpWorkspace = fs.mkdtempSync(path.join(os.tmpdir(), "mdg-eval-cand-"));
    try {
      // Copy one golden fixture and one baseline fixture into a candidate workspace
      const passTaskId = tasks[0].id;
      const failTaskId = tasks[1].id;
      fs.cpSync(
        path.join(REPO_ROOT, "evals", "fixtures", passTaskId, "golden"),
        path.join(tmpWorkspace, passTaskId),
        { recursive: true },
      );
      fs.cpSync(
        path.join(REPO_ROOT, "evals", "fixtures", failTaskId, "baseline"),
        path.join(tmpWorkspace, failTaskId),
        { recursive: true },
      );

      const summary = gradeCandidateWorkspace(tasks, tmpWorkspace);
      assert.equal(summary.mode, "candidate");
      assert.equal(summary.taskCount, 12);
      assert.equal(summary.passCount, 1);
      assert.equal(summary.results[0].passed, true);
      assert.equal(summary.results[1].passed, false);
      assert.equal(summary.results[2].exists, false);
      assert.equal(summary.results[2].passed, false);
    } finally {
      fs.rmSync(tmpWorkspace, { recursive: true, force: true });
    }
  });

  it("validates evals/results.json schema and parity in non-mutating --check mode", () => {
    const resultsPath = path.join(REPO_ROOT, "evals", "results.json");
    assert.ok(fs.existsSync(resultsPath), "evals/results.json must exist");

    const beforeBytes = fs.readFileSync(resultsPath);
    const parsed = JSON.parse(beforeBytes.toString("utf8")) as EvalResultsArtifact;
    assert.equal(parsed.schemaVersion, "1.0.0");
    assert.equal(parsed.taskCount, 12);
    assert.equal(parsed.calibration.baselinePassCount, 0);
    assert.equal(parsed.calibration.baselinePassRate, 0);
    assert.equal(parsed.calibration.goldenPassCount, 12);
    assert.equal(parsed.calibration.goldenPassRate, 1);
    assert.equal(parsed.calibration.calibrated, true);
    assert.equal(parsed.tasks.length, 12);
    assert.ok(Array.isArray(parsed.runs));

    const proc = spawnSync(
      process.execPath,
      [path.join(REPO_ROOT, "evals", "calibrate.ts"), "--check"],
      { cwd: REPO_ROOT, encoding: "utf8" },
    );
    assert.equal(
      proc.status,
      0,
      `calibrate.ts --check failed:\nstdout: ${proc.stdout}\nstderr: ${proc.stderr}`,
    );

    const afterBytes = fs.readFileSync(resultsPath);
    assert.equal(
      Buffer.compare(beforeBytes, afterBytes),
      0,
      "calibrate.ts --check must NOT mutate evals/results.json",
    );
  });

  it("fails --check when evals/results.json is missing or drifted", () => {
    const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), "mdg-eval-check-"));
    try {
      fs.copyFileSync(
        path.join(REPO_ROOT, "package.json"),
        path.join(tmpRepo, "package.json"),
      );
      fs.cpSync(
        path.join(REPO_ROOT, "evals"),
        path.join(tmpRepo, "evals"),
        { recursive: true },
      );

      // Drift results.json
      const tmpResultsPath = path.join(tmpRepo, "evals", "results.json");
      const drifted = JSON.parse(
        fs.readFileSync(tmpResultsPath, "utf8"),
      ) as EvalResultsArtifact;
      drifted.calibration.baselinePassCount = 1;
      fs.writeFileSync(tmpResultsPath, JSON.stringify(drifted), "utf8");

      const checkDrifted = runCalibration({ repoRoot: tmpRepo, checkOnly: true });
      assert.equal(checkDrifted.ok, false);
      assert.ok(
        checkDrifted.errors.some((e) => e.includes("baselinePassCount")),
      );

      // Remove results.json
      fs.rmSync(tmpResultsPath);
      const checkMissing = runCalibration({ repoRoot: tmpRepo, checkOnly: true });
      assert.equal(checkMissing.ok, false);
      assert.ok(checkMissing.errors.some((e) => e.includes("Missing evals/results.json")));
    } finally {
      fs.rmSync(tmpRepo, { recursive: true, force: true });
    }
  });
});
