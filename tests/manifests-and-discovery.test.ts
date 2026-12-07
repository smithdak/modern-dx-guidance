import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { parseFrontmatter } from "../src/core/frontmatter.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const BUILT_CLI = path.join(REPO_ROOT, "skills", "modern-dx-guidance", "modern-dx.mjs");

const EXPECTED_SKILLS = [
  "modern-dx-guidance",
  "modern-web-guidance",
  "dxp-platform-architecture",
  "composable-commerce-checkout",
  "martech-privacy-telemetry",
  "agency-consulting-operations",
] as const;

const STANDALONE_SKILLS = [
  "dxp-platform-architecture",
  "composable-commerce-checkout",
  "martech-privacy-telemetry",
  "agency-consulting-operations",
] as const;

interface ParsedFrontmatter {
  fields: Record<string, string>;
  body: string;
}

function readJson<T = Record<string, unknown>>(relPath: string): T {
  const fullPath = path.join(REPO_ROOT, relPath);
  assert.ok(fs.existsSync(fullPath), `Missing manifest file: ${relPath}`);
  return JSON.parse(fs.readFileSync(fullPath, "utf8")) as T;
}

function assertRepoPathExists(relPath: string, context: string): void {
  const resolved = path.resolve(REPO_ROOT, relPath);
  assert.ok(fs.existsSync(resolved), `${context}: referenced path does not exist: ${relPath}`);
}

function parseYamlFrontmatter(content: string, label: string): ParsedFrontmatter {
  const parsed = parseFrontmatter(content);
  assert.ok(parsed, `${label} must have valid YAML frontmatter delimited by ---`);
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsed.data)) {
    if (typeof v === "string") {
      fields[k] = v;
    } else if (Array.isArray(v)) {
      fields[k] = v.join(", ");
    } else if (typeof v === "boolean") {
      fields[k] = String(v);
    }
  }
  return { fields, body: parsed.body };
}

