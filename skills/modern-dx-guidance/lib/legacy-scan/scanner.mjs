import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import {
  getRuleSuite,
  LEGACY_RULES,
  scanFileContent,
                     
                 
} from "./rules.mjs";

                                       
                  
                
                            
 

                                   
                        
                           
                            
                    
                          
               
                                 
 

                                    
                    
                       
                          
                    
                          
               
 

const DEFAULT_IGNORED_DIR_NAMES = new Set        ([
  "node_modules",
  ".git",
  "dist",
  ".next",
  "build",
  "coverage",
  ".agents",
  ".claude",
  ".cursor",
  ".codex",
  ".gemini",
]);

const SELF_REPO_IGNORED_DIR_NAMES = new Set        ([
  "docs",
  "evals",
  "guides",
  "skills",
  "skills-src",
  "tests",
  "vendor",
]);

const SELF_REPO_IGNORED_REL_FILES = new Set        ([
  "src/legacy-scan/rules.ts",
  "src/legacy-scan/security-siteimprove-rules.ts",
  "src/wcag-scan/rules.ts",
  "src/wcag-scan/analyzer.ts",
  "src/wcag-scan/dom-parser.ts",
  "src/wcag-scan/contrast.ts",
  "src/wcag-scan/cdp-client.ts",
  "src/wcag-scan/render-engine.ts",
  "src/wcag-scan/scanner.ts",
  "src/wcag-scan/reporters.ts",
  "src/wcag-scan/cli.ts",
  "src/cli/doctor.ts",
  "CHANGELOG.md",
  "CONTRIBUTING.md",
  "README.md",
  "ROADMAP.md",
  "SECURITY.md",
  "AGENTS.md",
  "THIRD_PARTY_NOTICES.md",
]);

