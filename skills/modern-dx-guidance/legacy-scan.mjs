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
import { GUIDES } from "./lib/rag/guides.mjs";
import {
  formatMarkdownReport,
  formatSarifReport,
} from "./lib/legacy-scan/reporters.mjs";
                                            
import {
  getKnownScanGuideIds,
  scanTargets,
                        
} from "./lib/legacy-scan/scanner.mjs";

                                                                      

const VALID_FORMATS = new Set        (["text", "json", "markdown", "sarif"]);
const VALID_SUITES = new Set        ([
  "all",
  "security",
  "siteimprove",
  "dxp-martech",
]);

                                          
                           
 

                                      
                   
                 
                 
          
                          
                            
                                                      
    
 

function formatTextReport(result                  )         {
  const lines           = [];
  const label =
    result.suiteFilter === "security"
      ? "Snyk-style Security scan"
      : result.suiteFilter === "siteimprove"
        ? "Site Quality & Technical SEO scan"
        : "Legacy scan";
  lines.push(
    `${label} complete: ${result.totalFindings} finding(s) across ${result.scannedFileCount} scanned file(s) (${result.eligibleFileCount} eligible).`,
  );
  if (result.note) {
    lines.push(`Note: ${result.note}`);
  }
  for (const group of result.guides) {
    lines.push("");
    lines.push(
      `Guide: ${group.guideId} (${group.count} finding${group.count === 1 ? "" : "s"}) — run: npx -y modern-dx-guidance@latest retrieve "${group.guideId}"`,
    );
    for (const f of group.findings) {
      const sevLabel = f.severity ? ` (${f.severity})` : "";
      const secMeta = [
        f.cwe ? `[${f.cwe}]` : "",
        f.owasp ? `[OWASP ${f.owasp}]` : "",
      ]
        .filter(Boolean)
        .join(" ");
      const secSuffix = secMeta ? ` ${secMeta}` : "";
      lines.push(`  - ${f.file}:${f.line} [${f.ruleId}]${sevLabel}${secSuffix} ${f.message}`);
      if (f.snippet) {
        lines.push(`    snippet: ${f.snippet}`);
      }
      lines.push(`    keepWhen: ${f.keepWhen}`);
      lines.push(`    dropWhen: ${f.dropWhen}`);
    }
  }
  return lines.join("\n") + "\n";
}

function isKnownGuideId(guideId        )          {
  if (GUIDES.length > 0 && GUIDES.some((g) => g.id === guideId)) {
    return true;
  }
  return getKnownScanGuideIds().has(guideId);
}

