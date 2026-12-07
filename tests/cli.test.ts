import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { FeatureGateError, retrieveUseCase } from "../src/rag/retrieve.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const BUILT_CLI = path.join(REPO_ROOT, "skills", "modern-dx-guidance", "modern-dx.mjs");
const BUILT_SEARCH = path.join(REPO_ROOT, "skills", "modern-dx-guidance", "search.mjs");
const BUILT_LEGACY_SCAN = path.join(REPO_ROOT, "skills", "modern-dx-guidance", "legacy-scan.mjs");
const ROOT_PKG = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8")) as {
  version: string;
};

interface CliRunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function runNodeScript(
  scriptPath: string,
  args: string[],
  options?: { cwd?: string; env?: NodeJS.ProcessEnv },
): CliRunResult {
  const result = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: options?.cwd ?? REPO_ROOT,
    env: options?.env ?? process.env,
    encoding: "utf8",
  });
  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

function runCli(
  args: string[],
  options?: { cwd?: string; env?: NodeJS.ProcessEnv },
): CliRunResult {
  return runNodeScript(BUILT_CLI, args, options);
}

function makeTempDir(prefix = "mdg-cli-test-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function assertSingleLinePerElementJsonArray(stdout: string): unknown[] {
  const trimmed = stdout.trimEnd();
  const parsed: unknown = JSON.parse(trimmed);
  assert.ok(Array.isArray(parsed), "stdout must parse as a JSON array");
  if (parsed.length === 0) {
    assert.equal(trimmed, "[]", "empty JSON array must serialize as []");
    return parsed;
  }
  const lines = trimmed.split(/\r?\n/);
  assert.equal(lines[0], "[", "JSON array must open with [ on its own line");
  assert.equal(lines[lines.length - 1], "]", "JSON array must close with ] on its own line");
  assert.equal(
    lines.length,
    parsed.length + 2,
    "JSON array must be formatted one element per line",
  );
  return parsed;
}

