import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Resolves package, skill, gen, and guides directories strictly relative to `import.meta.dirname`.
 * Supports:
 * 1. Running from built/installed `skills/modern-dx-guidance/*.mjs`
 * 2. Running from built/installed `skills/modern-dx-guidance/lib/<subdir>/*.mjs`
 * 3. Running directly from repo `src/<subdir>/*.ts` during development/build/test
 */
function resolveLayout(): {
  skillRoot: string;
  repoRoot: string | null;
} {
  const here = import.meta.dirname;
  const twoUp = path.resolve(here, "../..");

  // Case 1: executing directly inside skills/modern-dx-guidance/
  if (
    existsSync(path.join(here, "gen")) ||
    existsSync(path.join(here, "skill-version.txt"))
  ) {
    return { skillRoot: here, repoRoot: null };
  }

  // Case 2: executing inside skills/modern-dx-guidance/lib/<subdir>/
  if (
    existsSync(path.join(twoUp, "gen")) ||
    existsSync(path.join(twoUp, "skill-version.txt"))
  ) {
    return { skillRoot: twoUp, repoRoot: null };
  }

  // Case 3: executing inside repo src/<subdir>/
  if (
    existsSync(path.join(twoUp, "src")) &&
    existsSync(path.join(twoUp, "package.json"))
  ) {
    return {
      skillRoot: path.join(twoUp, "skills", "modern-dx-guidance"),
      repoRoot: twoUp,
    };
  }

  // Fallback
  return { skillRoot: twoUp, repoRoot: null };
}

export function getSkillRoot(): string {
  return resolveLayout().skillRoot;
}

export function getPackageRoot(): string {
  const { skillRoot, repoRoot } = resolveLayout();
  return repoRoot ?? skillRoot;
}

export function getGenDir(): string {
  return path.join(getSkillRoot(), "gen");
}

export function getGuidesDir(): string {
  const { skillRoot, repoRoot } = resolveLayout();
  const builtGuides = path.join(skillRoot, "guides");
  if (existsSync(builtGuides)) {
    return builtGuides;
  }
  if (repoRoot) {
    return path.join(repoRoot, "guides");
  }
  return builtGuides;
}

export function getSourceGuidesDir(): string {
  const { skillRoot, repoRoot } = resolveLayout();
  if (repoRoot) {
    return path.join(repoRoot, "guides");
  }
  return path.join(skillRoot, "guides");
}

export function getSkillVersionFile(): string {
  return path.join(getSkillRoot(), "skill-version.txt");
}

export function getPackageJsonPath(): string {
  const { skillRoot, repoRoot } = resolveLayout();
  const skillPkg = path.join(skillRoot, "package.json");
  if (existsSync(skillPkg)) {
    return skillPkg;
  }
  if (repoRoot) {
    return path.join(repoRoot, "package.json");
  }
  return skillPkg;
}
