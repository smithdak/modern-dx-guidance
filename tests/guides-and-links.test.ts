import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { isValidCategory, VALID_CATEGORIES } from "../src/core/categories.ts";
import { parseFrontmatter as parseFrontmatterCore } from "../src/core/frontmatter.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SRC_GUIDES_DIR = path.join(REPO_ROOT, "guides");
const BUILT_GUIDES_DIR = path.join(REPO_ROOT, "skills", "modern-dx-guidance", "guides");
const SKILLS_SRC_DIR = path.join(REPO_ROOT, "skills-src");
const SKILLS_DIR = path.join(REPO_ROOT, "skills");

const EXPECTED_GUIDE_COUNTS: Record<string, number> = {
  "agency-presales": 4,
  "agency-delivery": 9,
  "agency-practice": 4,
  dxp: 6,
  commerce: 5,
  analytics: 4,
  cdp: 5,
  personalization: 5,
  privacy: 5,
  "crm-integrations": 4,
  "technical-seo": 5,
};

const REQUIRED_SECTIONS = [
  "## When to Use",
  "## Recommended Architecture & Implementation",
  "## Anti-Patterns & Deprecated Approaches",
  "## Enterprise & Multi-Team Delivery Considerations",
  "## Verification Checklist",
] as const;

const NON_CODING_MAROPS_PATTERNS: ReadonlyArray<{ label: string; regex: RegExp }> = [
  { label: "paid media buying", regex: /\bpaid\s+media\s+buying\b/i },
  { label: "ad-tech buying", regex: /\bad[- ]tech\s+buying\b/i },
  { label: "media buying", regex: /\bmedia\s+buying\b/i },
  { label: "media planning", regex: /\bmedia\s+planning\b/i },
  { label: "media/ad bidding", regex: /\b(?:media|ad)\s+bidding\b/i },
  { label: "campaign calendars", regex: /\bcampaign\s+calendars?\b/i },
  { label: "campaign operations", regex: /\bcampaign\s+operations\b/i },
  { label: "email creative", regex: /\bemail\s+creative\b/i },
  { label: "email copywriting", regex: /\bemail\s+copywriting\b/i },
  { label: "social media scheduling", regex: /\bsocial\s+media\s+scheduling\b/i },
  { label: "social media tooling", regex: /\bsocial\s+media\s+tooling\b/i },
  { label: "community management", regex: /\bcommunity\s+management\b/i },
];

interface GuideFrontmatter {
  name?: string;
  description?: string;
  category?: string;
  "guide-type"?: string;
  previewFeature?: boolean;
  featured?: boolean;
  "last-verified"?: string;
}

function parseFrontmatter(raw: string, fileLabel: string): {
  rawYaml: string;
  fields: Record<string, string | boolean | string[]>;
  body: string;
} {
  const parsed = parseFrontmatterCore(raw);
  assert.ok(parsed, `${fileLabel} must begin with YAML frontmatter`);
  return {
    rawYaml: parsed.rawYaml,
    fields: parsed.data,
    body: parsed.body,
  };
}

function stripFencedCodeBlocks(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  const out: string[] = [];
  let inFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) {
      out.push(line);
    }
  }
  return out.join("\n");
}

function extractMarkdownLinks(markdown: string): string[] {
  const stripped = stripFencedCodeBlocks(markdown);
  const links: string[] = [];
  const linkRegex = /(?<!!)\[[^\]]+\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  for (const match of stripped.matchAll(linkRegex)) {
    links.push(match[1]);
  }
  return links;
}

function walkFiles(dir: string, exts?: Set<string>): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (!exts || exts.has(path.extname(entry.name).toLowerCase())) {
      results.push(full);
    }
  }
  return results;
}

function extractSection(body: string, heading: string): string {
  const lines = body.split(/\r?\n/);
  let capturing = false;
  const captured: string[] = [];
  let inFence = false;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
    }
    if (!inFence && line.trim() === heading) {
      capturing = true;
      continue;
    }
    if (!inFence && capturing && /^##\s+/.test(line)) {
      break;
    }
    if (capturing) {
      captured.push(line);
    }
  }
  return captured.join("\n");
}