const BINARY_EXTENSIONS = new Set        ([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".bmp",
  ".tiff",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".otf",
  ".pdf",
  ".zip",
  ".gz",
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

export function toPosixPath(filePath        )         {
  return filePath.replace(/\\/g, "/");
}

function isSelfGuidanceRepo(dirPath        )          {
  const pkgPath = path.join(dirPath, "package.json");
  if (!existsSync(pkgPath)) {
    return false;
  }
  try {
    const parsed = JSON.parse(readFileSync(pkgPath, "utf8"))     
                     
     ;
    return parsed.name === "modern-dx-guidance";
  } catch {
    return false;
  }
}

function isBinaryBuffer(buf        )          {
  const checkLen = Math.min(buf.length, 8192);
  for (let i = 0; i < checkLen; i++) {
    if (buf[i] === 0) {
      return true;
    }
  }
  return false;
}

function collectEligibleFiles(
  targetPaths          ,
  cwd        ,
  includeSkills         ,
)                                              {
  const files                                              = [];
  const seenAbs = new Set        ();

  for (const rawTarget of targetPaths) {
    const absTarget = path.resolve(cwd, rawTarget);
    if (!existsSync(absTarget)) {
      throw new Error(`Target path does not exist: ${rawTarget}`);
    }

    const st = statSync(absTarget);
    if (st.isFile()) {
      const ext = path.extname(absTarget).toLowerCase();
      if (!BINARY_EXTENSIONS.has(ext) && !seenAbs.has(absTarget)) {
        seenAbs.add(absTarget);
        const rel = toPosixPath(path.relative(cwd, absTarget)) || path.basename(absTarget);
        files.push({ absPath: absTarget, relPath: rel });
      }
      continue;
    }

    if (!st.isDirectory()) {
      continue;
    }

    const selfRepo = !includeSkills && isSelfGuidanceRepo(absTarget);
    const rootBase = absTarget;

    const walk = (dir        )       => {
      const entries = readdirSync(dir, { withFileTypes: true });
      entries.sort((a, b) => a.name.localeCompare(b.name));

      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        const relFromTarget = toPosixPath(path.relative(rootBase, full));

        if (entry.isDirectory()) {
          if (DEFAULT_IGNORED_DIR_NAMES.has(entry.name)) {
            continue;
          }
          if (relFromTarget === ".github/skills") {
            continue;
          }
          if (
            selfRepo &&
            (relFromTarget === ".github/ISSUE_TEMPLATE" ||
              relFromTarget === ".github/workflows")
          ) {
            continue;
          }
          if (selfRepo && dir === rootBase && SELF_REPO_IGNORED_DIR_NAMES.has(entry.name)) {
            continue;
          }
          walk(full);
        } else if (entry.isFile()) {
          if (selfRepo && SELF_REPO_IGNORED_REL_FILES.has(relFromTarget)) {
            continue;
          }
          const ext = path.extname(entry.name).toLowerCase();
          if (BINARY_EXTENSIONS.has(ext)) {
            continue;
          }
          if (!seenAbs.has(full)) {
            seenAbs.add(full);
            const relFromCwd = toPosixPath(path.relative(cwd, full));
            files.push({
              absPath: full,
              relPath: relFromCwd || relFromTarget,
            });
          }
        }
      }
    };

    walk(absTarget);
  }

  return files;
}

export function scanTargets(options                   )                   {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const targets = options.targets.length > 0 ? options.targets : ["."];
  const includeSkills = options.includeSkills ?? false;
  const maxFiles = options.maxFiles ?? 0;

  const eligibleFiles = collectEligibleFiles(targets, cwd, includeSkills);
  const filesToScan =
    maxFiles > 0 ? eligibleFiles.slice(0, maxFiles) : eligibleFiles;

  const loaded                                              = [];
  let workspaceHasSitecoreContentSdk = false;

  for (const file of filesToScan) {
    let rawBuf        ;
    try {
      rawBuf = readFileSync(file.absPath);
    } catch {
      continue;
    }
    if (isBinaryBuffer(rawBuf)) {
      continue;
    }
    const content = rawBuf.toString("utf8");
    if (/@sitecore-content-sdk\//.test(content)) {
      workspaceHasSitecoreContentSdk = true;
    }
    loaded.push({ relPath: file.relPath, content });
  }

  const grouped = new Map                         ();

  for (const item of loaded) {
    const hits = scanFileContent(item.relPath, item.content, {
      workspaceHasSitecoreContentSdk,
    });
    for (const hit of hits) {
      if (options.guideFilter && hit.guideId !== options.guideFilter) {
        continue;
      }
      if (
        options.suiteFilter &&
        getRuleSuite(hit.finding.ruleId) !== options.suiteFilter
      ) {
        continue;
      }
      const list = grouped.get(hit.guideId) ?? [];
      list.push(hit.finding);
      grouped.set(hit.guideId, list);
    }
  }

  const guides                         = [];
  let totalFindings = 0;

  for (const [guideId, findings] of grouped.entries()) {
    findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
    totalFindings += findings.length;
    guides.push({
      guideId,
      count: findings.length,
      findings,
    });
  }

  guides.sort((a, b) => b.count - a.count || a.guideId.localeCompare(b.guideId));

  let note =
    "Review keepWhen and dropWhen heuristics before migrating each finding.";
  if (maxFiles > 0 && eligibleFiles.length > maxFiles) {
    note = `Scanned ${loaded.length} of ${eligibleFiles.length} eligible files due to --max-files ${maxFiles}. ${note}`;
  } else if (totalFindings === 0) {
    if (options.suiteFilter === "security") {
      note = "No Snyk-style security vulnerabilities (SAST, secrets, config, supply-chain) or insecure DXP/Martech patterns detected.";
    } else if (options.suiteFilter === "siteimprove") {
      note = "No Siteimprove-style Site Quality or Technical SEO issues detected.";
    } else {
      note = "No deprecated DXP, commerce, or Martech patterns detected.";
    }
  }

  return {
    totalFindings,
    scannedFileCount: loaded.length,
    eligibleFileCount: eligibleFiles.length,
    targets: targets.map((t) => toPosixPath(t)),
    ...(options.suiteFilter ? { suiteFilter: options.suiteFilter } : {}),
    note,
    guides,
  };
}

export function getKnownScanGuideIds()              {
  return new Set(LEGACY_RULES.map((r) => r.guideId));
}
