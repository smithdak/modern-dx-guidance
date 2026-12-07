import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { analyzeStaticSource, computeWcagScore } from "./analyzer.mjs";
import { discoverBrowserBinary, evaluateModeBCdp } from "./cdp-client.mjs";
import { evaluateModeARenderedHtml, isHttpUrl } from "./render-engine.mjs";
             
              
            
                
               
               
                    

                                                         

                                         
                           
                
                          
 

                                 
                        
                     
                       
                    
                
                
                   
                     
                       
                         
                            
                           
                            
                              
                    
               
                                       
                          
 

                                  
                    
                      
                    
                    
                             
                    
                          
               
 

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
  "evals",
  "guides",
  "skills",
  "skills-src",
  "tests",
  "vendor",
]);

const SELF_REPO_IGNORED_REL_FILES = new Set        ([
  "src/wcag-scan/rules.ts",
  "src/wcag-scan/contrast.ts",
  "src/wcag-scan/dom-parser.ts",
  "src/wcag-scan/analyzer.ts",
  "src/wcag-scan/cdp-client.ts",
  "src/wcag-scan/render-engine.ts",
  "src/wcag-scan/scanner.ts",
  "src/wcag-scan/reporters.ts",
  "src/wcag-scan/cli.ts",
  "src/legacy-scan/rules.ts",
  "src/legacy-scan/security-siteimprove-rules.ts",
  "src/legacy-scan/scanner.ts",
  "src/legacy-scan/reporters.ts",
  "src/legacy-scan/cli.ts",
  "src/cli/doctor.ts",
  "CHANGELOG.md",
  "CONTRIBUTING.md",
  "README.md",
  "ROADMAP.md",
  "SECURITY.md",
  "AGENTS.md",
  "THIRD_PARTY_NOTICES.md",
]);

const WCAG_ELIGIBLE_EXTENSIONS = new Set        ([
  ".html",
  ".htm",
  ".jsx",
  ".tsx",
  ".vue",
  ".svelte",
  ".astro",
  ".css",
  ".scss",
  ".less",
]);

const HTML_EXTENSIONS = new Set        ([".html", ".htm"]);

const PRINCIPLE_ORDER                           = [
  "perceivable",
  "operable",
  "understandable",
  "robust",
];

const SEVERITY_RANK                               = {
  error: 3,
  warning: 2,
  note: 1,
};

export function toPosixPath(filePath        )         {
  return filePath.replace(/\\/g, "/");
}

function isSelfGuidanceRepo(dirPath        )          {
  const pkgPath = path.join(dirPath, "package.json");
  if (!existsSync(pkgPath)) return false;
  try {
    const parsed = JSON.parse(readFileSync(pkgPath, "utf8"))                      ;
    return parsed.name === "modern-dx-guidance";
  } catch {
    return false;
  }
}

                         
                  
                  
                      
              
 

function collectEligibleFiles(
  fileTargets          ,
  cwd        ,
  includeSkills         ,
)                  {
  const files                  = [];
  const seenAbs = new Set        ();

  for (const rawTarget of fileTargets) {
    const absTarget = path.resolve(cwd, rawTarget);
    if (!existsSync(absTarget)) {
      throw new Error(`Target path does not exist: ${rawTarget}`);
    }

    const st = statSync(absTarget);
    if (st.isFile()) {
      const ext = path.extname(absTarget).toLowerCase();
      if (WCAG_ELIGIBLE_EXTENSIONS.has(ext) && !seenAbs.has(absTarget)) {
        seenAbs.add(absTarget);
        const rel = toPosixPath(path.relative(cwd, absTarget)) || path.basename(absTarget);
        files.push({
          absPath: absTarget,
          relPath: rel,
          siteRootAbs: path.dirname(absTarget),
          ext,
        });
      }
      continue;
    }

    if (!st.isDirectory()) continue;

    const selfRepo = !includeSkills && isSelfGuidanceRepo(absTarget);
    const rootBase = absTarget;

    const walk = (dir        )       => {
      const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
        a.name.localeCompare(b.name),
      );

      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        const relFromTarget = toPosixPath(path.relative(rootBase, full));

        if (entry.isDirectory()) {
          if (DEFAULT_IGNORED_DIR_NAMES.has(entry.name)) continue;
          if (relFromTarget === ".github/skills") continue;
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
          if (!WCAG_ELIGIBLE_EXTENSIONS.has(ext)) continue;
          if (!seenAbs.has(full)) {
            seenAbs.add(full);
            const relFromCwd = toPosixPath(path.relative(cwd, full));
            const relParts = relFromTarget.split("/");
            const siteRootAbs =
              selfRepo && relParts[0] === "docs"
                ? path.join(rootBase, "docs")
                : rootBase;
            files.push({
              absPath: full,
              relPath: relFromCwd || relFromTarget,
              siteRootAbs,
              ext,
            });
          }
        }
      }
    };

    walk(absTarget);
  }

  return files;
}