function assertNoNonCodingMarops(text: string, context: string): void {
  for (const { label, regex } of NON_CODING_MAROPS_PATTERNS) {
    assert.equal(
      regex.test(text),
      false,
      `${context} must not contain non-coding MarOps term "${label}"`,
    );
  }
}

describe("Guidance corpus, built skills, markdown links, and negative-scope integrity", () => {
  it("validates all 56 source guides (frontmatter, 7 required body elements, GUIDE_REF targets, and negative scope)", () => {
    assert.equal(VALID_CATEGORIES.length, 11);

    const allGuideIds = new Set<string>();
    const sourceGuides: Array<{
      category: string;
      id: string;
      filePath: string;
      fields: GuideFrontmatter;
      body: string;
    }> = [];

    for (const catDef of VALID_CATEGORIES) {
      const catDir = path.join(SRC_GUIDES_DIR, catDef.slug);
      assert.ok(fs.existsSync(catDir), `Missing source guide category dir: ${catDef.slug}`);
      const mdFiles = fs
        .readdirSync(catDir)
        .filter((f) => f.endsWith(".md"))
        .sort();
      assert.equal(
        mdFiles.length,
        EXPECTED_GUIDE_COUNTS[catDef.slug],
        `Category ${catDef.slug} must have ${EXPECTED_GUIDE_COUNTS[catDef.slug]} guides, found ${mdFiles.length}`,
      );

      for (const file of mdFiles) {
        const stem = path.basename(file, ".md");
        const fullPath = path.join(catDir, file);
        const raw = fs.readFileSync(fullPath, "utf8");
        const { fields, body } = parseFrontmatter(raw, fullPath);
        const typedFields = fields as unknown as GuideFrontmatter;

        assert.equal(typedFields.name, stem, `${fullPath}: frontmatter name must equal filename stem`);
        assert.equal(
          typedFields.category,
          catDef.slug,
          `${fullPath}: frontmatter category must equal parent dir ${catDef.slug}`,
        );
        assert.ok(isValidCategory(String(typedFields.category)));
        assert.ok(
          typeof typedFields.description === "string" &&
            typedFields.description.length >= 40 &&
            typedFields.description.length <= 260,
          `${fullPath}: description must be 40..260 chars (got ${String(typedFields.description ?? "").length})`,
        );
        assert.ok(
          typedFields["guide-type"] === "discipline" ||
            typedFields["guide-type"] === "pattern" ||
            typedFields["guide-type"] === "platform",
          `${fullPath}: invalid guide-type ${String(typedFields["guide-type"])}`,
        );
        assert.match(
          String(typedFields["last-verified"] ?? ""),
          /^\d{4}-\d{2}$/,
          `${fullPath}: last-verified must match YYYY-MM`,
        );
        if (typedFields.previewFeature !== undefined) {
          assert.equal(
            typedFields.previewFeature,
            false,
            `${fullPath}: core guide previewFeature must be false`,
          );
        }
        if (typedFields.featured !== undefined) {
          assert.equal(
            typeof typedFields.featured,
            "boolean",
            `${fullPath}: featured frontmatter must be a boolean`,
          );
        }

        // Check 7 body structure elements
        const nonFenceBody = stripFencedCodeBlocks(body);
        const h1Matches = nonFenceBody.match(/^#\s+.+$/gm) ?? [];
        assert.equal(h1Matches.length, 1, `${fullPath}: must have exactly 1 H1 heading`);
        const h1Line = h1Matches[0];

        const trimmedLines = nonFenceBody.trimStart().split(/\r?\n/);
        assert.ok(
          trimmedLines[0].startsWith("# "),
          `${fullPath}: body must start with single H1`,
        );

        const firstH2Idx = nonFenceBody.search(/^##\s+/m);
        assert.ok(firstH2Idx > 0, `${fullPath}: must have ## sections`);
        const overviewBlock = nonFenceBody.slice(nonFenceBody.indexOf(h1Line) + h1Line.length, firstH2Idx).trim();
        assert.ok(overviewBlock.length >= 40, `${fullPath}: must have concise overview before first ##`);

        for (const reqHeading of REQUIRED_SECTIONS) {
          assert.ok(
            nonFenceBody.split(/\r?\n/).some((line) => line.trim() === reqHeading),
            `${fullPath}: missing required section "${reqHeading}"`,
          );
        }

        // Negative scope on non-exempt surfaces
        assertNoNonCodingMarops(stem, `${fullPath} guide name`);
        assertNoNonCodingMarops(h1Line, `${fullPath} H1`);
        assertNoNonCodingMarops(typedFields.description ?? "", `${fullPath} description`);
        if (stem !== "non-coding-marops-boundary") {
          const recSection = extractSection(body, "## Recommended Architecture & Implementation");
          assertNoNonCodingMarops(recSection, `${fullPath} Recommended Architecture & Implementation`);
        }

        allGuideIds.add(stem);
        sourceGuides.push({
          category: catDef.slug,
          id: stem,
          filePath: fullPath,
          fields: typedFields,
          body,
        });
      }
    }

    assert.equal(allGuideIds.size, 56, "Total guide count must be 56");

    // Verify all {{ GUIDE_REF(...) }} macros reference valid guide IDs
    const guideRefRegex = /\{\{\s*GUIDE_REF\(\s*['"]([a-z0-9-]+)['"]\s*\)\s*\}\}/g;
    for (const guide of sourceGuides) {
      for (const match of guide.body.matchAll(guideRefRegex)) {
        const targetId = match[1];
        assert.ok(
          allGuideIds.has(targetId),
          `${guide.filePath}: GUIDE_REF('${targetId}') targets unknown guide`,
        );
      }
    }
  });

  it("verifies built guides parity under skills/modern-dx-guidance/guides/ and zero unexpanded macros or SKILL_VERSION in skills/", () => {
    for (const catDef of VALID_CATEGORIES) {
      const srcCatDir = path.join(SRC_GUIDES_DIR, catDef.slug);
      const builtCatDir = path.join(BUILT_GUIDES_DIR, catDef.slug);
      assert.ok(fs.existsSync(builtCatDir), `Missing built guide category dir: ${catDef.slug}`);

      const srcFiles = fs.readdirSync(srcCatDir).filter((f) => f.endsWith(".md")).sort();
      const builtFiles = fs.readdirSync(builtCatDir).filter((f) => f.endsWith(".md")).sort();
      assert.deepEqual(builtFiles, srcFiles, `Built guide files mismatch for category ${catDef.slug}`);

      for (const file of builtFiles) {
        const builtContent = fs.readFileSync(path.join(builtCatDir, file), "utf8");
        assert.equal(
          builtContent.startsWith("---"),
          false,
          `Built guide ${catDef.slug}/${file} must have frontmatter stripped`,
        );
        assert.ok(builtContent.trimStart().startsWith("# "), `Built guide ${catDef.slug}/${file} must start with H1`);
      }
    }

    // Check zero unexpanded {{ GUIDE_REF(...) }} across built files, and zero SKILL_VERSION in non-code files
    const builtSkillFiles = walkFiles(SKILLS_DIR, new Set([".md", ".json", ".txt", ".mjs"]));
    assert.ok(builtSkillFiles.length > 0);
    for (const filePath of builtSkillFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      assert.equal(
        /\{\{\s*GUIDE_REF\s*\(/.test(content),
        false,
        `Unexpanded GUIDE_REF found in built file: ${filePath}`,
      );
      if (path.extname(filePath).toLowerCase() !== ".mjs") {
        assert.equal(
          /\bSKILL_VERSION\b/.test(content),
          false,
          `Unexpanded SKILL_VERSION found in built file: ${filePath}`,
        );
      }
    }
  });

  it("validates SKILL.md packs, negative-scope triggers, and zero broken relative markdown links", () => {
    const skillMdCandidates = [
      { dirName: "modern-dx-guidance", filePath: path.join(SRC_GUIDES_DIR, "modern-dx-guidance", "SKILL.md"), isBuilt: false },
      { dirName: "modern-dx-guidance", filePath: path.join(SKILLS_DIR, "modern-dx-guidance", "SKILL.md"), isBuilt: true },
    ];

    for (const baseDir of [SKILLS_SRC_DIR, SKILLS_DIR]) {
      for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.name === "modern-dx-guidance") continue;
        skillMdCandidates.push({
          dirName: entry.name,
          filePath: path.join(baseDir, entry.name, "SKILL.md"),
          isBuilt: baseDir === SKILLS_DIR,
        });
      }
    }

    for (const { dirName, filePath, isBuilt } of skillMdCandidates) {
      assert.ok(fs.existsSync(filePath), `Missing SKILL.md: ${filePath}`);
      const raw = fs.readFileSync(filePath, "utf8");
      const { fields, body } = parseFrontmatter(raw, filePath);
      assert.equal(fields.name, dirName, `${filePath}: frontmatter name must match ${dirName}`);
      assert.ok(
        typeof fields.description === "string" &&
          fields.description.length > 20 &&
          fields.description.length <= 1024,
        `${filePath}: description must be <= 1024 chars`,
      );
      assert.match(fields.description, /DO NOT trigger/i, `${filePath}: description must include DO NOT trigger clause`);

      // Check positive trigger lines (strip DO NOT trigger clauses first)
      const positiveDesc = fields.description.replace(/DO NOT trigger[\s\S]*$/i, "");
      assertNoNonCodingMarops(positiveDesc, `${filePath} positive description trigger`);

      if (dirName === "modern-dx-guidance") {
        assert.match(body, /modern-dx\.mjs/, `${filePath}: must document direct local modern-dx.mjs execution`);
        assert.match(body, /npx/, `${filePath}: must document npx usage`);
        if (isBuilt) {
          assert.equal(/\bSKILL_VERSION\b/.test(raw), false);
        } else {
          assert.match(raw, /\bSKILL_VERSION\b/, "source SKILL.md should reference SKILL_VERSION placeholder");
        }
      }

      if (dirName !== "modern-dx-guidance") {
        assert.equal(
          /\{\{\s*GUIDE_REF\s*\(/.test(raw),
          false,
          `Standalone skill ${filePath} must not contain GUIDE_REF macros`,
        );
      }
    }

    // Check relative markdown links across SKILL.md, references/*.md, README.md, CONTRIBUTING.md, AGENTS.md
    const markdownFilesToCheck = [
      path.join(REPO_ROOT, "README.md"),
      path.join(REPO_ROOT, "CONTRIBUTING.md"),
      path.join(REPO_ROOT, "AGENTS.md"),
      path.join(SRC_GUIDES_DIR, "modern-dx-guidance", "SKILL.md"),
      ...walkFiles(SKILLS_SRC_DIR, new Set([".md"])),
      ...walkFiles(SKILLS_DIR, new Set([".md"])),
    ];

    for (const mdFile of markdownFilesToCheck) {
      assert.ok(fs.existsSync(mdFile), `Expected markdown file to exist: ${mdFile}`);
      const content = fs.readFileSync(mdFile, "utf8");
      const links = extractMarkdownLinks(content);
      for (const target of links) {
        if (
          target.startsWith("http://") ||
          target.startsWith("https://") ||
          target.startsWith("mailto:") ||
          target.startsWith("#")
        ) {
          continue;
        }
        const cleanTarget = target.split("#")[0].split("?")[0];
        if (!cleanTarget) continue;
        const resolved = path.resolve(path.dirname(mdFile), cleanTarget);
        assert.ok(
          fs.existsSync(resolved),
          `Broken relative markdown link in ${path.relative(REPO_ROOT, mdFile)}: "${target}" -> ${resolved}`,
        );
      }
    }
  });
});
