#!/usr/bin/env node
import { fstatSync, realpathSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { isValidCategory, VALID_CATEGORIES } from "./lib/core/categories.mjs";
import {
  isTelemetryDisabledByMdgrc,
  normalizeDeliveryProfile,
  writeMdgrc,
} from "./lib/core/mdgrc.mjs";
import { runLegacyScanCli, writeLegacyScanCliResult } from "./legacy-scan.mjs";
import { runWcagScanCli, writeWcagScanCliResult } from "./wcag-scan.mjs";
import { tokenize } from "./lib/rag/bm25.mjs";
import { GUIDES } from "./lib/rag/guides.mjs";
import { FeatureGateError, retrieveUseCase } from "./lib/rag/retrieve.mjs";
import { searchUseCases } from "./search.mjs";
import {
  CliArgumentError,
  extractGlobalOptions,
  splitCommaTokens,
  stripOuterQuotes,
} from "./lib/cli/args.mjs";
import { runDoctorCli } from "./lib/cli/doctor.mjs";
import { runInstallerCommand } from "./lib/cli/installer.mjs";
import { checkSkillVersion, getSkillVersion } from "./lib/cli/version.mjs";

const LARGE_OUTPUT_BYTE_LIMIT = 9500;

function ensureNode22()       {
  const major = Number.parseInt(process.versions.node.split(".")[0] ?? "0", 10);
  if (major < 22) {
    process.stderr.write(
      `modern-dx-guidance requires Node.js >= 22.0.0 (detected ${process.versions.node}).\n`,
    );
    process.exit(1);
  }
}

function formatJsonLinesArray(items                    )         {
  if (items.length === 0) {
    return "[]\n";
  }
  return `[\n${items.map((item) => JSON.stringify(item)).join(",\n")}\n]\n`;
}

function getHelpText()         {
  return [
    "Modern DX Guidance CLI",
    "",
    "Usage:",
    "  modern-dx-guidance <command> [options]",
    "",
    "Commands:",
    "  search <query>                        Search guidance modules (max 10 JSON items)",
    "  list [-c <slug>] [--categories]       List published guides or category counts",
    "  retrieve <ids>                        Retrieve one or more guides (comma/space separated)",
    "  legacy-scan [paths...] [options]      Scan codebase (--suite all|security|site-quality|siteimprove|dxp-martech, --format, --output, --fail-on-findings)",
    "  security-scan [paths...] [options]    Run Snyk-style Security scan (code SAST, secrets, config, cookies & package.json supply-chain; CWE/OWASP; 16 rules)",
    "  wcag-scan [paths-or-urls...] [opts]   Run Siteimprove-style Frontier WCAG 2.2 scanner (A/AA/AAA accessibility & digital quality, static + rendered + CDP; 22 rules)",
    "  analyze [paths...] [options]          Alias for legacy-scan",
    "  doctor [path] [--json]                Detect DX stack, .mdgrc, modernization score & recommended guides",
    "  install [options]                     Install modern-dx-guidance + modern-web-guidance locally",
    "  update [options]                      Update installed skills",
    "  uninstall [options]                   Remove installed skills",
    "  set-allow-preview-features [bool]     Configure allowPreviewFeatures in .mdgrc",
    "  set-delivery-profile <profile>        Set enterprise | composable | standard in .mdgrc",
    "",
    "Installer Options:",
    "  --skill <names>                       Comma-separated or repeated skill names",
    "  --all                                 Select all packaged skills",
    "  --dx-only                            Exclude vendored modern-web-guidance (DX skills only)",
    "  --choose                              Interactively select skills when in TTY",
    "  --agent <agents>                      agents | antigravity | claude | cursor | codex | copilot | gemini | all",
    "  --target <dir>                        Target workspace base directory (default: cwd)",
    "  -g, --global                          Install under user home directory",
    "  -y, --yes                             Skip interactive prompts",
    "  --dry-run                             Preview actions without modifying files",
    "  --json                                Output structured JSON summary",
    "  --via-skills-cli                      Delegate to Vercel skills CLI",
    "",
    "Global Options:",
    "  --skill-version <version>             Check caller SKILL.md version against CLI version",
    "  --telemetry=true|false                Enable or disable telemetry flag (sets DISABLE_TELEMETRY=1 when false)",
    "  -v, --version                         Print CLI version",
    "  -h, --help                            Show this help message",
    "",
  ].join("\n");
}

function handleSearch(args                   )                  {
  return (async () => {
    const queryParts           = [];
    for (const arg of args) {
      if (arg.startsWith("-")) {
        process.stderr.write(`Unknown flag for search: ${arg}\n`);
        return 1;
      }
      queryParts.push(arg);
    }

    const query = queryParts.join(" ").trim();
    if (!query) {
      process.stderr.write("Usage: modern-dx-guidance search <query>\n");
      return 1;
    }

    const results = await searchUseCases(query, 10);
    const hasNonAsciiLetter = /\p{L}/u.test(query) && /[^\x00-\x7F]/.test(query);
    if (hasNonAsciiLetter && (results.length === 0 || tokenize(query).length <= 1)) {
      process.stderr.write(
        'Note: Search queries must be in English (e.g., search "consent mode server tagging").\n',
      );
    }

    const formatted = results.slice(0, 10).map((item) => ({
      id: item.id,
      description: item.description,
    }));
    process.stdout.write(formatJsonLinesArray(formatted));
    return 0;
  })();
}

function handleList(args                   )         {
  const rawCategories           = [];
  let showCategories = false;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? "";

    if (arg === "--categories") {
      showCategories = true;
      continue;
    }

    if (arg === "-c" || arg === "--category") {
      const next = args[i + 1];
      if (next === undefined || next.startsWith("-")) {
        process.stderr.write(`Missing value for ${arg}.\n`);
        return 1;
      }
      if (next.trim().length === 0) {
        process.stderr.write(`Empty value for ${arg}.\n`);
        return 1;
      }
      rawCategories.push(next);
      i += 1;
      continue;
    }

    if (arg.startsWith("--category=")) {
      const val = arg.slice("--category=".length);
      if (val.trim().length === 0) {
        process.stderr.write("Empty value for --category.\n");
        return 1;
      }
      rawCategories.push(val);
      continue;
    }

    if (arg.startsWith("-c=")) {
      const val = arg.slice("-c=".length);
      if (val.trim().length === 0) {
        process.stderr.write("Empty value for -c.\n");
        return 1;
      }
      rawCategories.push(val);
      continue;
    }

    if (arg.startsWith("-")) {
      process.stderr.write(`Unknown flag for list: ${arg}\n`);
      return 1;
    }

    process.stderr.write(`Unexpected positional argument for list: ${arg}\n`);
    return 1;
  }

  if (showCategories && rawCategories.length > 0) {
    process.stderr.write("Cannot combine --categories with -c / --category.\n");
    return 1;
  }

  if (showCategories) {
    const counts = new Map                ();
    for (const cat of VALID_CATEGORIES) {
      counts.set(cat.slug, 0);
    }
    for (const guide of GUIDES) {
      counts.set(guide.category, (counts.get(guide.category) ?? 0) + 1);
    }
    const rows = Array.from(counts.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return a.category.localeCompare(b.category);
      });
    process.stdout.write(formatJsonLinesArray(rows));
    return 0;
  }

  if (rawCategories.length > 0) {
    const requested = Array.from(new Set(splitCommaTokens(rawCategories)));
    if (requested.length === 0) {
      process.stderr.write("Empty category filter.\n");
      return 1;
    }

    const validSorted = VALID_CATEGORIES.map((c) => c.slug).sort((a, b) => a.localeCompare(b));
    const unknown = requested.filter((slug) => !isValidCategory(slug));
    if (unknown.length > 0) {
      process.stderr.write(
        `Unknown category: ${unknown.join(", ")}. Valid categories: ${validSorted.join(", ")}.\n`,
      );
      return 1;
    }

    const allowedSet = new Set        (requested);
    const filtered = GUIDES.filter((g) => allowedSet.has(g.category)).map((g) => ({
      id: g.id,
      description: g.description,
    }));
    process.stdout.write(formatJsonLinesArray(filtered));
    return 0;
  }

  const allGuides = GUIDES.map((g) => ({
    id: g.id,
    description: g.description,
  }));
  process.stdout.write(formatJsonLinesArray(allGuides));
  return 0;
}

