import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

                                          
              
                   
                   
 

/**
 * Resolves the base directory containing package.json / skill-version.txt
 * strictly relative to import.meta.dirname:
 * - Installed/built bundle: import.meta.dirname is <skillRoot>/lib/cli -> ../.. is <skillRoot>
 * - Direct source execution: import.meta.dirname is <repo>/src/cli -> ../.. is <repo>
 */
export function resolveRuntimeBaseDir(fromDir         = import.meta.dirname)         {
  const candidates = [
    fromDir,
    path.resolve(fromDir, ".."),
    path.resolve(fromDir, "../.."),
  ];

  for (const dir of candidates) {
    if (existsSync(path.join(dir, "skill-version.txt"))) {
      return dir;
    }
  }

  for (const dir of candidates) {
    if (existsSync(path.join(dir, "package.json"))) {
      return dir;
    }
  }

  return path.resolve(fromDir, "../..");
}

export function getPackageVersion(fromDir         = import.meta.dirname)         {
  const baseDir = resolveRuntimeBaseDir(fromDir);
  const pkgPath = path.join(baseDir, "package.json");
  if (existsSync(pkgPath)) {
    try {
      const parsed = JSON.parse(readFileSync(pkgPath, "utf8"))                         ;
      if (typeof parsed.version === "string" && parsed.version.trim().length > 0) {
        return parsed.version.trim();
      }
    } catch {
      // Fallback below
    }
  }
  return "1.0.0";
}

export function getSkillVersion(fromDir         = import.meta.dirname)         {
  const baseDir = resolveRuntimeBaseDir(fromDir);
  const candidates = [
    path.join(baseDir, "skill-version.txt"),
    path.join(baseDir, "skills", "modern-dx-guidance", "skill-version.txt"),
  ];

  for (const versionPath of candidates) {
    if (existsSync(versionPath)) {
      const content = readFileSync(versionPath, "utf8").trim();
      if (content.length > 0) {
        return content;
      }
    }
  }

  return getPackageVersion(fromDir);
}

export function checkSkillVersion(
  callerVersion        ,
  fromDir         = import.meta.dirname,
)                          {
  const expected = getSkillVersion(fromDir);
  const trimmed = callerVersion.trim();
  if (trimmed === expected || trimmed === "SKILL_VERSION") {
    return { ok: true, expected };
  }
  return {
    ok: false,
    expected,
    warning:
      `Warning: Your installed SKILL.md (v${trimmed}) does not match modern-dx-guidance v${expected}. ` +
      `Run "npx -y modern-dx-guidance@latest update" to refresh.`,
  };
}
