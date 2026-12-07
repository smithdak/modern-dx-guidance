export interface GlobalOptions {
  help: boolean;
  version: boolean;
  skillVersion?: string;
  telemetry?: boolean;
  rest: string[];
}

export class CliArgumentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CliArgumentError";
  }
}

export function extractGlobalOptions(argv: readonly string[]): GlobalOptions {
  let help = false;
  let version = false;
  let skillVersion: string | undefined;
  let telemetry: boolean | undefined;
  const rest: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? "";

    if (arg === "--") {
      rest.push(...argv.slice(i + 1));
      break;
    }

    if (arg === "-h" || arg === "--help") {
      help = true;
      continue;
    }

    if (arg === "-v" || arg === "--version") {
      version = true;
      continue;
    }

    if (arg === "--skill-version") {
      const next = argv[i + 1];
      if (next === undefined || next === "--" || next.startsWith("-")) {
        throw new CliArgumentError("Missing value for --skill-version.");
      }
      skillVersion = next;
      i += 1;
      continue;
    }

    if (arg.startsWith("--skill-version=")) {
      const val = arg.slice("--skill-version=".length);
      if (val.trim().length === 0) {
        throw new CliArgumentError("Missing value for --skill-version.");
      }
      skillVersion = val;
      continue;
    }

    if (arg.startsWith("--telemetry=")) {
      const raw = arg.slice("--telemetry=".length).trim().toLowerCase();
      if (raw === "true") {
        telemetry = true;
      } else if (raw === "false") {
        telemetry = false;
      } else {
        throw new CliArgumentError(
          `Invalid value "${arg.slice("--telemetry=".length)}" for --telemetry. Expected "true" or "false".`,
        );
      }
      continue;
    }

    if (arg === "--telemetry") {
      const next = argv[i + 1];
      if (next === undefined || next === "--") {
        throw new CliArgumentError('Missing value for --telemetry. Expected "true" or "false".');
      }
      const raw = next.trim().toLowerCase();
      if (raw === "true") {
        telemetry = true;
      } else if (raw === "false") {
        telemetry = false;
      } else {
        throw new CliArgumentError(
          `Invalid value "${next}" for --telemetry. Expected "true" or "false".`,
        );
      }
      i += 1;
      continue;
    }

    rest.push(arg);
  }

  return {
    help,
    version,
    skillVersion,
    telemetry,
    rest,
  };
}

export function splitCommaTokens(values: readonly string[]): string[] {
  const out: string[] = [];
  for (const val of values) {
    for (const part of val.split(",")) {
      const trimmed = part.trim();
      if (trimmed.length > 0) {
        out.push(trimmed);
      }
    }
  }
  return out;
}

export function stripOuterQuotes(token: string): string {
  let current = token.trim();
  // Strip accidental escaped quotes like \"foo\"
  current = current.replace(/^\\["']/, "").replace(/\\["']$/, "");
  // Strip matching or trailing outer quotes
  current = current.replace(/^["']+/, "").replace(/["']+$/, "");
  return current.trim();
}
