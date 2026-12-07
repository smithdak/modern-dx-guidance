import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const BUILT_CLI = path.join(REPO_ROOT, "skills", "modern-dx-guidance", "modern-dx.mjs");

const EXPECTED_ALL_SKILLS = [
  "modern-dx-guidance",
  "modern-web-guidance",
  "dxp-platform-architecture",
  "composable-commerce-checkout",
  "martech-privacy-telemetry",
  "agency-consulting-operations",
] as const;

const EXPECTED_DX_ONLY_SKILLS = [
  "modern-dx-guidance",
  "dxp-platform-architecture",
  "composable-commerce-checkout",
  "martech-privacy-telemetry",
  "agency-consulting-operations",
] as const;

const AGENT_SKILL_DIRS: ReadonlyArray<{ agent: string; relDir: string }> = [
  { agent: "agents", relDir: path.join(".agents", "skills") },
  { agent: "antigravity", relDir: path.join(".agents", "skills") },
  { agent: "claude", relDir: path.join(".claude", "skills") },
  { agent: "cursor", relDir: path.join(".cursor", "skills") },
  { agent: "codex", relDir: path.join(".codex", "skills") },
  { agent: "copilot", relDir: path.join(".github", "skills") },
  { agent: "gemini", relDir: path.join(".gemini", "skills") },
];

const ALL_UNIQUE_AGENT_DIRS = [
  path.join(".agents", "skills"),
  path.join(".claude", "skills"),
  path.join(".cursor", "skills"),
  path.join(".codex", "skills"),
  path.join(".github", "skills"),
  path.join(".gemini", "skills"),
];

function makeTempDir(prefix = "mdg-e2e-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function runScript(
  scriptPath: string,
  args: string[],
  options?: { cwd?: string; env?: NodeJS.ProcessEnv },
): { status: number | null; stdout: string; stderr: string } {
  const res = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: options?.cwd ?? REPO_ROOT,
    env: options?.env ?? process.env,
    encoding: "utf8",
  });
  return {
    status: res.status,
    stdout: res.stdout ?? "",
    stderr: res.stderr ?? "",
  };
}