function isStdoutFile()          {
  try {
    return fstatSync(1).isFile();
  } catch {
    return false;
  }
}

async function handleRetrieve(args                   )                  {
  if (args.length === 0) {
    process.stderr.write("Usage: modern-dx-guidance retrieve <ids>\n");
    return 1;
  }

  const ids           = [];
  const seen = new Set        ();

  for (const rawArg of args) {
    if (rawArg.startsWith("-")) {
      process.stderr.write(`Invalid guide ID or unexpected flag "${rawArg}".\n`);
      return 1;
    }

    for (const part of rawArg.split(/[\s,;]+/)) {
      const cleaned = stripOuterQuotes(part);
      if (!cleaned) {
        continue;
      }
      if (cleaned.startsWith("-")) {
        process.stderr.write(`Invalid guide ID "${cleaned}".\n`);
        return 1;
      }
      if (!seen.has(cleaned)) {
        seen.add(cleaned);
        ids.push(cleaned);
      }
    }
  }

  if (ids.length === 0) {
    process.stderr.write("At least one guide ID is required.\n");
    return 1;
  }

  let output        ;
  try {
    output = await retrieveUseCase(ids.join(","), { cwd: process.cwd() });
  } catch (error) {
    if (error instanceof FeatureGateError) {
      process.stderr.write(`${error.message}\n`);
      return 1;
    }
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    return 1;
  }

  const byteLength = Buffer.byteLength(output, "utf8");
  if (byteLength > LARGE_OUTPUT_BYTE_LIMIT && !isStdoutFile()) {
    const filePath = path.join(os.tmpdir(), `mdg-guide-${process.pid}-${Date.now()}.md`);
    writeFileSync(filePath, output, "utf8");
    const sizeKb = (byteLength / 1024).toFixed(1);
    const lines = output.split("\n").length;
    process.stdout.write(
      `Output (${sizeKb} KB, ${lines} lines) saved to ${filePath} to prevent CLI stdout truncation.\n` +
        `Read ${filePath} in full using your file-reading tool (${lines} lines total)—do not use cat or head.\n`,
    );
    return 0;
  }

  process.stdout.write(output);
  return 0;
}