function validateOutputPath(rawPath        )                                                                {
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

function parseSuiteValue(
  raw        ,
)                                                                            {
  const normalized = raw.trim().toLowerCase();
  const mapped = normalized === "site-quality" ? "siteimprove" : normalized;
  if (!VALID_SUITES.has(mapped)) {
    return {
      ok: false,
      error: `Error: Invalid suite "${raw}". Valid suites: all, security, site-quality, siteimprove, dxp-martech.\n`,
    };
  }
  return {
    ok: true,
    suite: mapped === "all" ? undefined : (mapped             ),
  };
}

export async function runLegacyScanCli(
  args          ,
  options                          ,
)                               {
  let jsonFlag = false;
  let explicitFormat                              ;
  let outputPath                    ;
  let failOnFindings = false;
  let guideFilter                    ;
  let suiteFilter                        = options?.defaultSuite;
  let maxFiles = 0;
  let includeSkills = false;
  const targets           = [];

  const isSecuritySubcommand = options?.defaultSuite === "security";
  const commandName = isSecuritySubcommand ? "security-scan" : "legacy-scan";
  const defaultSuiteLabel = options?.defaultSuite ?? "all";

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--help" || arg === "-h") {
      return {
        exitCode: 0,
        stdout:
          `Usage: modern-dx-guidance ${commandName} [paths...] [options]\n\n` +
          (isSecuritySubcommand
            ? `Snyk-style SAST, Secrets, Config & Dependency/Supply-Chain Security Audit (16 rules) covering XSS, eval, command/SQL/NoSQL injection, path traversal, SSRF, prototype pollution, secrets, open redirects, SRI/CORS/CSP/cookies, package.json supply-chain, and DXP/Martech security risks.\n\n`
            : "") +
          `Options:\n` +
          `  --suite <name>       Rule suite: all | security | site-quality | siteimprove | dxp-martech (default: ${defaultSuiteLabel})\n` +
          `  --category <name>    Alias for --suite\n` +
          `  --format <fmt>       Output format: text | json | markdown | sarif (default: text)\n` +
          `  --json               Alias for --format json\n` +
          `  --output <path>      Write formatted report to file instead of stdout\n` +
          `  --fail-on-findings   Exit with code 1 when one or more findings are detected\n` +
          `  --guide <id>         Filter findings to a single guide ID\n` +
          `  --max-files <n>      Maximum files to scan (0 = unlimited)\n` +
          `  --include-skills     Include guides/, skills/, skills-src/, tests/ when scanning this repo\n` +
          `  -h, --help           Show help\n`,
        stderr: "",
      };
    } else if (arg === "--json") {
      jsonFlag = true;
    } else if (arg === "--fail-on-findings") {
      failOnFindings = true;
    } else if (arg === "--suite" || arg === "--category") {
      const val = args[++i];
      if (!val || val.startsWith("-")) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: `Error: ${arg} requires a value. Valid suites: all, security, site-quality, siteimprove, dxp-martech.\n`,
        };
      }
      const parsedSuite = parseSuiteValue(val);
      if (!parsedSuite.ok) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: parsedSuite.error,
        };
      }
      suiteFilter = parsedSuite.suite;
    } else if (arg.startsWith("--suite=") || arg.startsWith("--category=")) {
      const val = arg.slice(arg.indexOf("=") + 1);
      const parsedSuite = parseSuiteValue(val);
      if (!parsedSuite.ok) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: parsedSuite.error,
        };
      }
      suiteFilter = parsedSuite.suite;
    } else if (arg === "--format") {
      const val = args[++i];
      if (!val || val.startsWith("-")) {
        return {
          exitCode: 1,
          stdout: "",
          stderr:
            "Error: --format requires a value. Valid formats: text, json, markdown, sarif.\n",
        };
      }
      const normalized = val.trim().toLowerCase();
      if (!VALID_FORMATS.has(normalized)) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: `Error: Invalid format "${val}". Valid formats: text, json, markdown, sarif.\n`,
        };
      }
      explicitFormat = normalized                    ;
    } else if (arg.startsWith("--format=")) {
      const val = arg.slice("--format=".length);
      const normalized = val.trim().toLowerCase();
      if (!VALID_FORMATS.has(normalized)) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: `Error: Invalid format "${val}". Valid formats: text, json, markdown, sarif.\n`,
        };
      }
      explicitFormat = normalized                    ;
    } else if (arg === "--output") {
      const val = args[++i];
      if (!val || val.startsWith("-")) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: "Error: --output requires a file path.\n",
        };
      }
      outputPath = val;
    } else if (arg.startsWith("--output=")) {
      const val = arg.slice("--output=".length);
      if (!val.trim()) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: "Error: --output requires a file path.\n",
        };
      }
      outputPath = val;
    } else if (arg === "--include-skills") {
      includeSkills = true;
    } else if (arg === "--guide") {
      const val = args[++i];
      if (!val || val.startsWith("-")) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: "Error: --guide requires a guide ID value.\n",
        };
      }
      if (!isKnownGuideId(val)) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: `Error: Unknown guide ID "${val}".\n`,
        };
      }
      guideFilter = val;
    } else if (arg.startsWith("--guide=")) {
      const val = arg.slice("--guide=".length);
      if (!val || !isKnownGuideId(val)) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: `Error: Unknown guide ID "${val}".\n`,
        };
      }
      guideFilter = val;
    } else if (arg === "--max-files") {
      const raw = args[++i];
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
    } else if (arg.startsWith("--max-files=")) {
      const raw = arg.slice("--max-files=".length);
      const parsed = Number(raw);
      if (raw.trim() === "" || !Number.isInteger(parsed) || parsed < 0) {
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

  const format                   = explicitFormat ?? (jsonFlag ? "json" : "text");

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
    const result = scanTargets({
      targets,
      guideFilter,
      suiteFilter,
      maxFiles,
      includeSkills,
    });

    let formatted        ;
    if (format === "json") {
      formatted = JSON.stringify(result, null, 2) + "\n";
    } else if (format === "markdown") {
      formatted = formatMarkdownReport(result);
    } else if (format === "sarif") {
      formatted = formatSarifReport(result, getSkillVersion());
    } else {
      formatted = formatTextReport(result);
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
        ...(suiteFilter ? { suiteFilter } : {}),
        guides: result.guides.map((g) => ({
          guideId: g.guideId,
          count: g.count,
        })),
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

export function writeLegacyScanCliResult(result                     )         {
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
  runLegacyScanCli(process.argv.slice(2))
    .then((res) => {
      process.exitCode = writeLegacyScanCliResult(res);
    })
    .catch((err         ) => {
      const msg = err instanceof Error ? err.message : String(err);
      process.stderr.write(`Error: ${msg}\n`);
      process.exitCode = 1;
    });
}
