import { spawnSync } from "node:child_process";

export type SkillsCliAction = "install" | "update" | "uninstall";

export interface SkillsRunnerOptions {
  action: SkillsCliAction;
  packageRef: string;
  skills: string[];
  agents: string[];
  global?: boolean;
  yes?: boolean;
  dryRun?: boolean;
  cwd?: string;
}

export interface SkillsRunnerResult {
  exitCode: number;
  command: string;
  args: string[];
}

function commandExists(cmd: string): boolean {
  const probe = spawnSync(cmd, ["--version"], {
    stdio: "ignore",
    shell: process.platform === "win32",
  });
  return probe.status === 0;
}

export function detectRunner(): { command: string; prefixArgs: string[] } {
  const userAgent = process.env.npm_config_user_agent ?? "";
  if (userAgent.includes("pnpm") && commandExists("pnpx")) {
    return { command: "pnpx", prefixArgs: [] };
  }
  if (userAgent.includes("yarn") && commandExists("yarn")) {
    return { command: "yarn", prefixArgs: ["dlx"] };
  }
  if (commandExists("pnpx")) {
    return { command: "pnpx", prefixArgs: [] };
  }
  return { command: "npx", prefixArgs: ["-y"] };
}

export function buildSkillsCliArgs(options: SkillsRunnerOptions): string[] {
  const subcommand =
    options.action === "uninstall"
      ? "remove"
      : options.action === "update"
        ? "update"
        : "add";

  const args: string[] = ["skills", subcommand];

  if (options.action === "install") {
    args.push(options.packageRef);
  }

  for (const skill of options.skills) {
    args.push("--skill", skill);
  }

  for (const agent of options.agents) {
    args.push("--agent", agent);
  }

  if (options.global) {
    args.push("-g");
  }

  if (options.yes) {
    args.push("-y");
  }

  return args;
}

export function runViaSkillsCli(options: SkillsRunnerOptions): SkillsRunnerResult {
  const runner = detectRunner();
  const fullArgs = [...runner.prefixArgs, ...buildSkillsCliArgs(options)];

  if (options.dryRun) {
    return {
      exitCode: 0,
      command: runner.command,
      args: fullArgs,
    };
  }

  const result = spawnSync(runner.command, fullArgs, {
    cwd: options.cwd ?? process.cwd(),
    stdio: "inherit",
    shell: process.platform === "win32",
  });

  return {
    exitCode: result.status ?? 1,
    command: runner.command,
    args: fullArgs,
  };
}