describe("Agent packaging manifests, assets, and skill discovery", () => {
  it("validates all 12 manifest and policy files across 10 agent ecosystems and verifies referenced paths", () => {
    // 1. package.json
    const pkg = readJson<{
      name: string;
      version: string;
      type: string;
      license: string;
      engines: { node: string };
      dependencies?: Record<string, string>;
      bin: Record<string, string>;
      contributes: { chatSkills: Array<{ path: string }> };
      keywords: string[];
      pi: { skills: string[] };
    }>("package.json");
    assert.equal(pkg.name, "modern-dx-guidance");
    assert.equal(pkg.type, "module");
    assert.equal(pkg.license, "Apache-2.0");
    assert.ok(pkg.engines?.node?.includes("22"));
    assert.equal(
      Object.keys(pkg.dependencies ?? {}).length,
      0,
      "package.json must have zero runtime dependencies",
    );
    assert.equal(pkg.bin["modern-dx-guidance"], "skills/modern-dx-guidance/modern-dx.mjs");
    assertRepoPathExists(pkg.bin["modern-dx-guidance"], "package.json bin");
    assert.ok(pkg.keywords.includes("pi-package"));
    assert.ok(Array.isArray(pkg.contributes?.chatSkills) && pkg.contributes.chatSkills.length === 6);
    assert.ok(
      pkg.contributes.chatSkills.some((cs) => cs.path === "./skills/agency-consulting-operations/SKILL.md"),
      "package.json contributes.chatSkills must include ./skills/agency-consulting-operations/SKILL.md",
    );
    for (const chatSkill of pkg.contributes.chatSkills) {
      assertRepoPathExists(chatSkill.path, "package.json contributes.chatSkills");
    }
    assert.ok(Array.isArray(pkg.pi?.skills) && pkg.pi.skills.length >= 1);
    for (const piDir of pkg.pi.skills) {
      assertRepoPathExists(piDir, "package.json pi.skills");
    }

    // 2. plugin.json
    const rootPlugin = readJson<{
      $schema: string;
      name: string;
      version: string;
      license: string;
      skills?: string | string[];
    }>("plugin.json");
    assert.equal(rootPlugin.$schema, "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json");
    assert.equal(rootPlugin.name, "modern-dx-guidance");
    assert.equal(rootPlugin.version, pkg.version);
    assert.equal(rootPlugin.license, "Apache-2.0");
    assert.ok(
      Array.isArray(rootPlugin.skills) &&
        rootPlugin.skills.includes("./skills/modern-web-guidance/") &&
        rootPlugin.skills.includes("./skills/agency-consulting-operations/"),
      "plugin.json skills must include ./skills/modern-web-guidance/ and ./skills/agency-consulting-operations/",
    );

    // 3. .claude-plugin/plugin.json
    const claudePlugin = readJson<{
      name: string;
      description: string;
      version: string;
      author: { name: string };
    }>(".claude-plugin/plugin.json");
    assert.equal(claudePlugin.name, "modern-dx-guidance");
    assert.ok(claudePlugin.description.length > 10);
    assert.equal(claudePlugin.version, pkg.version);
    assert.ok(claudePlugin.author?.name.length > 0);

    // 4. .claude-plugin/marketplace.json
    const claudeMarket = readJson<{
      name: string;
      owner: { name: string };
      plugins: Array<{ name: string; source: string; version?: string }>;
    }>(".claude-plugin/marketplace.json");
    assert.equal(claudeMarket.name, "modern-dx");
    assert.ok(claudeMarket.owner?.name.length > 0);
    assert.ok(claudeMarket.plugins.some((p) => p.name === "modern-dx-guidance"));
    for (const p of claudeMarket.plugins) {
      assertRepoPathExists(p.source, ".claude-plugin/marketplace.json plugin source");
    }

    // 5. .cursor-plugin/plugin.json
    const cursorPlugin = readJson<{
      name: string;
      description: string;
      version: string;
      author: { name: string };
    }>(".cursor-plugin/plugin.json");
    assert.equal(cursorPlugin.name, "modern-dx-guidance");
    assert.equal(cursorPlugin.version, pkg.version);
    assert.ok(cursorPlugin.author?.name.length > 0);

    // 6. .codex-plugin/plugin.json (interface object + assets)
    const codexPlugin = readJson<{
      name: string;
      version: string;
      description: string;
      skills: string;
      interface: {
        displayName: string;
        shortDescription: string;
        longDescription: string;
        developerName: string;
        category: string;
        composerIcon: string;
        logo: string;
        capabilities: string[];
        defaultPrompt: string[];
      };
    }>(".codex-plugin/plugin.json");
    assert.equal(codexPlugin.name, "modern-dx-guidance");
    assertRepoPathExists(codexPlugin.skills, ".codex-plugin/plugin.json skills");
    assert.equal(typeof codexPlugin.interface, "object");
    assert.equal(codexPlugin.interface.displayName, "Modern DX Guidance");
    assert.ok(codexPlugin.interface.shortDescription.length > 10);
    assert.ok(codexPlugin.interface.longDescription.length > 20);
    assert.ok(codexPlugin.interface.developerName.length > 0);
    assert.ok(codexPlugin.interface.category.length > 0);
    assertRepoPathExists(codexPlugin.interface.composerIcon, ".codex-plugin interface.composerIcon");
    assertRepoPathExists(codexPlugin.interface.logo, ".codex-plugin interface.logo");
    assert.ok(codexPlugin.interface.capabilities.includes("Read"));
    assert.ok(Array.isArray(codexPlugin.interface.defaultPrompt) && codexPlugin.interface.defaultPrompt.length >= 1);

    // 7. .agents/plugins/marketplace.json (source/policy objects)
    const agentsMarket = readJson<{
      name: string;
      interface: { displayName: string };
      plugins: Array<{
        name: string;
        source: { source: string; path: string };
        policy: { installation: string; authentication: string };
        category: string;
        version?: string;
      }>;
    }>(".agents/plugins/marketplace.json");
    assert.equal(agentsMarket.name, "modern-dx");
    assert.ok(agentsMarket.interface?.displayName.length > 0);
    const mdgAgentPlugin = agentsMarket.plugins.find((p) => p.name === "modern-dx-guidance");
    assert.ok(mdgAgentPlugin, ".agents/plugins/marketplace.json must declare modern-dx-guidance");
    assert.equal(mdgAgentPlugin.source.source, "local");
    assertRepoPathExists(mdgAgentPlugin.source.path, ".agents/plugins/marketplace.json source.path");
    assert.equal(mdgAgentPlugin.policy.installation, "AVAILABLE");
    assert.equal(mdgAgentPlugin.policy.authentication, "ON_INSTALL");

    // 8. .github/plugin/plugin.json
    const githubPlugin = readJson<{
      name: string;
      description: string;
      version: string;
      author: { name: string };
    }>(".github/plugin/plugin.json");
    assert.equal(githubPlugin.name, "modern-dx-guidance");
    assert.equal(githubPlugin.version, pkg.version);

    // 9. .grok-plugin/marketplace.json
    const grokMarket = readJson<{
      name: string;
      owner: { name: string };
      plugins: Array<{ name: string; source: string }>;
    }>(".grok-plugin/marketplace.json");
    assert.equal(grokMarket.name, "modern-dx");
    assert.ok(grokMarket.plugins.some((p) => p.name === "modern-dx-guidance"));
    for (const p of grokMarket.plugins) {
      assertRepoPathExists(p.source, ".grok-plugin/marketplace.json plugin source");
    }

    // 10. gemini-extension.json
    const geminiExt = readJson<{
      name: string;
      description: string;
      version: string;
      author?: { name: string } | string;
    }>("gemini-extension.json");
    assert.equal(geminiExt.name, "modern-dx-guidance");
    assert.equal(geminiExt.version, pkg.version);

    // 11. policies/modern-dx-guidance.toml
    const tomlPath = path.join(REPO_ROOT, "policies", "modern-dx-guidance.toml");
    assert.ok(fs.existsSync(tomlPath), "Missing policies/modern-dx-guidance.toml");
    const tomlText = fs.readFileSync(tomlPath, "utf8");
    assert.match(tomlText, /\[\[rule\]\]/);
    assert.match(tomlText, /toolName\s*=\s*"run_shell_command"/);
    assert.match(tomlText, /commandRegex\s*=\s*"modern-dx"/);
    assert.match(tomlText, /commandRegex\s*=\s*"modern-web"/);
    assert.match(tomlText, /decision\s*=\s*"ask_user"/);
    assert.match(tomlText, /priority\s*=\s*100/);
    assert.match(tomlText, /modes\s*=\s*\["plan"\]/);

    // 12. kimi.plugin.json
    const kimiPlugin = readJson<{
      name: string;
      skills: string[];
    }>("kimi.plugin.json");
    assert.equal(kimiPlugin.name, "modern-dx-guidance");
    assert.equal(kimiPlugin.skills.length, 6);
    assert.ok(
      kimiPlugin.skills.includes("./skills/agency-consulting-operations/"),
      "kimi.plugin.json skills must include ./skills/agency-consulting-operations/",
    );
    for (const skillPath of kimiPlugin.skills) {
      assertRepoPathExists(skillPath, "kimi.plugin.json skills");
      assertRepoPathExists(path.join(skillPath, "SKILL.md"), "kimi.plugin.json SKILL.md");
    }

    // 13. Vendored modern-web-guidance metadata & third-party notices
    assertRepoPathExists("THIRD_PARTY_NOTICES.md", "root attribution");
    const upstream = readJson<{
      name: string;
      version: string;
      integrity: string;
      guideCount: number;
    }>("vendor/modern-web-guidance/UPSTREAM.json");
    assert.equal(upstream.name, "modern-web-guidance");
    assert.ok(upstream.version.length > 0);
    assert.ok(upstream.integrity.startsWith("sha512-"));
    assert.ok(upstream.guideCount >= 100);
  });

  it("verifies assets/logo.svg exists and assets/logo.png is a valid 128x128 PNG", () => {
    const svgPath = path.join(REPO_ROOT, "assets", "logo.svg");
    assert.ok(fs.existsSync(svgPath), "assets/logo.svg must exist");
    const svgText = fs.readFileSync(svgPath, "utf8");
    assert.match(svgText, /<svg[\s>]/i);

    const pngPath = path.join(REPO_ROOT, "assets", "logo.png");
    assert.ok(fs.existsSync(pngPath), "assets/logo.png must exist");
    const buf = fs.readFileSync(pngPath);
    assert.ok(buf.length >= 24, "logo.png must be at least 24 bytes");

    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.ok(buf.subarray(0, 8).equals(pngSig), "logo.png must have valid PNG magic signature");
    assert.equal(buf.toString("ascii", 12, 16), "IHDR", "logo.png first chunk must be IHDR");
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    assert.equal(width, 128, "logo.png width must be 128");
    assert.equal(height, 128, "logo.png height must be 128");
  });

  it("discovers and loads every installed skill pack (SKILL.md frontmatter, body, and references) across all agent layouts", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mdg-discovery-"));
    try {
      const installRes = spawnSync(
        process.execPath,
        [BUILT_CLI, "install", "--target", tmpDir, "--all", "--agent", "all", "--yes"],
        { cwd: tmpDir, encoding: "utf8" },
      );
      assert.equal(installRes.status, 0, `install --all --agent all failed: ${installRes.stderr}`);

      const agentLayouts = [
        path.join(tmpDir, ".agents", "skills"),
        path.join(tmpDir, ".claude", "skills"),
        path.join(tmpDir, ".cursor", "skills"),
        path.join(tmpDir, ".codex", "skills"),
        path.join(tmpDir, ".github", "skills"),
        path.join(tmpDir, ".gemini", "skills"),
      ];

      for (const layoutDir of agentLayouts) {
        assert.ok(fs.existsSync(layoutDir), `Layout directory must exist: ${layoutDir}`);
        const discovered = fs
          .readdirSync(layoutDir, { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .map((d) => d.name)
          .sort();
        assert.deepEqual(
          discovered,
          [...EXPECTED_SKILLS].sort(),
          `Layout ${layoutDir} must discover all 6 skills`,
        );

        for (const skillName of discovered) {
          const skillDir = path.join(layoutDir, skillName);
          const skillMdPath = path.join(skillDir, "SKILL.md");
          assert.ok(fs.existsSync(skillMdPath), `Missing ${skillMdPath}`);
          const raw = fs.readFileSync(skillMdPath, "utf8");
          const { fields, body } = parseYamlFrontmatter(raw, skillMdPath);
          assert.equal(fields.name, skillName, `${skillMdPath} frontmatter name must match directory`);
          assert.ok(
            typeof fields.description === "string" &&
              fields.description.length > 20 &&
              fields.description.length <= 1024,
            `${skillMdPath} description must be 21..1024 chars`,
          );
          assert.ok(body.trim().length > 100, `${skillMdPath} body must be non-empty`);

          if (STANDALONE_SKILLS.includes(skillName as (typeof STANDALONE_SKILLS)[number])) {
            const refsDir = path.join(skillDir, "references");
            assert.ok(fs.existsSync(refsDir), `${skillDir} must contain references/`);
            const refFiles = fs.readdirSync(refsDir).filter((f) => f.endsWith(".md")).sort();
            assert.ok(refFiles.length >= 1, `${refsDir} must contain at least one .md reference`);
            if (skillName === "agency-consulting-operations") {
              assert.deepEqual(
                refFiles,
                [
                  "delivery-ops-release-and-managed-services.md",
                  "practice-ops-accelerators-and-partners.md",
                  "presales-discovery-and-sows.md",
                ],
                `${refsDir} must contain the 3 agency consulting lifecycle reference files`,
              );
            }
            for (const refFile of refFiles) {
              const refContent = fs.readFileSync(path.join(refsDir, refFile), "utf8");
              assert.ok(refContent.trim().length > 50, `${refFile} must be non-empty`);
            }
          }
        }
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