function handleSetAllowPreviewFeatures(args                   )         {
  if (args.length > 1) {
    process.stderr.write("Usage: modern-dx-guidance set-allow-preview-features [true|false]\n");
    return 1;
  }

  let allow = true;
  if (args.length === 1) {
    const raw = (args[0] ?? "").trim().toLowerCase();
    if (raw === "true") {
      allow = true;
    } else if (raw === "false") {
      allow = false;
    } else {
      process.stderr.write(
        `Invalid boolean value "${args[0]}". Expected "true" or "false".\n`,
      );
      return 1;
    }
  }

  const rcPath = writeMdgrc({ allowPreviewFeatures: allow }, process.cwd());
  process.stdout.write(`Updated allowPreviewFeatures=${String(allow)} in ${rcPath}\n`);
  return 0;
}

function handleSetDeliveryProfile(args                   )         {
  if (args.length !== 1) {
    process.stderr.write(
      "Usage: modern-dx-guidance set-delivery-profile <enterprise|composable|standard>\n",
    );
    return 1;
  }

  const normalized = normalizeDeliveryProfile(args[0] ?? "");
  if (!normalized) {
    process.stderr.write(
      `Invalid delivery profile "${args[0]}". Valid profiles: enterprise, composable, standard.\n`,
    );
    return 1;
  }

  const rcPath = writeMdgrc({ deliveryProfile: normalized }, process.cwd());
  process.stdout.write(`Updated deliveryProfile="${normalized}" in ${rcPath}\n`);
  return 0;
}

export async function main(argv                    = process.argv.slice(2))                  {
  ensureNode22();

  let globals;
  try {
    globals = extractGlobalOptions(argv);
  } catch (error) {
    const message = error instanceof CliArgumentError ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    return 1;
  }

  if (globals.telemetry === false || isTelemetryDisabledByMdgrc(process.cwd())) {
    process.env.DISABLE_TELEMETRY = "1";
  }

  if (globals.skillVersion !== undefined) {
    const check = checkSkillVersion(globals.skillVersion);
    if (!check.ok && check.warning) {
      process.stderr.write(`${check.warning}\n`);
    }
  }

  if (globals.version) {
    process.stdout.write(`${getSkillVersion()}\n`);
    return 0;
  }

  if (globals.help || globals.rest.length === 0) {
    process.stdout.write(getHelpText());
    return 0;
  }

  const [command, ...rest] = globals.rest;

  switch (command) {
    case "search":
      return await handleSearch(rest);

    case "list":
      return handleList(rest);

    case "retrieve":
      return await handleRetrieve(rest);

    case "legacy-scan":
    case "analyze": {
      const scanResult = await runLegacyScanCli([...rest]);
      return writeLegacyScanCliResult(scanResult);
    }

    case "security-scan": {
      const scanResult = await runLegacyScanCli([...rest], {
        defaultSuite: "security",
      });
      return writeLegacyScanCliResult(scanResult);
    }

    case "wcag-scan": {
      const wcagResult = await runWcagScanCli([...rest]);
      return writeWcagScanCliResult(wcagResult);
    }

    case "doctor": {
      const doctorResult = runDoctorCli(rest);
      if (doctorResult.stdout) {
        process.stdout.write(doctorResult.stdout);
      }
      if (doctorResult.stderr) {
        process.stderr.write(doctorResult.stderr);
      }
      return doctorResult.exitCode;
    }

    case "install":
    case "update":
    case "uninstall": {
      const result = await runInstallerCommand(command, rest);
      if (result.stdout) {
        process.stdout.write(result.stdout);
      }
      if (result.stderr) {
        process.stderr.write(result.stderr);
      }
      return result.exitCode;
    }

    case "set-allow-preview-features":
      return handleSetAllowPreviewFeatures(rest);

    case "set-delivery-profile":
      return handleSetDeliveryProfile(rest);

    default:
      process.stderr.write(`Unknown command "${command}". Run with --help for usage.\n`);
      return 1;
  }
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
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (err         ) => {
      const msg = err instanceof Error ? err.message : String(err);
      process.stderr.write(`${msg}\n`);
      process.exitCode = 1;
    },
  );
}
