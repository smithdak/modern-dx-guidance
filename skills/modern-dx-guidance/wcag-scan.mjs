#!/usr/bin/env node
import {
  existsSync,
  mkdirSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { getSkillVersion } from "./lib/cli/version.mjs";
import {
  formatWcagMarkdownReport,
  formatWcagSarifReport,
  formatWcagTextReport,
} from "./lib/wcag-scan/reporters.mjs";
                                                          
import {
  scanWcagTargets,
                    
} from "./lib/wcag-scan/scanner.mjs";

                                                                    

const VALID_FORMATS = new Set        (["text", "json", "markdown", "sarif"]);
const VALID_MODES = new Set        (["all", "static", "rendered"]);
const VALID_LEVELS = new Set        (["a", "aa", "aaa"]);
const VALID_VIEWPORTS = new Set        (["desktop", "mobile", "both"]);

                                    
                   
                 
                 
          
                          
                       
                         
                      
                  
                  
                     
                       
                         
    
 

function validateOutputPath(
  rawPath        ,
)                                                                {
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.includes("\0")) {
    return { ok: false, error: "Error: --output requires a valid file path.\n" };
  }
  if (trimmed.endsWith("/") || trimmed.endsWith("\\")) {
    return {
      ok: false,
      error: `Error: --output path "${rawPath}" appears to be a directory.\n`,
    };
  }
  const resolved = path.resolve(trimmed);
  if (existsSync(resolved)) {
    try {
      if (statSync(resolved).isDirectory()) {
        return {
          ok: false,
          error: `Error: --output path "${rawPath}" is a directory.\n`,
        };
      }
    } catch {
      return {
        ok: false,
        error: `Error: Unable to inspect --output path "${rawPath}".\n`,
      };
    }
  }
  return { ok: true, resolved };
}

function parseViewports(raw        )                        {
  const norm = raw.trim().toLowerCase();
  if (!VALID_VIEWPORTS.has(norm)) return null;
  if (norm === "both") return ["desktop", "mobile"];
  return [norm                ];
}

function parseLevel(raw        )                   {
  const norm = raw.trim().toLowerCase();
  if (!VALID_LEVELS.has(norm)) return null;
  return norm.toUpperCase()             ;
}

