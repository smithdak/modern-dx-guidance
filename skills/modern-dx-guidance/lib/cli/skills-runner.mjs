import { spawnSync } from "node:child_process";

                                                                 

                                      
                          
                     
                   
                   
                   
                
                   
               
 

                                     
                   
                  
                 
 

function commandExists(cmd        )          {
  const probe = spawnSync(cmd, ["--version"], {
    stdio: "ignore",
    shell: process.platform === "win32",
  });
  return probe.status === 0;
}

export function detectRunner()                                            {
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

export function buildSkillsCliArgs(options                     )           {
  const subcommand =
    options.action === "uninstall"
      ? "remove"
      : options.action === "update"
        ? "update"
        : "add";

  const args           = ["skills", subcommand];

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

export function runViaSkillsCli(options                     )                     {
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
