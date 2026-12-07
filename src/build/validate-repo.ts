import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { isValidCategory, VALID_CATEGORIES } from "../core/categories.ts";
import { parseFrontmatter } from "../core/frontmatter.ts";
import { extractGuideRefs } from "../core/macros.ts";

const EXPECTED_GUIDE_COUNT = 56;

const REQUIRED_SECTIONS = [
  "## When to Use",
  "## Recommended Architecture & Implementation",
  "## Anti-Patterns & Deprecated Approaches",
  "## Enterprise & Multi-Team Delivery Considerations",
  "## Verification Checklist",
];

const STANDALONE_SKILL_PACKS = [
  "dxp-platform-architecture",
  "composable-commerce-checkout",
  "martech-privacy-telemetry",
  "agency-consulting-operations",
];

const AGENCY_ROLE_COVERAGE_GUIDES: ReadonlyArray<{
  category: string;
  id: string;
}> = [
  { category: "agency-presales", id: "agency-presales" },
  { category: "agency-presales", id: "rfp-response-and-technical-proposals" },
  { category: "agency-presales", id: "technical-discovery-and-platform-audits" },
  { category: "agency-presales", id: "sow-estimation-and-architecture-reviews" },
  {
    category: "agency-delivery",
    id: "delivery-operations-and-engagement-governance",
  },
  { category: "agency-delivery", id: "qa-release-management-and-cutover" },
  {
    category: "agency-delivery",
    id: "client-onboarding-enablement-and-managed-services",
  },
  { category: "agency-practice", id: "agency-practice" },
  {
    category: "agency-practice",
    id: "staffing-utilization-and-capacity-planning",
  },
  {
    category: "agency-practice",
    id: "reusable-accelerators-and-ip-governance",
  },
  { category: "agency-practice", id: "knowledge-management-and-partner-cosell" },
];

const MANDATORY_ROLE_H3_SECTIONS = [
  "### Internal Role Responsibilities",
  "### Client-Facing Role Responsibilities",
  "### Stage Handoffs & Escalation Paths",
  "### Concrete Deliverables & Artifacts",
] as const;

const MIN_ROLE_H3_BODY_CHARS = 150;

const MAROPS_NEGATIVE_SCOPE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: "paid media buying / ad bidding / media planning",
    regex:
      /\b(?:paid\s+media\s+buying|media\s+buying|ad\s+bidding|bid\s+management|demand[- ]side\s+platform|programmatic\s+media\s+buying|media\s+planning|ad\s+spend\s+allocation|roas\s+bidding)\b/i,
  },
  {
    label: "campaign calendars / campaign operations",
    regex:
      /\b(?:campaign\s+calendar|editorial\s+calendar|campaign\s+operations|marops\s+campaign\s+workflow)\b/i,
  },
  {
    label: "email creative / copywriting / template design",
    regex:
      /\b(?:email\s+copywriting|email\s+creative\s+workflow|subject\s+line\s+copywriting|mjml\s+template\s+design|newsletter\s+copywriting)\b/i,
  },
  {
    label: "social media scheduling / community management",
    regex:
      /\b(?:social\s+media\s+scheduling|social\s+media\s+calendar|community\s+management|social\s+listening\s+tool|hootsuite|sprout\s+social|buffer\s+scheduling)\b/i,
  },
];

function checkNegativeScopeText(
  text: string,
  surface: string,
  errors: string[],
): void {
  for (const pat of MAROPS_NEGATIVE_SCOPE_PATTERNS) {
    const match = pat.regex.exec(text);
    if (match) {
      errors.push(
        `Negative-scope violation (${pat.label}) in ${surface}: matched "${match[0]}"`,
      );
    }
  }
}

function extractMarkdownSection(
  body: string,
  headingPrefix: string,
): string | null {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  let startIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === headingPrefix) {
      startIdx = i + 1;
      break;
    }
  }
  if (startIdx === -1) {
    return null;
  }
  const sectionLines: string[] = [];
  for (let i = startIdx; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i])) {
      break;
    }
    sectionLines.push(lines[i]);
  }
  return sectionLines.join("\n");
}

function extractH3Subsection(body: string, heading: string): string | null {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  let inFence = false;
  let startIdx = -1;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("```")) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      continue;
    }
    if (trimmed === heading) {
      startIdx = i + 1;
      break;
    }
  }

  if (startIdx === -1) {
    return null;
  }

  const sectionLines: string[] = [];
  for (let i = startIdx; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("```")) {
      inFence = !inFence;
      sectionLines.push(lines[i]);
      continue;
    }
    if (!inFence && /^#{2,3}\s+/.test(trimmed)) {
      break;
    }
    sectionLines.push(lines[i]);
  }

  return sectionLines.join("\n");
}

export function validateAgencyRoleCoverage(
  repoRoot: string,
  errors: string[],
): void {
  for (const guide of AGENCY_ROLE_COVERAGE_GUIDES) {
    const relPath = `guides/${guide.category}/${guide.id}.md`;
    const absPath = path.join(
      repoRoot,
      "guides",
      guide.category,
      `${guide.id}.md`,
    );
    if (!existsSync(absPath)) {
      errors.push(`Missing agency consulting-lifecycle guide: ${relPath}`);
      continue;
    }
    const raw = readFileSync(absPath, "utf8");
    const parsed = parseFrontmatter(raw);
    if (!parsed) {
      errors.push(
        `Missing or malformed YAML frontmatter during role-coverage check in ${relPath}`,
      );
      continue;
    }

    for (const h3 of MANDATORY_ROLE_H3_SECTIONS) {
      const sectionBody = extractH3Subsection(parsed.body, h3);
      if (sectionBody === null) {
        errors.push(
          `${relPath} missing mandatory role-coverage section "${h3}"`,
        );
        continue;
      }
      const trimmedLen = sectionBody.trim().length;
      if (trimmedLen < MIN_ROLE_H3_BODY_CHARS) {
        errors.push(
          `${relPath} section "${h3}" must have >= ${MIN_ROLE_H3_BODY_CHARS} chars of trimmed non-whitespace body content (got ${trimmedLen})`,
        );
      }
    }
  }
}