describe("Installer E2E in fresh isolated temporary workspaces", () => {
  it("installs unified modern-dx-guidance + modern-web-guidance into --target and runs both offline", () => {
    const tmpWorkspace = makeTempDir("mdg-e2e-isolated-");
    const env = { ...process.env, HOME: tmpWorkspace, USERPROFILE: tmpWorkspace, DISABLE_TELEMETRY: "1" };

    try {
      const installRes = runScript(
        BUILT_CLI,
        ["install", "--target", tmpWorkspace, "--yes"],
        { cwd: tmpWorkspace, env },
      );
      assert.equal(installRes.status, 0, `install failed:\n${installRes.stderr}\n${installRes.stdout}`);

      const installedDir = path.join(tmpWorkspace, ".agents", "skills", "modern-dx-guidance");
      const installedCli = path.join(installedDir, "modern-dx.mjs");
      assert.ok(fs.existsSync(path.join(installedDir, "SKILL.md")), "installed SKILL.md must exist");
      assert.ok(fs.existsSync(installedCli), "installed modern-dx.mjs must exist");
      assert.ok(fs.existsSync(path.join(installedDir, "package.json")), "installed package.json must exist");
      assert.ok(fs.existsSync(path.join(installedDir, "gen", "guides.json")), "installed gen/guides.json must exist");
      assert.ok(
        fs.existsSync(path.join(installedDir, "gen", "search-index.json.gz")),
        "installed gen/search-index.json.gz must exist",
      );

      // Verify vendored modern-web-guidance is installed alongside DX and executes offline
      const installedWebDir = path.join(tmpWorkspace, ".agents", "skills", "modern-web-guidance");
      const installedWebCli = path.join(installedWebDir, "modern-web.mjs");
      assert.ok(fs.existsSync(path.join(installedWebDir, "SKILL.md")), "installed web SKILL.md must exist");
      assert.ok(fs.existsSync(installedWebCli), "installed modern-web.mjs must exist");
      assert.ok(
        fs.existsSync(path.join(installedWebDir, "gen", "guides.json")),
        "installed web gen/guides.json must exist",
      );
      assert.equal(
        fs.existsSync(path.join(tmpWorkspace, ".agents", "skills", "agency-consulting-operations")),
        false,
        "default unified install must install only modern-dx-guidance + modern-web-guidance unless --all or --skill is passed",
      );

      const webSearchRes = runScript(installedWebCli, ["search", "dialog modal"], {
        cwd: tmpWorkspace,
        env,
      });
      assert.equal(webSearchRes.status, 0, `isolated web search failed: ${webSearchRes.stderr}`);
      const webSearchParsed = JSON.parse(webSearchRes.stdout) as Array<{ id: string }>;
      assert.ok(webSearchParsed.length >= 1, "isolated modern-web.mjs search must return matches");

      // Run all core commands strictly inside tmpWorkspace with installedCli
      const searchRes = runScript(installedCli, ["search", "google consent mode v2"], {
        cwd: tmpWorkspace,
        env,
      });
      assert.equal(searchRes.status, 0, `isolated search failed: ${searchRes.stderr}`);
      const searchParsed = JSON.parse(searchRes.stdout) as Array<{ id: string }>;
      assert.ok(searchParsed.some((x) => x.id === "google-consent-mode-v2"));

      const listRes = runScript(installedCli, ["list"], { cwd: tmpWorkspace, env });
      assert.equal(listRes.status, 0, `isolated list failed: ${listRes.stderr}`);
      const listParsed = JSON.parse(listRes.stdout) as Array<{ id: string }>;
      assert.equal(listParsed.length, 56);

      const retrieveRes = runScript(installedCli, ["retrieve", "google-consent-mode-v2"], {
        cwd: tmpWorkspace,
        env,
      });
      assert.equal(retrieveRes.status, 0, `isolated retrieve failed: ${retrieveRes.stderr}`);
      let retrieveBody = retrieveRes.stdout;
      const retrieveSpill = retrieveBody.match(
        /saved to ([^\r\n]+) to prevent CLI stdout truncation/i,
      );
      if (retrieveSpill) {
        const spillPath = retrieveSpill[1].trim();
        try {
          retrieveBody = fs.readFileSync(spillPath, "utf8");
        } finally {
          fs.rmSync(spillPath, { force: true });
        }
      }
      assert.match(retrieveBody, /--- Guide for google-consent-mode-v2 ---/);

      // Create fixture source file inside tmpWorkspace and verify legacy-scan ignores installed .agents/skills/
      const srcFile = path.join(tmpWorkspace, "src", "tracking.ts");
      fs.mkdirSync(path.dirname(srcFile), { recursive: true });
      fs.writeFileSync(
        srcFile,
        `export const url = "https://api.hubapi.com/contacts/v1/lists/all/contacts/all?hapikey=secret";\n`,
        "utf8",
      );

      const scanRes = runScript(installedCli, ["legacy-scan", ".", "--json"], {
        cwd: tmpWorkspace,
        env,
      });
      assert.equal(scanRes.status, 0, `isolated legacy-scan failed: ${scanRes.stderr}`);
      const scanJson = JSON.parse(scanRes.stdout) as {
        totalFindings: number;
        guides: Array<{
          guideId: string;
          findings: Array<{ file: string; ruleId: string }>;
        }>;
      };
      assert.ok(scanJson.totalFindings >= 1);
      const allFindings = scanJson.guides.flatMap((g) => g.findings);
      assert.ok(allFindings.some((f) => f.file === "src/tracking.ts" && f.ruleId === "hubspot-legacy-hapikey"));
      assert.ok(
        !allFindings.some((f) => f.file.includes(".agents/")),
        "installed .agents/skills/ directory must be ignored by default",
      );
    } finally {
      fs.rmSync(tmpWorkspace, { recursive: true, force: true });
    }
  });

  it("supports --all, per-agent flags, --agent all, --dry-run, and --json", () => {
    // 1. --dry-run must not write files
    const dryRunDir = makeTempDir("mdg-e2e-dryrun-");
    try {
      const res = runScript(BUILT_CLI, [
        "install",
        "--target",
        dryRunDir,
        "--all",
        "--agent",
        "claude",
        "--dry-run",
        "--json",
      ]);
      assert.equal(res.status, 0, `dry-run failed: ${res.stderr}`);
      const parsed = JSON.parse(res.stdout) as Record<string, unknown>;
      assert.ok(parsed && typeof parsed === "object");
      assert.equal(
        fs.existsSync(path.join(dryRunDir, ".claude", "skills", "modern-dx-guidance")),
        false,
        "--dry-run must not create files",
      );
    } finally {
      fs.rmSync(dryRunDir, { recursive: true, force: true });
    }

    // 2. Individual agent flags
    for (const { agent, relDir } of AGENT_SKILL_DIRS) {
      if (agent === "agents") continue; // already tested in default install
      const agentDir = makeTempDir(`mdg-e2e-agent-${agent}-`);
      try {
        const res = runScript(BUILT_CLI, [
          "install",
          "--target",
          agentDir,
          "--agent",
          agent,
          "--yes",
          "--json",
        ]);
        assert.equal(res.status, 0, `--agent ${agent} install failed: ${res.stderr}`);
        JSON.parse(res.stdout);
        assert.ok(
          fs.existsSync(path.join(agentDir, relDir, "modern-dx-guidance", "SKILL.md")),
          `--agent ${agent} must install into ${relDir}`,
        );
      } finally {
        fs.rmSync(agentDir, { recursive: true, force: true });
      }
    }

    // 3. --all --agent all
    const allAgentsDir = makeTempDir("mdg-e2e-all-agents-");
    try {
      const res = runScript(BUILT_CLI, [
        "install",
        "--target",
        allAgentsDir,
        "--all",
        "--agent",
        "all",
        "--yes",
      ]);
      assert.equal(res.status, 0, `--all --agent all failed: ${res.stderr}`);
      for (const relDir of ALL_UNIQUE_AGENT_DIRS) {
        for (const skillId of EXPECTED_ALL_SKILLS) {
          assert.ok(
            fs.existsSync(path.join(allAgentsDir, relDir, skillId, "SKILL.md")),
            `Expected ${path.join(relDir, skillId, "SKILL.md")} to exist`,
          );
        }
      }
    } finally {
      fs.rmSync(allAgentsDir, { recursive: true, force: true });
    }
  });

  it("supports update and uninstall E2E workflows", () => {
    const tmpDir = makeTempDir("mdg-e2e-update-uninstall-");
    try {
      const installRes = runScript(BUILT_CLI, [
        "install",
        "--target",
        tmpDir,
        "--all",
        "--agent",
        "claude",
        "--yes",
      ]);
      assert.equal(installRes.status, 0);

      const skillMdPath = path.join(tmpDir, ".claude", "skills", "modern-dx-guidance", "SKILL.md");
      const originalSkillMd = fs.readFileSync(skillMdPath, "utf8");
      fs.writeFileSync(skillMdPath, "# stale overwritten content\n", "utf8");

      const updateRes = runScript(BUILT_CLI, [
        "update",
        "--target",
        tmpDir,
        "--agent",
        "claude",
        "--yes",
      ]);
      assert.equal(updateRes.status, 0, `update failed: ${updateRes.stderr}`);
      const restoredSkillMd = fs.readFileSync(skillMdPath, "utf8");
      assert.equal(restoredSkillMd, originalSkillMd, "update must restore modified installed SKILL.md");

      const uninstallRes = runScript(BUILT_CLI, [
        "uninstall",
        "--target",
        tmpDir,
        "--all",
        "--agent",
        "claude",
        "--yes",
      ]);
      assert.equal(uninstallRes.status, 0, `uninstall failed: ${uninstallRes.stderr}`);
      for (const skillId of EXPECTED_ALL_SKILLS) {
        assert.equal(
          fs.existsSync(path.join(tmpDir, ".claude", "skills", skillId)),
          false,
          `uninstall must remove ${skillId}`,
        );
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("supports -g/--global and .mdgrc home fallback with overridden HOME and USERPROFILE", () => {
    const fakeHome = makeTempDir("mdg-e2e-home-");
    const emptyWorkDir = makeTempDir("mdg-e2e-cwd-");
    const prevHome = process.env.HOME;
    const prevUserProfile = process.env.USERPROFILE;
    process.env.HOME = fakeHome;
    process.env.USERPROFILE = fakeHome;
    const env = { ...process.env, HOME: fakeHome, USERPROFILE: fakeHome };

    try {
      // Global install lands in fakeHome/.agents/skills/{modern-dx-guidance,modern-web-guidance}
      const globalInstall = runScript(BUILT_CLI, ["install", "-g", "--yes"], {
        cwd: emptyWorkDir,
        env,
      });
      assert.equal(globalInstall.status, 0, `global install failed: ${globalInstall.stderr}`);
      const globalSkillDir = path.join(fakeHome, ".agents", "skills", "modern-dx-guidance");
      const globalWebSkillDir = path.join(fakeHome, ".agents", "skills", "modern-web-guidance");
      assert.ok(
        fs.existsSync(path.join(globalSkillDir, "SKILL.md")),
        "global install must write to fakeHome/.agents/skills/modern-dx-guidance",
      );
      assert.ok(
        fs.existsSync(path.join(globalWebSkillDir, "SKILL.md")),
        "global install must also write fakeHome/.agents/skills/modern-web-guidance",
      );

      // Home .mdgrc fallback when running retrieve in an emptyWorkDir without local .mdgrc
      fs.writeFileSync(
        path.join(fakeHome, ".mdgrc"),
        JSON.stringify({ deliveryProfile: "composable" }),
        "utf8",
      );
      const retrieveFromHomeRc = runScript(
        path.join(globalSkillDir, "modern-dx.mjs"),
        ["retrieve", "dxp"],
        { cwd: emptyWorkDir, env },
      );
      assert.equal(retrieveFromHomeRc.status, 0, retrieveFromHomeRc.stderr);
      assert.match(retrieveFromHomeRc.stdout, />\s*\[!IMPORTANT\]/);
      assert.match(retrieveFromHomeRc.stdout, /composable/i);

      // Global uninstall cleans up both fakeHome/.agents/skills/modern-dx-guidance and modern-web-guidance
      const globalUninstall = runScript(BUILT_CLI, ["uninstall", "--global", "--yes"], {
        cwd: emptyWorkDir,
        env,
      });
      assert.equal(globalUninstall.status, 0, `global uninstall failed: ${globalUninstall.stderr}`);
      assert.equal(fs.existsSync(globalSkillDir), false, "global uninstall must remove global skill dir");
      assert.equal(fs.existsSync(globalWebSkillDir), false, "global uninstall must remove global web skill dir");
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
      fs.rmSync(fakeHome, { recursive: true, force: true });
      fs.rmSync(emptyWorkDir, { recursive: true, force: true });
    }
  });

  it("supports --dx-only opt-out across install, --all, update, uninstall, and rejects --skill", () => {
    const tmpDir = makeTempDir("mdg-e2e-dx-only-");
    try {
      // 1. Default --dx-only installs only modern-dx-guidance
      const defaultDxOnly = runScript(BUILT_CLI, [
        "install",
        "--target",
        tmpDir,
        "--dx-only",
        "--yes",
      ]);
      assert.equal(defaultDxOnly.status, 0, defaultDxOnly.stderr);
      assert.ok(fs.existsSync(path.join(tmpDir, ".agents", "skills", "modern-dx-guidance", "SKILL.md")));
      assert.equal(
        fs.existsSync(path.join(tmpDir, ".agents", "skills", "modern-web-guidance")),
        false,
        "--dx-only must omit modern-web-guidance",
      );

      // 2. --all --dx-only installs the 5 DX skills and omits modern-web-guidance
      const allDxOnly = runScript(BUILT_CLI, [
        "install",
        "--target",
        tmpDir,
        "--all",
        "--dx-only",
        "--agent",
        "claude",
        "--yes",
      ]);
      assert.equal(allDxOnly.status, 0, allDxOnly.stderr);
      for (const skillId of EXPECTED_DX_ONLY_SKILLS) {
        assert.ok(
          fs.existsSync(path.join(tmpDir, ".claude", "skills", skillId, "SKILL.md")),
          `--all --dx-only must install ${skillId}`,
        );
      }
      assert.ok(
        fs.existsSync(
          path.join(
            tmpDir,
            ".claude",
            "skills",
            "agency-consulting-operations",
            "references",
            "presales-discovery-and-sows.md",
          ),
        ),
        "--all --dx-only must install agency-consulting-operations references/",
      );
      assert.equal(
        fs.existsSync(path.join(tmpDir, ".claude", "skills", "modern-web-guidance")),
        false,
        "--all --dx-only must omit modern-web-guidance",
      );

      // 3. Combining --dx-only with --skill exits 1
      const conflictRes = runScript(BUILT_CLI, [
        "install",
        "--target",
        tmpDir,
        "--dx-only",
        "--skill",
        "modern-web-guidance",
      ]);
      assert.equal(conflictRes.status, 1);

      // 4. update --dx-only and uninstall --dx-only preserve modern-web-guidance if present
      const fullInstallCursor = runScript(BUILT_CLI, [
        "install",
        "--target",
        tmpDir,
        "--all",
        "--agent",
        "cursor",
        "--yes",
      ]);
      assert.equal(fullInstallCursor.status, 0, fullInstallCursor.stderr);

      const webSkillMd = path.join(tmpDir, ".cursor", "skills", "modern-web-guidance", "SKILL.md");
      fs.writeFileSync(webSkillMd, "# sentinel web skill\n", "utf8");

      const updateDxOnly = runScript(BUILT_CLI, [
        "update",
        "--target",
        tmpDir,
        "--agent",
        "cursor",
        "--dx-only",
        "--yes",
      ]);
      assert.equal(updateDxOnly.status, 0, updateDxOnly.stderr);
      assert.equal(
        fs.readFileSync(webSkillMd, "utf8"),
        "# sentinel web skill\n",
        "update --dx-only must not overwrite modern-web-guidance",
      );

      const uninstallDxOnly = runScript(BUILT_CLI, [
        "uninstall",
        "--target",
        tmpDir,
        "--agent",
        "cursor",
        "--dx-only",
        "--yes",
      ]);
      assert.equal(uninstallDxOnly.status, 0, uninstallDxOnly.stderr);
      for (const skillId of EXPECTED_DX_ONLY_SKILLS) {
        assert.equal(
          fs.existsSync(path.join(tmpDir, ".cursor", "skills", skillId)),
          false,
          `uninstall --dx-only must remove ${skillId}`,
        );
      }
      assert.ok(
        fs.existsSync(webSkillMd),
        "uninstall --dx-only must preserve modern-web-guidance",
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
