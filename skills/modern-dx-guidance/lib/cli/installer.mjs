import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { splitCommaTokens } from "./args.mjs";
import { runViaSkillsCli,                      } from "./skills-runner.mjs";
import { resolveRuntimeBaseDir } from "./version.mjs";

                            
            
                 
            
            
           
             
            
          

export const AGENT_SKILLS_DIRS                                                 = {
  agents: ".agents/skills",
  antigravity: ".agents/skills",
  claude: ".claude/skills",
  cursor: ".cursor/skills",
  codex: ".codex/skills",
  copilot: ".github/skills",
  gemini: ".gemini/skills",
};

export const ALL_AGENT_SKILLS_DIRS                    = [
  ".agents/skills",
  ".claude/skills",
  ".cursor/skills",
  ".codex/skills",
  ".github/skills",
  ".gemini/skills",
];

export const KNOWN_PACKAGE_SKILLS                    = [
  "modern-dx-guidance",
  "modern-web-guidance",
  "dxp-platform-architecture",
  "composable-commerce-checkout",
  "martech-privacy-telemetry",
  "agency-consulting-operations",
];

export const DEFAULT_UNIFIED_SKILLS = [
  "modern-dx-guidance",
  "modern-web-guidance",
]         ;

export const DX_ONLY_SKILLS = [
  "modern-dx-guidance",
  "dxp-platform-architecture",
  "composable-commerce-checkout",
  "martech-privacy-telemetry",
  "agency-consulting-operations",
]         ;

                                           
                
                   
                      
                  
 

                                  
                   
                          
                     
                   
                   
                  
                  
                        
                                        
                                      
                                      
                                      
                 
                 
 

                               
                   
                     
                  
                  
                   
                         
                     
                  
               
                  
                
                        
 

export function resolveHomeDir()         {
  const envHome = process.env.HOME?.trim() || process.env.USERPROFILE?.trim();
  if (envHome && envHome.length > 0) {
    return envHome;
  }
  return os.homedir();
}

export function resolveSourceSkillsDir(fromDir         = import.meta.dirname)                {
  const candidates = [
    path.resolve(fromDir, "../../skills"),
    path.resolve(fromDir, "../../.."),
    path.join(resolveRuntimeBaseDir(fromDir), "skills"),
    path.resolve(resolveRuntimeBaseDir(fromDir), ".."),
  ];

  for (const candidate of candidates) {
    if (!existsSync(candidate)) {
      continue;
    }
    if (existsSync(path.join(candidate, "modern-dx-guidance", "SKILL.md"))) {
      return candidate;
    }
    try {
      const entries = readdirSync(candidate, { withFileTypes: true });
      if (entries.some((e) => e.isDirectory() && existsSync(path.join(candidate, e.name, "SKILL.md")))) {
        return candidate;
      }
    } catch {
      // Ignore unreadable candidate
    }
  }

  return null;
}

export function discoverAvailableSkills(fromDir         = import.meta.dirname)           {
  const skillsDir = resolveSourceSkillsDir(fromDir);
  if (!skillsDir) {
    return [];
  }

  const found           = [];
  for (const entry of readdirSync(skillsDir, { withFileTypes: true })) {
    if (entry.isDirectory() && existsSync(path.join(skillsDir, entry.name, "SKILL.md"))) {
      found.push(entry.name);
    }
  }

  found.sort((a, b) => {
    if (a === "modern-dx-guidance") return -1;
    if (b === "modern-dx-guidance") return 1;
    if (a === "modern-web-guidance") return -1;
    if (b === "modern-web-guidance") return 1;
    return a.localeCompare(b);
  });

  return found;
}