describe("CLI black-box behavior (built modern-dx.mjs)", () => {
  it("prints help for -h and --help and version for -v and --version", () => {
    for (const flag of ["-h", "--help"]) {
      const res = runCli([flag]);
      assert.equal(res.status, 0, `${flag} should exit 0`);
      assert.match(res.stdout, /search/);
      assert.match(res.stdout, /list/);
      assert.match(res.stdout, /retrieve/);
      assert.match(res.stdout, /legacy-scan/);
      assert.match(res.stdout, /security-scan/);
      assert.match(res.stdout, /wcag-scan/);
      assert.match(res.stdout, /install/);
    }

    for (const flag of ["-v", "--version"]) {
      const res = runCli([flag]);
      assert.equal(res.status, 0, `${flag} should exit 0`);
      assert.ok(
        res.stdout.includes(ROOT_PKG.version),
        `${flag} should print package version ${ROOT_PKG.version}, got: ${res.stdout}`,
      );
    }
  });

  it("search outputs single JSON.parse-able one-element-per-line array, max 10 items, and validates inputs", () => {
    const res = runCli(["search", "sitecore xm cloud content sdk"]);
    assert.equal(res.status, 0);
    const items = assertSingleLinePerElementJsonArray(res.stdout) as Array<Record<string, unknown>>;
    assert.ok(items.length >= 1 && items.length <= 10, "search should return 1..10 items");
    for (const item of items) {
      assert.deepEqual(Object.keys(item).sort(), ["description", "id"]);
      assert.equal(typeof item.id, "string");
      assert.equal(typeof item.description, "string");
    }

    const emptyRes = runCli(["search", "zzzznonexistentdxpquery987654"]);
    assert.equal(emptyRes.status, 0);
    const emptyItems = assertSingleLinePerElementJsonArray(emptyRes.stdout);
    assert.equal(emptyItems.length, 0);

    const missingQuery = runCli(["search"]);
    assert.equal(missingQuery.status, 1);

    const unknownFlag = runCli(["search", "dxp", "--not-a-real-flag"]);
    assert.equal(unknownFlag.status, 1);
  });

  it("search emits non-English query hint on stderr", () => {
    const res = runCli(["search", "デジタル体験プラットフォーム"]);
    assert.equal(res.status, 0);
    assertSingleLinePerElementJsonArray(res.stdout);
    assert.match(res.stderr, /Search queries must be in English/i);
  });

  it("list supports full listing, -c/--category filtering, --categories counts, and strict error codes", () => {
    const allRes = runCli(["list"]);
    assert.equal(allRes.status, 0);
    const allItems = assertSingleLinePerElementJsonArray(allRes.stdout) as Array<{
      id: string;
      description: string;
    }>;
    assert.equal(allItems.length, 59, "catalog must contain all 59 guides");
    for (const item of allItems) {
      assert.deepEqual(Object.keys(item).sort(), ["description", "id"]);
    }

    const singleCat = runCli(["list", "-c", "dxp"]);
    assert.equal(singleCat.status, 0);
    const dxpItems = assertSingleLinePerElementJsonArray(singleCat.stdout) as Array<{ id: string }>;
    assert.equal(dxpItems.length, 7);

    const presalesCat = runCli(["list", "-c", "agency-presales"]);
    assert.equal(presalesCat.status, 0);
    const presalesItems = assertSingleLinePerElementJsonArray(presalesCat.stdout) as Array<{ id: string }>;
    assert.equal(presalesItems.length, 4);
    assert.deepEqual(
      presalesItems.map((x) => x.id).sort(),
      [
        "agency-presales",
        "rfp-response-and-technical-proposals",
        "sow-estimation-and-architecture-reviews",
        "technical-discovery-and-platform-audits",
      ],
    );

    const deliveryCat = runCli(["list", "-c", "agency-delivery"]);
    assert.equal(deliveryCat.status, 0);
    const deliveryItems = assertSingleLinePerElementJsonArray(deliveryCat.stdout) as Array<{ id: string }>;
    assert.equal(deliveryItems.length, 9);
    assert.ok(deliveryItems.some((x) => x.id === "delivery-operations-and-engagement-governance"));
    assert.ok(deliveryItems.some((x) => x.id === "qa-release-management-and-cutover"));
    assert.ok(deliveryItems.some((x) => x.id === "client-onboarding-enablement-and-managed-services"));

    const practiceCat = runCli(["list", "-c", "agency-practice"]);
    assert.equal(practiceCat.status, 0);
    const practiceItems = assertSingleLinePerElementJsonArray(practiceCat.stdout) as Array<{ id: string }>;
    assert.equal(practiceItems.length, 4);
    assert.deepEqual(
      practiceItems.map((x) => x.id).sort(),
      [
        "agency-practice",
        "knowledge-management-and-partner-cosell",
        "reusable-accelerators-and-ip-governance",
        "staffing-utilization-and-capacity-planning",
      ],
    );

    const multiCatComma = runCli(["list", "--category", "privacy,analytics,privacy"]);
    assert.equal(multiCatComma.status, 0);
    const multiCatRepeat = runCli(["list", "-c", "privacy", "-c", "analytics"]);
    assert.equal(multiCatRepeat.status, 0);
    assert.equal(multiCatComma.stdout, multiCatRepeat.stdout);
    const multiItems = assertSingleLinePerElementJsonArray(multiCatComma.stdout) as Array<{ id: string }>;
    assert.equal(multiItems.length, 9);

    const catsRes = runCli(["list", "--categories"]);
    assert.equal(catsRes.status, 0);
    const cats = assertSingleLinePerElementJsonArray(catsRes.stdout) as Array<{
      category: string;
      count: number;
    }>;
    assert.equal(cats.length, 11);
    for (let i = 1; i < cats.length; i++) {
      const prev = cats[i - 1];
      const curr = cats[i];
      const sorted =
        prev.count > curr.count ||
        (prev.count === curr.count && prev.category.localeCompare(curr.category) <= 0);
      assert.ok(sorted, `categories must be sorted by count desc then category asc: ${JSON.stringify(cats)}`);
    }

    const unknownCat = runCli(["list", "-c", "nonexistent-category"]);
    assert.equal(unknownCat.status, 1);
    assert.equal(unknownCat.stdout, "");
    assert.match(unknownCat.stderr, /agency-delivery/);

    const missingVal = runCli(["list", "-c"]);
    assert.equal(missingVal.status, 1);
    assert.equal(missingVal.stdout, "");

    const combinedFlags = runCli(["list", "--categories", "-c", "dxp"]);
    assert.equal(combinedFlags.status, 1);
    assert.equal(combinedFlags.stdout, "");

    const extraPositional = runCli(["list", "unexpected-arg"]);
    assert.equal(extraPositional.status, 1);
    assert.equal(extraPositional.stdout, "");
  });

  it("retrieve handles multi-ID parsing, deduplication, .mdgrc deliveryProfile banner, and large-output temp spill", () => {
    const tmpDir = makeTempDir("mdg-retrieve-");
    const env = { ...process.env, HOME: tmpDir, USERPROFILE: tmpDir };
    const spilledFiles: string[] = [];

    try {
      const single = runCli(["retrieve", "dxp"], { cwd: tmpDir, env });
      assert.equal(single.status, 0);
      assert.match(single.stdout, /^--- Guide for dxp ---\n/);

      for (const agencyGuideId of [
        "agency-presales",
        "delivery-operations-and-engagement-governance",
        "agency-practice",
      ]) {
        const agencyRes = runCli(["retrieve", agencyGuideId], { cwd: tmpDir, env });
        assert.equal(agencyRes.status, 0, `retrieve ${agencyGuideId} failed: ${agencyRes.stderr}`);
        let agencyBody = agencyRes.stdout;
        const agencySpill = agencyBody.match(/saved to ([^\r\n]+) to prevent CLI stdout truncation/i);
        if (agencySpill) {
          const spillPath = agencySpill[1].trim();
          spilledFiles.push(spillPath);
          agencyBody = fs.readFileSync(spillPath, "utf8");
        }
        assert.match(agencyBody, new RegExp(`--- Guide for ${agencyGuideId} ---`));
        assert.match(agencyBody, /### Internal Role Responsibilities/);
        assert.match(agencyBody, /### Client-Facing Role Responsibilities/);
      }

      const multi = runCli(["retrieve", '"dxp", commerce; dxp'], { cwd: tmpDir, env });
      assert.equal(multi.status, 0);
      const multiSpillMatch = multi.stdout.match(/saved to ([^\r\n]+) to prevent CLI stdout truncation/i);
      let multiBody = multi.stdout;
      if (multiSpillMatch) {
        const multiSpillPath = multiSpillMatch[1].trim();
        spilledFiles.push(multiSpillPath);
        multiBody = fs.readFileSync(multiSpillPath, "utf8");
      }
      const dxpHeaderCount = multiBody.split("--- Guide for dxp ---").length - 1;
      const commerceHeaderCount = multiBody.split("--- Guide for commerce ---").length - 1;
      assert.equal(dxpHeaderCount, 1, "duplicate guide IDs should be deduplicated");
      assert.equal(commerceHeaderCount, 1);
      assert.ok(
        multiBody.indexOf("--- Guide for dxp ---") < multiBody.indexOf("--- Guide for commerce ---"),
        "first-seen order must be preserved",
      );

      const leadingDash = runCli(["retrieve", "-dxp"], { cwd: tmpDir, env });
      assert.equal(leadingDash.status, 1);

      const badProfile = runCli(["set-delivery-profile", "invalid-profile"], { cwd: tmpDir, env });
      assert.equal(badProfile.status, 1);

      const setProfile = runCli(["set-delivery-profile", "enterprise"], { cwd: tmpDir, env });
      assert.equal(setProfile.status, 0);
      const rcContent = JSON.parse(fs.readFileSync(path.join(tmpDir, ".mdgrc"), "utf8")) as {
        deliveryProfile?: string;
      };
      assert.equal(rcContent.deliveryProfile, "enterprise");

      const withBanner = runCli(["retrieve", "dxp"], { cwd: tmpDir, env });
      assert.equal(withBanner.status, 0);
      assert.match(withBanner.stdout, />\s*\[!IMPORTANT\]/);
      assert.match(withBanner.stdout, /enterprise/i);

      // Trigger > 9500 bytes spill when stdout is a pipe (not redirected to a file)
      const largeIds = "dxp,commerce,analytics,cdp,personalization,privacy,crm-integrations,technical-seo";
      const spilled = runCli(["retrieve", largeIds], { cwd: tmpDir, env });
      assert.equal(spilled.status, 0);
      const spillMatch = spilled.stdout.match(/saved to ([^\r\n]+) to prevent CLI stdout truncation/i);
      assert.ok(
        spillMatch,
        `Expected >9500 byte output to spill to os.tmpdir(), got stdout:\n${spilled.stdout.slice(0, 400)}`,
      );
      const spilledPath = spillMatch[1].trim();
      spilledFiles.push(spilledPath);
      const resolvedTmp = fs.realpathSync(os.tmpdir());
      const resolvedSpill = fs.realpathSync(spilledPath);
      assert.ok(
        resolvedSpill.startsWith(resolvedTmp),
        `Spilled file ${resolvedSpill} must reside inside os.tmpdir() ${resolvedTmp}`,
      );
      const spilledBody = fs.readFileSync(spilledPath, "utf8");
      assert.ok(Buffer.byteLength(spilledBody, "utf8") > 9500);
      assert.match(spilledBody, /--- Guide for dxp ---/);
      assert.match(spilledBody, /--- Guide for technical-seo ---/);

      // When stdout IS redirected to a file, write full markdown directly without spill notice
      const redirectedPath = path.join(tmpDir, "redirected.md");
      const fd = fs.openSync(redirectedPath, "w");
      try {
        const redirectedRes = spawnSync(process.execPath, [BUILT_CLI, "retrieve", largeIds], {
          cwd: tmpDir,
          env,
          stdio: ["ignore", fd, "pipe"],
          encoding: "utf8",
        });
        assert.equal(redirectedRes.status, 0);
      } finally {
        fs.closeSync(fd);
      }
      const redirectedBody = fs.readFileSync(redirectedPath, "utf8");
      assert.ok(Buffer.byteLength(redirectedBody, "utf8") > 9500);
      assert.doesNotMatch(redirectedBody, /to prevent CLI stdout truncation/);
      assert.match(redirectedBody, /--- Guide for dxp ---/);
      assert.match(redirectedBody, /--- Guide for technical-seo ---/);
    } finally {
      for (const f of spilledFiles) {
        fs.rmSync(f, { force: true });
      }
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("enforces FeatureGateError via retrieveUseCase entryOverride and unlocks with set-allow-preview-features", async () => {
    const tmpDir = makeTempDir("mdg-feature-gate-");
    const prevHome = process.env.HOME;
    const prevUserProfile = process.env.USERPROFILE;
    process.env.HOME = tmpDir;
    process.env.USERPROFILE = tmpDir;

    try {
      await assert.rejects(
        () =>
          retrieveUseCase("dxp", {
            cwd: tmpDir,
            entryOverride: { previewFeature: true },
          }),
        (err: unknown) => {
          assert.ok(err instanceof FeatureGateError, "must throw FeatureGateError");
          assert.match(err.message, /set-allow-preview-features/);
          return true;
        },
      );

      const unlockRes = runCli(["set-allow-preview-features"], {
        cwd: tmpDir,
        env: { ...process.env, HOME: tmpDir, USERPROFILE: tmpDir },
      });
      assert.equal(unlockRes.status, 0);
      const rc = JSON.parse(fs.readFileSync(path.join(tmpDir, ".mdgrc"), "utf8")) as {
        allowPreviewFeatures?: boolean;
      };
      assert.equal(rc.allowPreviewFeatures, true);

      const content = await retrieveUseCase("dxp", {
        cwd: tmpDir,
        entryOverride: { previewFeature: true },
      });
      assert.match(content, /--- Guide for dxp ---/);
    } finally {
      if (prevHome === undefined) {
        delete process.env.HOME;
      } else {
        process.env.HOME = prevHome;
      }
      if (prevUserProfile === undefined) {
        delete process.env.USERPROFILE;
      } else {
        process.env.USERPROFILE = prevUserProfile;
      }
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("handles --skill-version mismatch warning, --telemetry flags, and standalone entrypoints", () => {
    const skillVersion = fs
      .readFileSync(path.join(REPO_ROOT, "skills", "modern-dx-guidance", "skill-version.txt"), "utf8")
      .trim();

    const matching = runCli(["list", "-c", "dxp", "--skill-version", skillVersion]);
    assert.equal(matching.status, 0);
    assert.equal(matching.stderr.trim(), "");

    const mismatched = runCli(["list", "-c", "dxp", "--skill-version", "0.0.0-outdated"]);
    assert.equal(mismatched.status, 0);
    assert.ok(mismatched.stderr.trim().length > 0, "mismatched --skill-version must warn on stderr");

    assert.equal(runCli(["list", "--telemetry=false"]).status, 0);
    assert.equal(runCli(["list", "--telemetry=true"]).status, 0);
    assert.equal(runCli(["list", "--telemetry=invalid"]).status, 1);

    const searchEntry = runNodeScript(BUILT_SEARCH, ["google consent mode v2"]);
    assert.equal(searchEntry.status, 0);
    const searchItems = assertSingleLinePerElementJsonArray(searchEntry.stdout);
    assert.ok(searchItems.length >= 1);

    const tmpScanDir = makeTempDir("mdg-scan-entry-");
    try {
      fs.writeFileSync(path.join(tmpScanDir, "sample.ts"), "export const ok = true;\n", "utf8");
      const scanEntry = runNodeScript(BUILT_LEGACY_SCAN, [tmpScanDir, "--json"]);
      assert.equal(scanEntry.status, 0);
      const parsed = JSON.parse(scanEntry.stdout) as { totalFindings: number };
      assert.equal(parsed.totalFindings, 0);
    } finally {
      fs.rmSync(tmpScanDir, { recursive: true, force: true });
    }
  });
});
