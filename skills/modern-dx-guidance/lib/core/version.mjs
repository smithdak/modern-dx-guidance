import { existsSync, readFileSync } from "node:fs";
import { getPackageJsonPath, getSkillVersionFile } from "./data-dir.mjs";

export function getPackageVersion()         {
  const pkgPath = getPackageJsonPath();
  if (!existsSync(pkgPath)) {
    return "0.0.0";
  }
  try {
    const parsed = JSON.parse(readFileSync(pkgPath, "utf8"))     
                        
     ;
    return typeof parsed.version === "string" ? parsed.version : "0.0.0";
  } catch {
    return "0.0.0";
  }
}

export function getSkillVersion()         {
  const versionPath = getSkillVersionFile();
  if (existsSync(versionPath)) {
    return readFileSync(versionPath, "utf8").trim();
  }
  return getPackageVersion();
}

export function checkSkillVersion(callerVersion        )   
              
                   
                   
  {
  const expected = getSkillVersion();
  const trimmed = callerVersion.trim();
  if (trimmed === expected) {
    return { ok: true, expected };
  }
  return {
    ok: false,
    expected,
    warning: `Note: Installed skill version (${trimmed}) differs from CLI skill version (${expected}). Run "npx -y modern-dx-guidance@latest update" to refresh your installed skill.`,
  };
}