function parseInstallerArgs(args                   )                      {
  const rawSkills           = [];
  const rawAgents           = [];
  let allSkills = false;
  let dxOnly = false;
  let choose = false;
  let agentExplicit = false;
  let targetDir                    ;
  let global = false;
  let yes = false;
  let dryRun = false;
  let json = false;
  let viaSkillsCli = false;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? "";

    if (arg === "--skill") {
      const next = args[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("Missing value for --skill.");
      }
      rawSkills.push(next);
      i += 1;
      continue;
    }
    if (arg.startsWith("--skill=")) {
      const val = arg.slice("--skill=".length);
      if (val.trim().length === 0) {
        throw new Error("Missing value for --skill.");
      }
      rawSkills.push(val);
      continue;
    }

    if (arg === "--all") {
      allSkills = true;
      continue;
    }
    if (arg === "--dx-only") {
      dxOnly = true;
      continue;
    }
    if (arg === "--choose") {
      choose = true;
      continue;
    }

    if (arg === "--agent") {
      const next = args[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("Missing value for --agent.");
      }
      rawAgents.push(next);
      agentExplicit = true;
      i += 1;
      continue;
    }
    if (arg.startsWith("--agent=")) {
      const val = arg.slice("--agent=".length);
      if (val.trim().length === 0) {
        throw new Error("Missing value for --agent.");
      }
      rawAgents.push(val);
      agentExplicit = true;
      continue;
    }

    if (arg === "--target") {
      const next = args[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("Missing value for --target.");
      }
      targetDir = next;
      i += 1;
      continue;
    }
    if (arg.startsWith("--target=")) {
      const val = arg.slice("--target=".length);
      if (val.trim().length === 0) {
        throw new Error("Missing value for --target.");
      }
      targetDir = val;
      continue;
    }

    if (arg === "-g" || arg === "--global") {
      global = true;
      continue;
    }
    if (arg === "-y" || arg === "--yes") {
      yes = true;
      continue;
    }
    if (arg === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (arg === "--json") {
      json = true;
      continue;
    }
    if (arg === "--via-skills-cli") {
      viaSkillsCli = true;
      continue;
    }

    if (arg.startsWith("-")) {
      throw new Error(`Unknown flag "${arg}".`);
    }
    throw new Error(`Unexpected positional argument "${arg}".`);
  }

  if (global && targetDir !== undefined) {
    throw new Error("Cannot combine --global (-g) with --target.");
  }

  const skills = Array.from(new Set(splitCommaTokens(rawSkills)));
  const agents = Array.from(new Set(splitCommaTokens(rawAgents).map((a) => a.toLowerCase())));

  if (dxOnly && skills.length > 0) {
    throw new Error("Cannot combine --dx-only with --skill.");
  }

  return {
    skills,
    allSkills,
    dxOnly,
    choose,
    agents,
    agentExplicit,
    targetDir,
    global,
    yes,
    dryRun,
    json,
    viaSkillsCli,
  };
}

function resolveAgentDirectories(
  requestedAgents                   ,
  action                 ,
  agentExplicit         ,
)                                                   {
  if (!agentExplicit) {
    if (action === "install") {
      return {
        agentNames: ["agents"],
        relativeDirs: [AGENT_SKILLS_DIRS.agents],
      };
    }
    // For update/uninstall without explicit --agent, inspect all standard agent skill dirs
    return {
      agentNames: ["agents", "claude", "cursor", "codex", "copilot", "gemini"],
      relativeDirs: [...ALL_AGENT_SKILLS_DIRS],
    };
  }

  const validAgents = [...Object.keys(AGENT_SKILLS_DIRS), "all"];
  const dirs           = [];
  const names           = [];

  for (const agent of requestedAgents) {
    if (!validAgents.includes(agent)) {
      throw new Error(
        `Unknown agent "${agent}". Valid agents: ${validAgents.join(", ")}.`,
      );
    }
    if (agent === "all") {
      for (const d of ALL_AGENT_SKILLS_DIRS) {
        if (!dirs.includes(d)) dirs.push(d);
      }
      for (const n of ["agents", "claude", "cursor", "codex", "copilot", "gemini"]) {
        if (!names.includes(n)) names.push(n);
      }
    } else {
      const mapped = AGENT_SKILLS_DIRS[agent                                  ];
      if (!dirs.includes(mapped)) dirs.push(mapped);
      if (!names.includes(agent)) names.push(agent);
    }
  }

  return { agentNames: names, relativeDirs: dirs };
}