export async function runWcagScanCli(
  args          ,
)                             {
  let jsonFlag = false;
  let explicitFormat                            ;
  let mode               = "all";
  let browser                     ;
  let level            = "AA";
  let viewports                 = ["desktop", "mobile"];
  let outputPath                    ;
  let failOnFindings = false;
  let maxFiles = 0;
  let includeSkills = false;
  const targets           = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--help" || arg === "-h") {
      return {
        exitCode: 0,
        stdout:
          `Usage: modern-dx-guidance wcag-scan [paths-or-urls...] [options]\n\n` +
          `Siteimprove-style Frontier WCAG 2.2 Accessibility & Digital Quality Scanner\n` +
          `22 rules with 0-100 Accessibility & Quality Score, A/AA/AAA conformance levels,\n` +
          `POUR breakdown, broken/placeholder link checks, and actionable remediation across\n` +
          `static source & rendered DOM/CSSOM + optional Chrome/Edge CDP evaluation.\n\n` +
          `Options:\n` +
          `  --mode <mode>        all | static | rendered (default: all)\n` +
          `  --browser            Force headless Chrome/Edge CDP evaluation when available\n` +
          `  --no-browser         Disable browser CDP and use deterministic Mode A CSSOM+DOM only\n` +
          `  --level <lvl>        WCAG conformance level: a | aa | aaa (default: aa)\n` +
          `  --viewport <vp>      desktop | mobile | both (default: both)\n` +
          `  --format <fmt>       text | json | markdown | sarif (default: text)\n` +
          `  --json               Alias for --format json\n` +
          `  --output <path>      Write formatted report to file instead of stdout\n` +
          `  --fail-on-findings   Exit with code 1 when one or more findings are detected\n` +
          `  --max-files <n>      Maximum eligible files to scan (0 = unlimited)\n` +
          `  --include-skills     Include evals/, guides/, skills/, skills-src/, tests/, vendor/\n` +
          `  -h, --help           Show help\n`,
        stderr: "",
      };
    } else if (arg === "--json") {
      jsonFlag = true;
    } else if (arg === "--browser" || arg === "--cdp") {
      browser = true;
    } else if (arg === "--no-browser") {
      browser = false;
    } else if (arg === "--fail-on-findings") {
      failOnFindings = true;
    } else if (arg === "--include-skills") {
      includeSkills = true;
    } else if (arg === "--mode" || arg.startsWith("--mode=")) {
      const val = arg === "--mode" ? args[++i] : arg.slice("--mode=".length);
      if (!val || val.startsWith("-")) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: "Error: --mode requires a value (all | static | rendered).\n",
        };
      }
      const norm = val.trim().toLowerCase();
      if (!VALID_MODES.has(norm)) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: `Error: Invalid mode "${val}". Valid modes: all, static, rendered.\n`,
        };
      }
      mode = norm                ;
    } else if (arg === "--level" || arg.startsWith("--level=")) {
      const val = arg === "--level" ? args[++i] : arg.slice("--level=".length);
      if (!val || val.startsWith("-")) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: "Error: --level requires a value (a | aa | aaa).\n",
        };
      }
      const parsed = parseLevel(val);
      if (!parsed) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: `Error: Invalid level "${val}". Valid levels: a, aa, aaa.\n`,
        };
      }
      level = parsed;
    } else if (arg === "--viewport" || arg.startsWith("--viewport=")) {
      const val = arg === "--viewport" ? args[++i] : arg.slice("--viewport=".length);
      if (!val || val.startsWith("-")) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: "Error: --viewport requires a value (desktop | mobile | both).\n",
        };
      }
      const parsed = parseViewports(val);
      if (!parsed) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: `Error: Invalid viewport "${val}". Valid values: desktop, mobile, both.\n`,
        };
      }
      viewports = parsed;
    } else if (arg === "--format" || arg.startsWith("--format=")) {
      const val = arg === "--format" ? args[++i] : arg.slice("--format=".length);
      if (!val || val.startsWith("-")) {
        return {
          exitCode: 1,
          stdout: "",
          stderr:
            "Error: --format requires a value. Valid formats: text, json, markdown, sarif.\n",
        };
      }
      const norm = val.trim().toLowerCase();
      if (!VALID_FORMATS.has(norm)) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: `Error: Invalid format "${val}". Valid formats: text, json, markdown, sarif.\n`,
        };
      }
      explicitFormat = norm                  ;
    } else if (arg === "--output" || arg.startsWith("--output=")) {
      const val = arg === "--output" ? args[++i] : arg.slice("--output=".length);
      if (!val || val.startsWith("-")) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: "Error: --output requires a file path.\n",
        };
      }
      outputPath = val;
    } else if (arg === "--max-files" || arg.startsWith("--max-files=")) {
      const raw = arg === "--max-files" ? args[++i] : arg.slice("--max-files=".length);
      const parsed = Number(raw);
      if (
        raw === undefined ||
        raw.trim() === "" ||
        !Number.isInteger(parsed) ||
        parsed < 0
      ) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: "Error: --max-files requires a non-negative integer.\n",
        };
      }
      maxFiles = parsed;
    } else if (arg.startsWith("-")) {
      return {
        exitCode: 1,
        stdout: "",
        stderr: `Error: Unknown option "${arg}".\n`,
      };
    } else {
      targets.push(arg);
    }
  }

  if (jsonFlag && explicitFormat && explicitFormat !== "json") {
    return {
      exitCode: 1,
      stdout: "",
      stderr: `Error: Cannot combine --json with --format ${explicitFormat}.\n`,
    };
  }

  const format                 = explicitFormat ?? (jsonFlag ? "json" : "text");

  let validatedOut                    ;
  if (outputPath !== undefined) {
    const check = validateOutputPath(outputPath);
    if (!check.ok) {
      return {
        exitCode: 1,
        stdout: "",
        stderr: check.error,
      };
    }
    validatedOut = check.resolved;
  }

  try {
    const result = await scanWcagTargets({
      targets,
      mode,
      browser,
      level,
      viewports,
      maxFiles,
      includeSkills,
    });

    let formatted        ;
    if (format === "json") {
      formatted = JSON.stringify(result, null, 2) + "\n";
    } else if (format === "markdown") {
      formatted = formatWcagMarkdownReport(result);
    } else if (format === "sarif") {
      formatted = formatWcagSarifReport(result, getSkillVersion());
    } else {
      formatted = formatWcagTextReport(result);
    }

    let stdout = formatted;
    if (validatedOut !== undefined && outputPath !== undefined) {
      mkdirSync(path.dirname(validatedOut), { recursive: true });
      writeFileSync(validatedOut, formatted, "utf8");
      stdout = `Wrote ${format} report to ${outputPath}\n`;
    }

    const exitCode = failOnFindings && result.totalFindings > 0 ? 1 : 0;

    return {
      exitCode,
      stdout,
      stderr: "",
      data: {
        totalFindings: result.totalFindings,
        errorCount: result.errorCount,
        warningCount: result.warningCount,
        noteCount: result.noteCount,
        score: result.score,
        grade: result.grade,
        level: result.level,
        mode: result.mode,
        browserUsed: result.browserUsed,
      },
    };
  } catch (err         ) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      exitCode: 1,
      stdout: "",
      stderr: `Error: ${msg}\n`,
    };
  }
}

export function writeWcagScanCliResult(result                   )         {
  if (result.stdout) {
    process.stdout.write(result.stdout);
  }
  if (result.stderr) {
    process.stderr.write(result.stderr);
  }
  return result.exitCode;
}

const isExecutedAsMain = (() => {
  if (!process.argv[1]) {
    return false;
  }
  try {
    return realpathSync(process.argv[1]) === realpathSync(import.meta.filename);
  } catch {
    return path.resolve(process.argv[1]) === import.meta.filename;
  }
})();

if (isExecutedAsMain) {
  runWcagScanCli(process.argv.slice(2))
    .then((res) => {
      process.exitCode = writeWcagScanCliResult(res);
    })
    .catch((err         ) => {
      const msg = err instanceof Error ? err.message : String(err);
      process.stderr.write(`Error: ${msg}\n`);
      process.exitCode = 1;
    });
}