function mergeRenderedFindings(
  modeAFindings               ,
  modeBFindings               ,
)                {
  const merged = [...modeAFindings];
  const seenKeys = new Set        (
    modeAFindings.map(
      (f) => `${f.ruleId}|${f.file}|${f.selector ?? ""}`,
    ),
  );

  for (const b of modeBFindings) {
    const key = `${b.ruleId}|${b.file}|${b.selector ?? ""}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      merged.push(b);
    }
  }
  return merged;
}

export async function scanWcagTargets(
  options                 ,
)                          {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const targets = options.targets.length > 0 ? options.targets : ["."];
  const mode               = options.mode ?? "all";
  const level            = options.level ?? "AA";
  const viewports                 =
    options.viewports && options.viewports.length > 0
      ? [...options.viewports]
      : ["desktop", "mobile"];
  const includeSkills = options.includeSkills ?? false;
  const maxFiles = options.maxFiles ?? 0;

  const urlTargets = targets.filter((t) => isHttpUrl(t));
  const pathTargets = targets.filter((t) => !isHttpUrl(t));

  if (mode === "static" && urlTargets.length > 0 && pathTargets.length === 0) {
    throw new Error("HTTP/HTTPS URL targets require --mode rendered or --mode all.");
  }

  const eligibleFiles =
    pathTargets.length > 0 ? collectEligibleFiles(pathTargets, cwd, includeSkills) : [];
  const filesToScan =
    maxFiles > 0 ? eligibleFiles.slice(0, maxFiles) : eligibleFiles;

  const allFindings                = [];
  let scannedFileCount = 0;
  let renderedTargetCount = 0;
  let browserUsed = false;
  let browserEngine                    ;
  let cdpFallbackReason                    ;

  const shouldTryBrowser =
    mode !== "static" &&
    options.browser !== false &&
    (options.browser === true || discoverBrowserBinary() !== null);

  // 1. Scan local files
  for (const file of filesToScan) {
    const isHtml = HTML_EXTENSIONS.has(file.ext);

    if (mode === "rendered" && !isHtml) {
      continue;
    }

    let content        ;
    try {
      content = readFileSync(file.absPath, "utf8");
    } catch {
      continue;
    }
    scannedFileCount++;

    if (isHtml && mode !== "static") {
      renderedTargetCount++;
      const modeARes = await evaluateModeARenderedHtml({
        targetLabel: file.relPath,
        htmlFileAbs: file.absPath,
        siteRootAbs: file.siteRootAbs,
        htmlContent: content,
        level,
        viewports,
      });

      let targetFindings = modeARes.findings;
      if (shouldTryBrowser) {
        const cdpRes = await evaluateModeBCdp({
          targetLabel: file.relPath,
          htmlFileAbs: file.absPath,
          siteRootAbs: file.siteRootAbs,
          level,
          viewports,
        });
        if (cdpRes.available) {
          browserUsed = true;
          browserEngine = cdpRes.browserPath ? path.basename(cdpRes.browserPath) : "chromium";
          targetFindings = mergeRenderedFindings(targetFindings, cdpRes.findings);
        } else if (cdpRes.error) {
          cdpFallbackReason = cdpRes.error;
        }
      }
      allFindings.push(...targetFindings);
    } else {
      const staticFindings = analyzeStaticSource(file.relPath, content, {
        level,
        viewport: viewports[0],
      });
      allFindings.push(...staticFindings);
    }
  }

  // 2. Scan HTTP/HTTPS URL targets (rendered Mode A + optional Mode B)
  if (mode !== "static") {
    for (const url of urlTargets) {
      renderedTargetCount++;
      let modeAFindings                = [];
      let modeAError                    ;
      try {
        const modeARes = await evaluateModeARenderedHtml({
          targetLabel: url,
          htmlUrl: url,
          level,
          viewports,
        });
        modeAFindings = modeARes.findings;
      } catch (err         ) {
        modeAError = err instanceof Error ? err.message : String(err);
      }

      if (shouldTryBrowser) {
        const cdpRes = await evaluateModeBCdp({
          targetLabel: url,
          url,
          level,
          viewports,
        });
        if (cdpRes.available) {
          browserUsed = true;
          browserEngine = cdpRes.browserPath ? path.basename(cdpRes.browserPath) : "chromium";
          allFindings.push(...mergeRenderedFindings(modeAFindings, cdpRes.findings));
          continue;
        } else if (cdpRes.error) {
          cdpFallbackReason = cdpRes.error;
        }
      }

      if (modeAError && modeAFindings.length === 0) {
        throw new Error(modeAError);
      }
      allFindings.push(...modeAFindings);
    }
  }

  // Sort deterministically
  allFindings.sort(
    (a, b) =>
      SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
      a.file.localeCompare(b.file) ||
      a.line - b.line ||
      a.ruleId.localeCompare(b.ruleId),
  );

  // Group by WCAG principle
  const grouped = new Map                              ();
  for (const p of PRINCIPLE_ORDER) {
    grouped.set(p, []);
  }
  for (const f of allFindings) {
    grouped.get(f.principle) .push(f);
  }

  const principles                           = [];
  for (const p of PRINCIPLE_ORDER) {
    const list = grouped.get(p) ?? [];
    if (list.length > 0) {
      principles.push({
        principle: p,
        count: list.length,
        findings: list,
      });
    }
  }

  const scoreSummary = computeWcagScore(allFindings);

  const notes           = [];
  if (maxFiles > 0 && eligibleFiles.length > maxFiles) {
    notes.push(`Scanned ${scannedFileCount} of ${eligibleFiles.length} eligible files (--max-files ${maxFiles}).`);
  }
  if (renderedTargetCount > 0) {
    if (browserUsed) {
      notes.push(`Rendered evaluation used Mode A CSSOM + Mode B headless browser CDP (${browserEngine}) across ${viewports.join("+")} viewport(s).`);
    } else if (options.browser === true && cdpFallbackReason) {
      notes.push(`Browser CDP unavailable (${cdpFallbackReason}); fell back cleanly to Mode A CSSOM+DOM evaluator.`);
    } else {
      notes.push(`Rendered evaluation used deterministic Mode A CSSOM+DOM evaluator across ${viewports.join("+")} viewport(s).`);
    }
  }
  if (allFindings.length === 0) {
    notes.push(`Clean WCAG 2.2 ${level} audit: 0 findings detected.`);
  }

  return {
    totalFindings: allFindings.length,
    errorCount: scoreSummary.errorCount,
    warningCount: scoreSummary.warningCount,
    noteCount: scoreSummary.noteCount,
    score: scoreSummary.score,
    grade: scoreSummary.grade,
    level,
    mode,
    browserUsed,
    ...(browserEngine ? { browserEngine } : {}),
    viewports,
    scannedFileCount,
    eligibleFileCount: eligibleFiles.length,
    renderedTargetCount,
    targets: targets.map((t) => (isHttpUrl(t) ? t : toPosixPath(t))),
    note: notes.join(" "),
    principles,
    findings: allFindings,
  };
}