async function promptSkillSelection(
  availableSkills                   ,
  defaultSkills                   ,
)                    {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    process.stdout.write("Available Modern DX Guidance skills:\n");
    availableSkills.forEach((skill, index) => {
      process.stdout.write(`  ${index + 1}. ${skill}\n`);
    });
    const answer = await rl.question(
      `Enter comma-separated numbers or names (press Enter for "${defaultSkills.join(", ")}"): `,
    );
    const trimmed = answer.trim();
    if (!trimmed) {
      return [...defaultSkills];
    }
    const chosen           = [];
    for (const token of trimmed.split(",")) {
      const part = token.trim();
      if (!part) continue;
      const numeric = Number.parseInt(part, 10);
      if (String(numeric) === part && numeric >= 1 && numeric <= availableSkills.length) {
        const skill = availableSkills[numeric - 1];
        if (skill && !chosen.includes(skill)) chosen.push(skill);
      } else if (availableSkills.includes(part) && !chosen.includes(part)) {
        chosen.push(part);
      }
    }
    return chosen.length > 0 ? chosen : [...defaultSkills];
  } finally {
    rl.close();
  }
}

export async function runInstallerCommand(
  action                 ,
  args                   ,
)                           {
  let parsed                     ;
  try {
    parsed = parseInstallerArgs(args);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      exitCode: 1,
      action,
      targetBase: process.cwd(),
      agents: [],
      skills: [],
      dxOnly: false,
      dryRun: false,
      viaSkillsCli: false,
      installed: [],
      updated: [],
      removed: [],
      skipped: [],
      stdout: "",
      stderr: `${message}\n`,
    };
  }

  const targetBase = parsed.global
    ? resolveHomeDir()
    : path.resolve(parsed.targetDir ?? process.cwd());

  let resolvedAgents                                                  ;
  try {
    resolvedAgents = resolveAgentDirectories(parsed.agents, action, parsed.agentExplicit);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      exitCode: 1,
      action,
      targetBase,
      agents: [],
      skills: [],
      dxOnly: parsed.dxOnly,
      dryRun: parsed.dryRun,
      viaSkillsCli: parsed.viaSkillsCli,
      installed: [],
      updated: [],
      removed: [],
      skipped: [],
      stdout: "",
      stderr: `${message}\n`,
    };
  }

  const availableSkills = discoverAvailableSkills();
  const knownSkills = Array.from(new Set([...KNOWN_PACKAGE_SKILLS, ...availableSkills]));

  let selectedSkills           = [];
  if (parsed.allSkills) {
    if (parsed.dxOnly) {
      selectedSkills =
        action === "uninstall"
          ? [...DX_ONLY_SKILLS]
          : DX_ONLY_SKILLS.filter((s) => availableSkills.includes(s));
    } else {
      selectedSkills = action === "uninstall" ? [...knownSkills] : [...availableSkills];
    }
  } else if (parsed.skills.length > 0) {
    for (const s of parsed.skills) {
      if (!knownSkills.includes(s)) {
        return {
          exitCode: 1,
          action,
          targetBase,
          agents: resolvedAgents.agentNames,
          skills: [],
          dxOnly: parsed.dxOnly,
          dryRun: parsed.dryRun,
          viaSkillsCli: parsed.viaSkillsCli,
          installed: [],
          updated: [],
          removed: [],
          skipped: [],
          stdout: "",
          stderr: `Unknown skill "${s}". Available skills: ${knownSkills.join(", ")}.\n`,
        };
      }
    }
    selectedSkills = [...parsed.skills];
  } else if (action === "install" && parsed.choose && process.stdin.isTTY && process.stdout.isTTY && !parsed.yes) {
    const selectable = parsed.dxOnly
      ? DX_ONLY_SKILLS.filter((s) => availableSkills.length === 0 || availableSkills.includes(s))
      : availableSkills.length > 0
        ? availableSkills
        : [...KNOWN_PACKAGE_SKILLS];
    const defaults = parsed.dxOnly
      ? ["modern-dx-guidance"]
      : DEFAULT_UNIFIED_SKILLS.filter((s) => selectable.includes(s));
    selectedSkills = await promptSkillSelection(
      selectable,
      defaults.length > 0 ? defaults : ["modern-dx-guidance"],
    );
  } else if (action === "install") {
    if (parsed.dxOnly) {
      selectedSkills = ["modern-dx-guidance"];
    } else {
      const unified = DEFAULT_UNIFIED_SKILLS.filter((s) => availableSkills.includes(s));
      selectedSkills = unified.length > 0 ? [...unified] : ["modern-dx-guidance"];
    }
  } else {
    // update or uninstall without --skill / --all targets package skills (or DX-only skills when --dx-only)
    selectedSkills = parsed.dxOnly ? [...DX_ONLY_SKILLS] : [...knownSkills];
  }

  if (parsed.viaSkillsCli) {
    const packageRef =
      resolveSourceSkillsDir() !== null
        ? path.resolve(resolveSourceSkillsDir() , "..")
        : "modern-dx-guidance";
    const cliAgents = parsed.agentExplicit ? parsed.agents : ["agents"];
    const cliRes = runViaSkillsCli({
      action,
      packageRef,
      skills: selectedSkills,
      agents: cliAgents,
      global: parsed.global,
      yes: parsed.yes,
      dryRun: parsed.dryRun,
      cwd: targetBase,
    });
    const summaryObj = {
      action,
      targetBase,
      agents: cliAgents,
      skills: selectedSkills,
      dxOnly: parsed.dxOnly,
      dryRun: parsed.dryRun,
      viaSkillsCli: true,
      command: [cliRes.command, ...cliRes.args].join(" "),
      exitCode: cliRes.exitCode,
    };
    return {
      exitCode: cliRes.exitCode,
      action,
      targetBase,
      agents: cliAgents,
      skills: selectedSkills,
      dxOnly: parsed.dxOnly,
      dryRun: parsed.dryRun,
      viaSkillsCli: true,
      installed: [],
      updated: [],
      removed: [],
      skipped: [],
      stdout: parsed.json
        ? `${JSON.stringify(summaryObj, null, 2)}\n`
        : parsed.dryRun
          ? `[dry-run] Would run: ${summaryObj.command}\n`
          : "",
      stderr: "",
    };
  }

  const sourceSkillsDir = resolveSourceSkillsDir();
  if ((action === "install" || action === "update") && !sourceSkillsDir) {
    return {
      exitCode: 1,
      action,
      targetBase,
      agents: resolvedAgents.agentNames,
      skills: selectedSkills,
      dxOnly: parsed.dxOnly,
      dryRun: parsed.dryRun,
      viaSkillsCli: false,
      installed: [],
      updated: [],
      removed: [],
      skipped: [],
      stdout: "",
      stderr:
        'Could not locate built skills/ directory. Run "npm run build" in the package repository first.\n',
    };
  }

  const installed                             = [];
  const updated                             = [];
  const removed                             = [];
  const skipped                             = [];

  if (action === "install") {
    for (const skill of selectedSkills) {
      const srcDir = path.join(sourceSkillsDir , skill);
      if (!existsSync(path.join(srcDir, "SKILL.md"))) {
        return {
          exitCode: 1,
          action,
          targetBase,
          agents: resolvedAgents.agentNames,
          skills: selectedSkills,
          dxOnly: parsed.dxOnly,
          dryRun: parsed.dryRun,
          viaSkillsCli: false,
          installed,
          updated,
          removed,
          skipped,
          stdout: "",
          stderr: `Skill "${skill}" has not been built at ${srcDir}. Run "npm run build" first.\n`,
        };
      }

      for (const relDir of resolvedAgents.relativeDirs) {
        const destDir = path.join(targetBase, relDir, skill);
        if (path.resolve(srcDir) === path.resolve(destDir)) {
          skipped.push({ skill, agentDir: relDir, destination: destDir, source: srcDir });
          continue;
        }
        if (!parsed.dryRun) {
          mkdirSync(path.dirname(destDir), { recursive: true });
          rmSync(destDir, { recursive: true, force: true });
          cpSync(srcDir, destDir, { recursive: true, force: true });
        }
        installed.push({ skill, agentDir: relDir, destination: destDir, source: srcDir });
      }
    }
  } else if (action === "update") {
    for (const relDir of resolvedAgents.relativeDirs) {
      for (const skill of selectedSkills) {
        const destDir = path.join(targetBase, relDir, skill);
        const srcDir = path.join(sourceSkillsDir , skill);
        if (!existsSync(destDir)) {
          continue;
        }
        if (!existsSync(path.join(srcDir, "SKILL.md"))) {
          skipped.push({ skill, agentDir: relDir, destination: destDir, source: srcDir });
          continue;
        }
        if (path.resolve(srcDir) === path.resolve(destDir)) {
          skipped.push({ skill, agentDir: relDir, destination: destDir, source: srcDir });
          continue;
        }
        if (!parsed.dryRun) {
          mkdirSync(path.dirname(destDir), { recursive: true });
          rmSync(destDir, { recursive: true, force: true });
          cpSync(srcDir, destDir, { recursive: true, force: true });
        }
        updated.push({ skill, agentDir: relDir, destination: destDir, source: srcDir });
      }
    }
  } else if (action === "uninstall") {
    for (const relDir of resolvedAgents.relativeDirs) {
      for (const skill of selectedSkills) {
        const destDir = path.join(targetBase, relDir, skill);
        if (!existsSync(destDir)) {
          continue;
        }
        if (!parsed.dryRun) {
          rmSync(destDir, { recursive: true, force: true });
        }
        removed.push({ skill, agentDir: relDir, destination: destDir });
      }
    }
  }

  let stdout = "";
  if (parsed.json) {
    stdout =
      JSON.stringify(
        {
          action,
          targetBase,
          agents: resolvedAgents.agentNames,
          skills: selectedSkills,
          dxOnly: parsed.dxOnly,
          dryRun: parsed.dryRun,
          viaSkillsCli: false,
          installed,
          updated,
          removed,
          skipped,
        },
        null,
        2,
      ) + "\n";
  } else {
    const prefix = parsed.dryRun ? "[dry-run] " : "";
    const lines           = [];
    for (const rec of installed) {
      lines.push(`${prefix}Installed ${rec.skill} -> ${rec.destination}`);
    }
    for (const rec of updated) {
      lines.push(`${prefix}Updated ${rec.skill} -> ${rec.destination}`);
    }
    for (const rec of removed) {
      lines.push(`${prefix}Removed ${rec.skill} from ${rec.destination}`);
    }
    if (lines.length === 0) {
      if (action === "update") {
        lines.push(`${prefix}No installed Modern DX Guidance skills found under ${targetBase}.`);
      } else if (action === "uninstall") {
        lines.push(`${prefix}No Modern DX Guidance skills found to remove under ${targetBase}.`);
      } else {
        lines.push(`${prefix}No skills processed.`);
      }
    }
    stdout = lines.join("\n") + "\n";
  }

  return {
    exitCode: 0,
    action,
    targetBase,
    agents: resolvedAgents.agentNames,
    skills: selectedSkills,
    dxOnly: parsed.dxOnly,
    dryRun: parsed.dryRun,
    viaSkillsCli: false,
    installed,
    updated,
    removed,
    skipped,
    stdout,
    stderr: "",
  };
}