function extractH1AndOverview(body: string): {
  h1Count: number;
  h1Line: string | null;
  overviewText: string;
} {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  let inFence = false;
  let h1Count = 0;
  let h1Index = -1;
  let h1Line: string | null = null;
  let firstH2Index = lines.length;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("```")) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      continue;
    }
    if (/^#\s+/.test(trimmed)) {
      h1Count++;
      if (h1Index === -1) {
        h1Index = i;
        h1Line = trimmed;
      }
    } else if (/^##\s+/.test(trimmed) && firstH2Index === lines.length) {
      firstH2Index = i;
    }
  }

  const overviewText =
    h1Index !== -1 && firstH2Index > h1Index
      ? lines
          .slice(h1Index + 1, firstH2Index)
          .join("\n")
          .trim()
      : "";

  return { h1Count, h1Line, overviewText };
}

function validateGuides(repoRoot: string, errors: string[]): Set<string> {
  const guidesRoot = path.join(repoRoot, "guides");
  if (!existsSync(guidesRoot)) {
    errors.push(`Missing guides/ directory at ${guidesRoot}`);
    return new Set();
  }

  const dirEntries = readdirSync(guidesRoot, { withFileTypes: true }).filter(
    (e) => e.isDirectory(),
  );

  for (const dir of dirEntries) {
    if (dir.name === "modern-dx-guidance") {
      continue;
    }
    if (!isValidCategory(dir.name)) {
      errors.push(
        `Invalid directory under guides/: "${dir.name}" (not in VALID_CATEGORIES)`,
      );
    }
  }

  const validIds = new Set<string>();
  const guideDocs: Array<{ id: string; relPath: string; body: string }> = [];

  for (const cat of VALID_CATEGORIES) {
    const catDir = path.join(guidesRoot, cat.slug);
    if (!existsSync(catDir)) {
      errors.push(`Missing category directory: guides/${cat.slug}`);
      continue;
    }
    const mdFiles = readdirSync(catDir)
      .filter((f) => f.endsWith(".md"))
      .sort((a, b) => a.localeCompare(b));

    if (mdFiles.length === 0) {
      errors.push(`Category guides/${cat.slug} contains zero markdown guides`);
    }

    for (const file of mdFiles) {
      const id = file.slice(0, -3);
      const relPath = `guides/${cat.slug}/${file}`;
      const raw = readFileSync(path.join(catDir, file), "utf8");
      const parsed = parseFrontmatter(raw);
      if (!parsed) {
        errors.push(`Missing or malformed YAML frontmatter in ${relPath}`);
        continue;
      }

      if (validIds.has(id)) {
        errors.push(`Duplicate guide ID "${id}" at ${relPath}`);
      }
      validIds.add(id);

      const { data, body } = parsed;
      if (data.name !== id) {
        errors.push(
          `Frontmatter "name" (${String(data.name)}) must equal "${id}" in ${relPath}`,
        );
      }
      if (data.category !== cat.slug) {
        errors.push(
          `Frontmatter "category" (${String(data.category)}) must equal "${cat.slug}" in ${relPath}`,
        );
      }
      if (
        typeof data.description !== "string" ||
        data.description.trim().length < 40 ||
        data.description.trim().length > 260
      ) {
        const len =
          typeof data.description === "string" ? data.description.trim().length : 0;
        errors.push(
          `Frontmatter "description" in ${relPath} must be 40-260 chars (got ${len})`,
        );
      } else {
        checkNegativeScopeText(
          data.description,
          `${relPath} frontmatter description`,
          errors,
        );
      }

      if (typeof data.name === "string") {
        checkNegativeScopeText(data.name, `${relPath} frontmatter name`, errors);
      }

      if (
        data["guide-type"] !== "discipline" &&
        data["guide-type"] !== "pattern" &&
        data["guide-type"] !== "platform"
      ) {
        errors.push(
          `Frontmatter "guide-type" in ${relPath} must be discipline|pattern|platform`,
        );
      }

      if (
        typeof data["last-verified"] !== "string" ||
        !/^\d{4}-\d{2}$/.test(data["last-verified"])
      ) {
        errors.push(
          `Frontmatter "last-verified" in ${relPath} must match YYYY-MM`,
        );
      }

      if (
        data.previewFeature !== undefined &&
        typeof data.previewFeature !== "boolean"
      ) {
        errors.push(
          `Frontmatter "previewFeature" in ${relPath} must be a boolean`,
        );
      }

      if (
        data.featured !== undefined &&
        typeof data.featured !== "boolean"
      ) {
        errors.push(
          `Frontmatter "featured" in ${relPath} must be a boolean`,
        );
      }

      // Check H1, overview, and required sections
      const { h1Count, h1Line, overviewText } = extractH1AndOverview(body);
      if (h1Count !== 1 || !h1Line) {
        errors.push(
          `${relPath} must contain exactly one H1 (# Title) heading (found ${h1Count})`,
        );
      } else {
        checkNegativeScopeText(h1Line, `${relPath} H1`, errors);
      }

      if (!overviewText) {
        errors.push(
          `${relPath} must include a concise overview paragraph between H1 and ## When to Use`,
        );
      }

      for (const section of REQUIRED_SECTIONS) {
        if (!body.includes(`\n${section}\n`) && !body.endsWith(`\n${section}`)) {
          errors.push(`${relPath} missing required section "${section}"`);
        }
      }

      if (id !== "non-coding-marops-boundary") {
        const recSection = extractMarkdownSection(
          body,
          "## Recommended Architecture & Implementation",
        );
        if (recSection) {
          checkNegativeScopeText(
            recSection,
            `${relPath} ## Recommended Architecture & Implementation`,
            errors,
          );
        }
      }

      // Check malformed GUIDE_REF macros
      const malformedRef = /GUIDE_REF\s*\([^)]*\)/.exec(
        body.replace(/\{\{\s*GUIDE_REF\(\s*(?:'[^']+'|"[^"]+")\s*\)\s*\}\}/g, ""),
      );
      if (malformedRef) {
        errors.push(
          `${relPath} contains malformed GUIDE_REF macro: ${malformedRef[0]}`,
        );
      }

      guideDocs.push({ id, relPath, body });
    }
  }

  if (validIds.size !== EXPECTED_GUIDE_COUNT) {
    errors.push(
      `Expected ${EXPECTED_GUIDE_COUNT} guides across ${VALID_CATEGORIES.length} categories, found ${validIds.size}`,
    );
  }

  for (const doc of guideDocs) {
    const refs = extractGuideRefs(doc.body);
    for (const ref of refs) {
      if (!validIds.has(ref)) {
        errors.push(
          `Broken GUIDE_REF('${ref}') in ${doc.relPath} (target guide does not exist)`,
        );
      }
    }
  }

  return validIds;
}

function validateSkillMdPack(
  skillMdPath: string,
  expectedDirName: string,
  packDir: string,
  options: { requireSkillVersionPlaceholder: boolean; checkReferences: boolean },
  errors: string[],
): void {
  const relPath = path.relative(path.dirname(path.dirname(packDir)), skillMdPath);
  if (!existsSync(skillMdPath)) {
    errors.push(`Missing SKILL.md at ${skillMdPath}`);
    return;
  }

  const raw = readFileSync(skillMdPath, "utf8");
  const parsed = parseFrontmatter(raw);
  if (!parsed) {
    errors.push(`Missing or malformed YAML frontmatter in ${relPath}`);
    return;
  }

  if (parsed.data.name !== expectedDirName) {
    errors.push(
      `${relPath} frontmatter "name" (${String(parsed.data.name)}) must equal "${expectedDirName}"`,
    );
  }

  const desc = parsed.data.description;
  if (typeof desc !== "string" || desc.trim().length === 0) {
    errors.push(`${relPath} missing frontmatter "description"`);
  } else {
    if (desc.length > 1024) {
      errors.push(
        `${relPath} frontmatter "description" exceeds 1024 chars (${desc.length})`,
      );
    }
    if (!/DO NOT trigger/i.test(desc)) {
      errors.push(
        `${relPath} frontmatter "description" must contain explicit "DO NOT trigger" exclusion`,
      );
    }
  }

  if (options.requireSkillVersionPlaceholder && !raw.includes("SKILL_VERSION")) {
    errors.push(
      `${relPath} must use SKILL_VERSION placeholder for build-time stamping`,
    );
  }

  if (!/npx\s+-y\s+modern-dx-guidance@latest/i.test(raw)) {
    errors.push(
      `${relPath} must document npx -y modern-dx-guidance@latest CLI usage`,
    );
  }
  if (!/modern-dx\.mjs/.test(raw)) {
    errors.push(
      `${relPath} must document direct local execution using modern-dx.mjs`,
    );
  }

  if (/\{\{\s*GUIDE_REF\(/.test(raw)) {
    errors.push(`${relPath} must not contain unexpanded {{ GUIDE_REF(...) }} macros`);
  }

  // Check positive trigger lines for negative-scope MarOps leakage
  const lines = parsed.body.replace(/\r\n/g, "\n").split("\n");
  let currentHeading = "";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^#{1,3}\s+/.test(line.trim())) {
      currentHeading = line.trim().toLowerCase();
    }
    if (
      /scope boundaries|scope exclusions|when not to use|anti-pattern/.test(
        currentHeading,
      )
    ) {
      continue;
    }
    if (
      /do not trigger|do not apply|never trigger|when not to use|anti-pattern|out of scope|exclude|non-coding/i.test(
        line,
      )
    ) {
      continue;
    }
    checkNegativeScopeText(line, `${relPath}:${i + 1}`, errors);
  }

  if (options.checkReferences) {
    const refRegex = /references\/([A-Za-z0-9._-]+\.md)/g;
    let match: RegExpExecArray | null;
    const seen = new Set<string>();
    while ((match = refRegex.exec(raw)) !== null) {
      const refFile = match[1];
      if (seen.has(refFile)) continue;
      seen.add(refFile);
      const absRef = path.join(packDir, "references", refFile);
      if (!existsSync(absRef)) {
        errors.push(
          `${relPath} references missing file: references/${refFile}`,
        );
      }
    }
  }
}

function readJsonStrict(
  absPath: string,
  relLabel: string,
  errors: string[],
): Record<string, unknown> | null {
  if (!existsSync(absPath)) {
    errors.push(`Missing manifest file: ${relLabel}`);
    return null;
  }
  try {
    const parsed = JSON.parse(readFileSync(absPath, "utf8")) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      errors.push(`Manifest ${relLabel} must be a JSON object`);
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(`Invalid JSON in ${relLabel}: ${msg}`);
    return null;
  }
}

function checkRelativePathExists(
  repoRoot: string,
  relTarget: string,
  originLabel: string,
  errors: string[],
): void {
  const clean = relTarget.replace(/^\.\//, "");
  const abs = path.join(repoRoot, clean);
  if (!existsSync(abs)) {
    errors.push(
      `Broken path "${relTarget}" referenced in ${originLabel} (not found at ${abs})`,
    );
  }
}

function validateManifestsAndAssets(repoRoot: string, errors: string[]): void {
  // Verify PNG magic header on assets/logo.png if present
  const pngPath = path.join(repoRoot, "assets", "logo.png");
  if (!existsSync(pngPath)) {
    errors.push("Missing required asset: assets/logo.png");
  } else {
    const buf = readFileSync(pngPath);
    const isPng =
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a;
    if (!isPng) {
      errors.push("assets/logo.png does not have a valid PNG signature");
    }
  }

  // 1. package.json
  const pkg = readJsonStrict(path.join(repoRoot, "package.json"), "package.json", errors);
  if (pkg) {
    if (pkg.name !== "modern-dx-guidance") {
      errors.push(`package.json "name" must be "modern-dx-guidance"`);
    }
    if (pkg.dependencies && Object.keys(pkg.dependencies as object).length > 0) {
      errors.push(`package.json must have zero runtime dependencies`);
    }
    const bin = pkg.bin as Record<string, string> | undefined;
    if (!bin || typeof bin["modern-dx-guidance"] !== "string") {
      errors.push(`package.json "bin.modern-dx-guidance" is required`);
    } else {
      checkRelativePathExists(
        repoRoot,
        bin["modern-dx-guidance"],
        "package.json bin",
        errors,
      );
    }
    const contributes = pkg.contributes as
      | { chatSkills?: Array<{ path?: string }> }
      | undefined;
    if (!contributes || !Array.isArray(contributes.chatSkills)) {
      errors.push(`package.json "contributes.chatSkills" array is required`);
    } else {
      const chatPaths = contributes.chatSkills
        .map((cs) => cs.path)
        .filter((p): p is string => typeof p === "string");
      if (chatPaths.length < 6) {
        errors.push(`package.json "contributes.chatSkills" must list all 6 skill packs`);
      }
      if (!chatPaths.includes("./skills/modern-web-guidance/SKILL.md")) {
        errors.push(
          `package.json "contributes.chatSkills" must include "./skills/modern-web-guidance/SKILL.md"`,
        );
      }
      if (!chatPaths.includes("./skills/agency-consulting-operations/SKILL.md")) {
        errors.push(
          `package.json "contributes.chatSkills" must include "./skills/agency-consulting-operations/SKILL.md"`,
        );
      }
      for (const chatPath of chatPaths) {
        checkRelativePathExists(
          repoRoot,
          chatPath,
          "package.json contributes.chatSkills",
          errors,
        );
      }
    }
    const pi = pkg.pi as { skills?: string[] } | undefined;
    if (!pi || !Array.isArray(pi.skills) || !pi.skills.includes("./skills")) {
      errors.push(`package.json "pi.skills" must include "./skills"`);
    }
    const repoField = pkg.repository as { url?: unknown } | string | undefined;
    const repoUrl =
      typeof repoField === "string"
        ? repoField.trim()
        : repoField && typeof repoField === "object" && typeof repoField.url === "string"
          ? repoField.url.trim()
          : "";
    if (!repoUrl || (!repoUrl.startsWith("git+https://") && !repoUrl.startsWith("https://"))) {
      errors.push(`package.json "repository.url" must be a non-empty https:// or git+https:// URL`);
    }
    if (typeof pkg.homepage !== "string" || !pkg.homepage.trim().startsWith("https://")) {
      errors.push(`package.json "homepage" must be a non-empty https:// URL`);
    }
    const bugsField = pkg.bugs as { url?: unknown } | string | undefined;
    const bugsUrl =
      typeof bugsField === "string"
        ? bugsField.trim()
        : bugsField && typeof bugsField === "object" && typeof bugsField.url === "string"
          ? bugsField.url.trim()
          : "";
    if (!bugsUrl || !bugsUrl.startsWith("https://")) {
      errors.push(`package.json "bugs.url" must be a non-empty https:// URL`);
    }
  }

  // 2. plugin.json
  const pluginJson = readJsonStrict(
    path.join(repoRoot, "plugin.json"),
    "plugin.json",
    errors,
  );
  if (pluginJson) {
    if (
      pluginJson.$schema !==
      "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json"
    ) {
      errors.push(
        `plugin.json "$schema" must be "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json"`,
      );
    }
    if (pluginJson.name !== "modern-dx-guidance") {
      errors.push(`plugin.json "name" must be "modern-dx-guidance"`);
    }
    if (pluginJson.license !== "Apache-2.0") {
      errors.push(`plugin.json "license" must be "Apache-2.0"`);
    }
    const pluginSkills = pluginJson.skills as string[] | undefined;
    if (!Array.isArray(pluginSkills)) {
      errors.push(`plugin.json "skills" must be an array`);
    } else {
      if (!pluginSkills.includes("./skills/modern-web-guidance/")) {
        errors.push(`plugin.json "skills" must include "./skills/modern-web-guidance/"`);
      }
      if (!pluginSkills.includes("./skills/agency-consulting-operations/")) {
        errors.push(
          `plugin.json "skills" must include "./skills/agency-consulting-operations/"`,
        );
      }
      for (const skillPath of pluginSkills) {
        checkRelativePathExists(repoRoot, skillPath, "plugin.json skills", errors);
      }
    }
  }

  // 3. .claude-plugin/plugin.json
  const claudePlugin = readJsonStrict(
    path.join(repoRoot, ".claude-plugin", "plugin.json"),
    ".claude-plugin/plugin.json",
    errors,
  );
  if (claudePlugin && claudePlugin.name !== "modern-dx-guidance") {
    errors.push(`.claude-plugin/plugin.json "name" must be "modern-dx-guidance"`);
  }

  // 4. .claude-plugin/marketplace.json
  const claudeMkt = readJsonStrict(
    path.join(repoRoot, ".claude-plugin", "marketplace.json"),
    ".claude-plugin/marketplace.json",
    errors,
  );
  if (claudeMkt) {
    const plugins = claudeMkt.plugins as Array<{ source?: string }> | undefined;
    if (!Array.isArray(plugins) || plugins.length === 0) {
      errors.push(`.claude-plugin/marketplace.json must have non-empty "plugins" array`);
    } else if (typeof plugins[0].source === "string") {
      checkRelativePathExists(
        repoRoot,
        plugins[0].source,
        ".claude-plugin/marketplace.json",
        errors,
      );
    }
  }

  // 5. .cursor-plugin/plugin.json
  const cursorPlugin = readJsonStrict(
    path.join(repoRoot, ".cursor-plugin", "plugin.json"),
    ".cursor-plugin/plugin.json",
    errors,
  );
  if (cursorPlugin && cursorPlugin.name !== "modern-dx-guidance") {
    errors.push(`.cursor-plugin/plugin.json "name" must be "modern-dx-guidance"`);
  }

  // 6. .codex-plugin/plugin.json
  const codexPlugin = readJsonStrict(
    path.join(repoRoot, ".codex-plugin", "plugin.json"),
    ".codex-plugin/plugin.json",
    errors,
  );
  if (codexPlugin) {
    if (typeof codexPlugin.skills === "string") {
      checkRelativePathExists(
        repoRoot,
        codexPlugin.skills,
        ".codex-plugin/plugin.json skills",
        errors,
      );
    } else {
      errors.push(`.codex-plugin/plugin.json "skills" is required`);
    }
    const iface = codexPlugin.interface as Record<string, unknown> | undefined;
    if (!iface || typeof iface.displayName !== "string") {
      errors.push(`.codex-plugin/plugin.json "interface.displayName" is required`);
    }
    if (iface && typeof iface.composerIcon === "string") {
      checkRelativePathExists(
        repoRoot,
        iface.composerIcon,
        ".codex-plugin/plugin.json interface.composerIcon",
        errors,
      );
    }
    if (iface && typeof iface.logo === "string") {
      checkRelativePathExists(
        repoRoot,
        iface.logo,
        ".codex-plugin/plugin.json interface.logo",
        errors,
      );
    }
  }

  // 7. .agents/plugins/marketplace.json
  const agentsMkt = readJsonStrict(
    path.join(repoRoot, ".agents", "plugins", "marketplace.json"),
    ".agents/plugins/marketplace.json",
    errors,
  );
  if (agentsMkt) {
    const plugins = agentsMkt.plugins as
      | Array<{ source?: { path?: string } }>
      | undefined;
    if (!Array.isArray(plugins) || plugins.length === 0) {
      errors.push(`.agents/plugins/marketplace.json must have non-empty "plugins"`);
    } else if (typeof plugins[0]?.source?.path === "string") {
      checkRelativePathExists(
        repoRoot,
        plugins[0].source.path,
        ".agents/plugins/marketplace.json",
        errors,
      );
    }
  }

  // 8. .github/plugin/plugin.json
  const ghPlugin = readJsonStrict(
    path.join(repoRoot, ".github", "plugin", "plugin.json"),
    ".github/plugin/plugin.json",
    errors,
  );
  if (ghPlugin && ghPlugin.name !== "modern-dx-guidance") {
    errors.push(`.github/plugin/plugin.json "name" must be "modern-dx-guidance"`);
  }

  // 9. .grok-plugin/marketplace.json
  const grokMkt = readJsonStrict(
    path.join(repoRoot, ".grok-plugin", "marketplace.json"),
    ".grok-plugin/marketplace.json",
    errors,
  );
  if (grokMkt) {
    const plugins = grokMkt.plugins as Array<{ source?: string }> | undefined;
    if (!Array.isArray(plugins) || plugins.length === 0) {
      errors.push(`.grok-plugin/marketplace.json must have non-empty "plugins"`);
    } else if (typeof plugins[0].source === "string") {
      checkRelativePathExists(
        repoRoot,
        plugins[0].source,
        ".grok-plugin/marketplace.json",
        errors,
      );
    }
  }

  // 10. gemini-extension.json
  const geminiExt = readJsonStrict(
    path.join(repoRoot, "gemini-extension.json"),
    "gemini-extension.json",
    errors,
  );
  if (geminiExt && geminiExt.name !== "modern-dx-guidance") {
    errors.push(`gemini-extension.json "name" must be "modern-dx-guidance"`);
  }

  // 11. policies/modern-dx-guidance.toml
  const policyPath = path.join(repoRoot, "policies", "modern-dx-guidance.toml");
  if (!existsSync(policyPath)) {
    errors.push("Missing policy file: policies/modern-dx-guidance.toml");
  } else {
    const toml = readFileSync(policyPath, "utf8");
    const requiredTokens = [
      "[[rule]]",
      'toolName = "run_shell_command"',
      'commandRegex = "modern-dx"',
      'commandRegex = "modern-web"',
      'decision = "ask_user"',
      "priority = 100",
      'modes = ["plan"]',
    ];
    for (const token of requiredTokens) {
      if (!toml.includes(token)) {
        errors.push(
          `policies/modern-dx-guidance.toml missing required directive: ${token}`,
        );
      }
    }
  }

  // 12. kimi.plugin.json
  const kimiPlugin = readJsonStrict(
    path.join(repoRoot, "kimi.plugin.json"),
    "kimi.plugin.json",
    errors,
  );
  if (kimiPlugin) {
    if (kimiPlugin.name !== "modern-dx-guidance") {
      errors.push(`kimi.plugin.json "name" must be "modern-dx-guidance"`);
    }
    const skills = kimiPlugin.skills as string[] | undefined;
    if (!Array.isArray(skills) || skills.length < 6) {
      errors.push(`kimi.plugin.json "skills" must list all 6 skill paths`);
    } else {
      if (!skills.includes("./skills/agency-consulting-operations/")) {
        errors.push(
          `kimi.plugin.json "skills" must include "./skills/agency-consulting-operations/"`,
        );
      }
      for (const skillPath of skills) {
        checkRelativePathExists(
          repoRoot,
          skillPath,
          "kimi.plugin.json skills",
          errors,
        );
      }
    }
  }
}

function validateVendoredWebGuidance(repoRoot: string, errors: string[]): number {
  const noticesMd = path.join(repoRoot, "THIRD_PARTY_NOTICES.md");
  if (!existsSync(noticesMd)) {
    errors.push("Missing root THIRD_PARTY_NOTICES.md for vendored modern-web-guidance attribution");
  }

  const vendorRoot = path.join(repoRoot, "vendor", "modern-web-guidance");
  const upstreamJson = readJsonStrict(
    path.join(vendorRoot, "UPSTREAM.json"),
    "vendor/modern-web-guidance/UPSTREAM.json",
    errors,
  );
  let webGuideCount = 0;
  if (upstreamJson) {
    if (typeof upstreamJson.version !== "string" || upstreamJson.version.trim().length === 0) {
      errors.push(`vendor/modern-web-guidance/UPSTREAM.json missing "version"`);
    }
    if (typeof upstreamJson.integrity !== "string" || upstreamJson.integrity.trim().length === 0) {
      errors.push(`vendor/modern-web-guidance/UPSTREAM.json missing "integrity"`);
    }
    if (typeof upstreamJson.guideCount !== "number" || upstreamJson.guideCount < 100) {
      errors.push(
        `vendor/modern-web-guidance/UPSTREAM.json "guideCount" must be >= 100 (got ${String(upstreamJson.guideCount)})`,
      );
    } else {
      webGuideCount = upstreamJson.guideCount;
    }
  }

  for (const rel of [
    "LICENSE",
    "THIRD_PARTY_NOTICES",
    path.join("skill", "SKILL.md"),
    path.join("skill", "modern-web.mjs"),
    path.join("skill", "gen", "guides.json"),
  ]) {
    const abs = path.join(vendorRoot, rel);
    if (!existsSync(abs)) {
      errors.push(`Missing vendored file: vendor/modern-web-guidance/${rel.replace(/\\/g, "/")}`);
    }
  }

  const vendorSkillMd = path.join(vendorRoot, "skill", "SKILL.md");
  if (existsSync(vendorSkillMd)) {
    const parsed = parseFrontmatter(readFileSync(vendorSkillMd, "utf8"));
    if (!parsed) {
      errors.push("Missing or malformed YAML frontmatter in vendor/modern-web-guidance/skill/SKILL.md");
    } else {
      if (parsed.data.name !== "modern-web-guidance") {
        errors.push(
          `vendor/modern-web-guidance/skill/SKILL.md frontmatter "name" must be "modern-web-guidance"`,
        );
      }
      const desc = parsed.data.description;
      if (typeof desc !== "string" || desc.trim().length === 0 || desc.length > 1024) {
        errors.push(
          `vendor/modern-web-guidance/skill/SKILL.md frontmatter "description" must be 1-1024 chars`,
        );
      }
    }
  }

  const builtWebDir = path.join(repoRoot, "skills", "modern-web-guidance");
  if (existsSync(path.join(repoRoot, "skills"))) {
    for (const rel of [
      "SKILL.md",
      "modern-web.mjs",
      path.join("gen", "guides.json"),
      "LICENSE",
      "THIRD_PARTY_NOTICES",
    ]) {
      if (!existsSync(path.join(builtWebDir, rel))) {
        errors.push(`Missing built vendored file: skills/modern-web-guidance/${rel.replace(/\\/g, "/")}`);
      }
    }
  }

  return webGuideCount;
}

const NEUTRALITY_SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  "coverage",
  ".vscode",
  ".idea",
]);

const NEUTRALITY_BINARY_EXTS = new Set([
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
  ".i8",
  ".bmp",
  ".tiff",
  ".ttf",
  ".eot",
  ".otf",
  ".tar",
  ".tgz",
  ".7z",
  ".wasm",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".mp3",
  ".mp4",
  ".webm",
  ".mov",
  ".avi",
  ".bin",
  ".lockb",
]);

const SAFE_PLACEHOLDER_USERS = new Set([
  "user",
  "username",
  "your-user",
  "your_username",
  "example",
  "demo",
]);

const SAFE_EMAIL_DOMAINS = new Set([
  "example.com",
  "example.org",
  "example.net",
  "example.invalid",
  "users.noreply.github.com",
  "github.com",
  "schema.org",
]);

const SAFE_EXACT_EMAILS = new Set(["test@test.com"]);

function redactLineExcerpt(
  line: string,
  matchStart: number,
  matchLen: number,
): string {
  const masked =
    line.slice(0, matchStart) + "[REDACTED]" + line.slice(matchStart + matchLen);
  const trimmed = masked.trim();
  return trimmed.length > 120 ? `${trimmed.slice(0, 117)}...` : trimmed;
}

interface DynamicNeutralityRule {
  kind: string;
  regex: RegExp;
  skipVendored?: boolean;
  filterMatch?: (match: RegExpExecArray, line: string) => boolean;
}

function buildDynamicNeutralityRules(): DynamicNeutralityRule[] {
  // Construct sensitive tokens dynamically so this file never self-triggers neutrality scans.
  const winUserRegex = /[A-Za-z]:(?:\\{1,2}|\/)Users(?:\\{1,2}|\/)([^\\/\s"'`<>]+)/gi;
  const macUserRegex = /\/Users\/(?!username\b|your-user\b|user\b|<user>\b)([A-Za-z0-9._-]+)/g;
  const linuxUserRegex = /\/home\/(?!runner\b|node\b|ubuntu\b|user\b|username\b|<user>\b)([A-Za-z0-9._-]+)/g;

  const gemSeg = ["\\.gem", "ini"].join("");
  const antiSeg = ["anti", "gravity"].join("");
  const scratchSeg = ["scrat", "ch|bra", "in"].join("");
  const ideGeminiRegex = new RegExp(
    [gemSeg, antiSeg, `(?:${scratchSeg})`].join("(?:\\\\{1,2}|/)"),
    "gi",
  );

  const claudeSeg = ["\\.clau", "de"].join("");
  const projectsSeg = ["proj", "ects"].join("");
  const ideClaudeRegex = new RegExp(
    [claudeSeg, projectsSeg].join("(?:\\\\{1,2}|/)"),
    "gi",
  );

  const staleRepoRegex = new RegExp(
    ["modern", "dx[pc]", "guidance"].join("-"),
    "gi",
  );

  const internalPluginTokens = [
    ["two", "fold", "-", "(?:eng|ops|os)"].join(""),
    ["dx", "-", "ops"].join(""),
    ["r", "b", "a", "-", "(?:govern|engine|xray|gauntlet|board)"].join(""),
    ["r", "b", "a", "\\s+", "consult", "ing"].join(""),
    ["r", "b", "a", "consult", "ing"].join(""),
  ];
  const internalNameRegex = new RegExp(
    `\\b(?:${internalPluginTokens.join("|")})\\b`,
    "gi",
  );

  const internalHostRegex =
    /https?:\/\/[a-z0-9.-]+\.(?:corp|internal|localdomain)(?=$|[:/?#\s"'`<>])/gi;

  const emailRegex = /[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;

  const proprietaryPhrases = [
    ["PROPRIETARY", "AND", "CONFIDENTIAL"].join(" "),
    ["INTERNAL", "USE", "ONLY"].join(" "),
    ["DO", "NOT", "DISTRIBUTE"].join(" "),
  ];
  const proprietaryRegex = new RegExp(
    `\\b(?:${proprietaryPhrases.join("|")})\\b`,
    "g",
  );

  return [
    {
      kind: "personal_path_windows",
      regex: winUserRegex,
      filterMatch: (m) => {
        const userSeg = (m[1] ?? "").toLowerCase();
        return !SAFE_PLACEHOLDER_USERS.has(userSeg) && !/^<[^>]+>$/.test(m[1] ?? "");
      },
    },
    {
      kind: "personal_path_macos",
      regex: macUserRegex,
      filterMatch: (m) => !SAFE_PLACEHOLDER_USERS.has((m[1] ?? "").toLowerCase()),
    },
    {
      kind: "personal_path_linux",
      regex: linuxUserRegex,
      filterMatch: (m) => !SAFE_PLACEHOLDER_USERS.has((m[1] ?? "").toLowerCase()),
    },
    {
      kind: "ide_scratch_path",
      regex: ideGeminiRegex,
    },
    {
      kind: "ide_scratch_path",
      regex: ideClaudeRegex,
    },
    {
      kind: "stale_product_name",
      regex: staleRepoRegex,
    },
    {
      kind: "internal_name",
      regex: internalNameRegex,
      skipVendored: true,
    },
    {
      kind: "internal_hostname",
      regex: internalHostRegex,
      skipVendored: true,
    },
    {
      kind: "non_public_email",
      regex: emailRegex,
      skipVendored: true,
      filterMatch: (m, line) => {
        const full = m[0].toLowerCase();
        const domain = (m[1] ?? "").toLowerCase();
        if (SAFE_EMAIL_DOMAINS.has(domain) || SAFE_EXACT_EMAILS.has(full)) {
          return false;
        }
        // Skip versioned CDN/npm specifiers (e.g. pkg@1.0.0-rc.1 or /npm/@scope/pkg@1.2.3)
        if (/^\d/.test(domain)) {
          return false;
        }
        const before = line.slice(0, m.index);
        const after = line.slice(m.index + m[0].length);
        if (/(?:https?:\/\/\S+\/|\/npm\/|@)$/.test(before) || after.startsWith("/") || after.startsWith("(")) {
          return false;
        }
        // Skip Razor/decorator tokens immediately following an escaped control char (e.g. \n@Html.Sitecore)
        if (before.endsWith("\\") && /^[ntr]@/.test(m[0])) {
          return false;
        }
        if (domain.endsWith(".js") || domain.endsWith(".mjs") || domain.endsWith(".ts") || domain.endsWith(".css")) {
          return false;
        }
        return true;
      },
    },
    {
      kind: "proprietary_marking",
      regex: proprietaryRegex,
      skipVendored: true,
    },
  ];
}

export function validateNeutrality(repoRoot: string, errors: string[]): void {
  if (!existsSync(repoRoot)) {
    return;
  }
  const rules = buildDynamicNeutralityRules();

  const walk = (dir: string): void => {
    const entries = readdirSync(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (NEUTRALITY_SKIP_DIRS.has(entry.name)) {
          continue;
        }
        walk(fullPath);
        continue;
      }
      if (!entry.isFile()) {
        continue;
      }

      const ext = path.extname(entry.name).toLowerCase();
      if (NEUTRALITY_BINARY_EXTS.has(ext)) {
        continue;
      }

      let buf: Buffer;
      try {
        buf = readFileSync(fullPath);
      } catch {
        continue;
      }
      const probeLen = Math.min(buf.length, 8192);
      if (buf.subarray(0, probeLen).includes(0)) {
        continue;
      }

      const relPosix = path.relative(repoRoot, fullPath).replace(/\\/g, "/");
      const isVendored =
        relPosix.startsWith("vendor/modern-web-guidance/") ||
        relPosix.startsWith("skills/modern-web-guidance/");

      const text = buf.toString("utf8");
      const lines = text.split(/\r?\n/);

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        for (const rule of rules) {
          if (isVendored && rule.skipVendored) {
            continue;
          }
          rule.regex.lastIndex = 0;
          let match: RegExpExecArray | null;
          while ((match = rule.regex.exec(line)) !== null) {
            if (rule.filterMatch && !rule.filterMatch(match, line)) {
              if (!rule.regex.global) break;
              continue;
            }
            const excerpt = redactLineExcerpt(line, match.index, match[0].length);
            errors.push(
              `Neutrality violation (${rule.kind}) in ${relPosix}:${i + 1}: ${excerpt}`,
            );
            if (!rule.regex.global) break;
          }
        }
      }
    }
  };

  walk(repoRoot);
}

export function validateRepo(repoRoot: string): {
  ok: boolean;
  errors: string[];
  guideCount: number;
  webGuideCount: number;
} {
  const errors: string[] = [];

  // 1. Validate all 56 guides & GUIDE_REF links & negative-scope rules
  const validIds = validateGuides(repoRoot, errors);

  // 1b. Validate agency consulting-lifecycle role-coverage subsections across all 11 new guides
  validateAgencyRoleCoverage(repoRoot, errors);

  // 2. Validate primary SKILL.md & standalone skills-src/* packs
  validateSkillMdPack(
    path.join(repoRoot, "guides", "modern-dx-guidance", "SKILL.md"),
    "modern-dx-guidance",
    path.join(repoRoot, "guides", "modern-dx-guidance"),
    { requireSkillVersionPlaceholder: true, checkReferences: false },
    errors,
  );

  for (const packName of STANDALONE_SKILL_PACKS) {
    const packDir = path.join(repoRoot, "skills-src", packName);
    if (!existsSync(packDir)) {
      errors.push(`Missing standalone skill pack: skills-src/${packName}`);
      continue;
    }
    validateSkillMdPack(
      path.join(packDir, "SKILL.md"),
      packName,
      packDir,
      { requireSkillVersionPlaceholder: false, checkReferences: true },
      errors,
    );
  }

  // 3. Validate built skills/ output if present
  const builtPrimarySkill = path.join(
    repoRoot,
    "skills",
    "modern-dx-guidance",
    "SKILL.md",
  );
  if (existsSync(builtPrimarySkill)) {
    const builtRaw = readFileSync(builtPrimarySkill, "utf8");
    if (builtRaw.includes("SKILL_VERSION")) {
      errors.push(
        "Built skills/modern-dx-guidance/SKILL.md still contains unreplaced SKILL_VERSION placeholder",
      );
    }
  }

  // 4. Validate vendored modern-web-guidance + attribution
  const webGuideCount = validateVendoredWebGuidance(repoRoot, errors);

  // 5. Validate all 12 manifest/policy files + assets
  validateManifestsAndAssets(repoRoot, errors);

  // 6. Validate open-source neutrality across repository files
  validateNeutrality(repoRoot, errors);

  return {
    ok: errors.length === 0,
    errors,
    guideCount: validIds.size,
    webGuideCount,
  };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === import.meta.filename
) {
  const repoRoot = path.resolve(import.meta.dirname, "../..");
  const result = validateRepo(repoRoot);
  if (!result.ok) {
    process.stderr.write(
      `Validation failed with ${result.errors.length} error(s):\n` +
        result.errors.map((e) => `  - ${e}`).join("\n") +
        "\n",
    );
    process.exitCode = 1;
  } else {
    const totalSkillPacks = 2 + STANDALONE_SKILL_PACKS.length;
    process.stdout.write(
      `Validation passed (${result.guideCount} DX guides, ${result.webGuideCount} vendored web guides, ${totalSkillPacks} skill packs, 12 manifests/policies).\n`,
    );
  }
}
