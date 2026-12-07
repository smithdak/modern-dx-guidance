import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";
import { buildGuides } from "./build-guides.ts";

const RUNTIME_SOURCE_SUBDIRS = ["core", "rag", "legacy-scan", "wcag-scan", "cli"] as const;

const ENTRYPOINT_MAP = new Map<string, string>([
  ["cli/modern-dx.ts", "modern-dx.mjs"],
  ["rag/search.ts", "search.mjs"],
  ["legacy-scan/cli.ts", "legacy-scan.mjs"],
  ["wcag-scan/cli.ts", "wcag-scan.mjs"],
]);

const NODE_VERSION_GUARD = `const __mdxNodeMajor = Number(process.versions.node.split(".")[0]);
if (__mdxNodeMajor < 22) {
  process.stderr.write(\`modern-dx-guidance requires Node.js >=22.0.0 (detected \${process.versions.node}).\\n\`);
  process.exit(1);
}
`;

function toPosix(p: string): string {
  return p.replace(/\\/g, "/");
}

function mapSourceToDistPath(srcRelPosix: string): string {
  const mapped = ENTRYPOINT_MAP.get(srcRelPosix);
  if (mapped) {
    return mapped;
  }
  return `lib/${srcRelPosix.replace(/\.ts$/, ".mjs")}`;
}

function rewriteRelativeTsImports(jsCode: string, srcRelPosix: string): string {
  const fromDist = mapSourceToDistPath(srcRelPosix);
  const fromDistDir = path.posix.dirname(fromDist);
  const srcDir = path.posix.dirname(srcRelPosix);

  const rewriteSpecifier = (specifier: string): string => {
    if (!specifier.startsWith(".") || !specifier.endsWith(".ts")) {
      return specifier;
    }
    const targetSrcRel = path.posix.normalize(
      path.posix.join(srcDir, specifier),
    );
    const toDist = mapSourceToDistPath(targetSrcRel);
    let rel = path.posix.relative(fromDistDir, toDist);
    if (!rel.startsWith(".")) {
      rel = `./${rel}`;
    }
    return rel;
  };

  let updated = jsCode.replace(
    /(from\s+)(["'])(\.[^"']+\.ts)\2/g,
    (_full, prefix: string, quote: string, spec: string) =>
      `${prefix}${quote}${rewriteSpecifier(spec)}${quote}`,
  );

  updated = updated.replace(
    /(import\s*\(\s*)(["'])(\.[^"']+\.ts)\2(\s*\))/g,
    (_full, prefix: string, quote: string, spec: string, suffix: string) =>
      `${prefix}${quote}${rewriteSpecifier(spec)}${quote}${suffix}`,
  );

  updated = updated.replace(
    /(import\s+)(["'])(\.[^"']+\.ts)\2/g,
    (_full, prefix: string, quote: string, spec: string) =>
      `${prefix}${quote}${rewriteSpecifier(spec)}${quote}`,
  );

  return updated;
}

function collectRuntimeTsFiles(srcRoot: string): string[] {
  const files: string[] = [];

  for (const subdir of RUNTIME_SOURCE_SUBDIRS) {
    const absSubdir = path.join(srcRoot, subdir);
    if (!existsSync(absSubdir)) {
      continue;
    }
    const walk = (dir: string): void => {
      const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
        a.name.localeCompare(b.name),
      );
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile() && entry.name.endsWith(".ts")) {
          files.push(toPosix(path.relative(srcRoot, full)));
        }
      }
    };
    walk(absSubdir);
  }

  return files;
}

function copyDirectoryRecursive(srcDir: string, destDir: string): void {
  mkdirSync(destDir, { recursive: true });
  const entries = readdirSync(srcDir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirectoryRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      copyFileSync(srcPath, destPath);
    }
  }
}

function ensureMainEntrypointHeader(
  code: string,
  addNodeGuard: boolean,
): string {
  const lines = code.replace(/\r\n/g, "\n").split("\n");
  let shebang = "#!/usr/bin/env node";
  let bodyStart = 0;

  if (lines[0]?.startsWith("#!")) {
    shebang = lines[0];
    bodyStart = 1;
  }

  const body = lines.slice(bodyStart).join("\n").replace(/^\n+/, "");
  const guard =
    addNodeGuard && !body.includes("process.versions.node")
      ? NODE_VERSION_GUARD + "\n"
      : "";

  return `${shebang}\n${guard}${body}`;
}

export function buildDist(repoRoot: string): void {
  const rootPkgPath = path.join(repoRoot, "package.json");
  if (!existsSync(rootPkgPath)) {
    throw new Error(`Missing package.json at ${rootPkgPath}`);
  }
  const rootPkg = JSON.parse(readFileSync(rootPkgPath, "utf8")) as {
    name?: string;
    version?: string;
  };
  const version = rootPkg.version ?? "1.0.0";

  // 1. Build guides, gen/guides.json, and gen/search-index.json.gz
  const guidesResult = buildGuides(repoRoot);

  // 2. Write skills/modern-dx-guidance/package.json & skill-version.txt
  const primarySkillDir = path.join(repoRoot, "skills", "modern-dx-guidance");
  mkdirSync(primarySkillDir, { recursive: true });

  writeFileSync(
    path.join(primarySkillDir, "skill-version.txt"),
    `${version}\n`,
    "utf8",
  );

  writeFileSync(
    path.join(primarySkillDir, "package.json"),
    JSON.stringify(
      {
        name: "modern-dx-guidance",
        version,
        type: "module",
        private: true,
      },
      null,
      2,
    ) + "\n",
    "utf8",
  );

  // 3. Copy & version-stamp primary SKILL.md
  const sourceSkillMd = path.join(
    repoRoot,
    "guides",
    "modern-dx-guidance",
    "SKILL.md",
  );
  if (existsSync(sourceSkillMd)) {
    const rawSkillMd = readFileSync(sourceSkillMd, "utf8").replace(/\r\n/g, "\n");
    const stampedSkillMd = rawSkillMd.replaceAll("SKILL_VERSION", version);
    writeFileSync(
      path.join(primarySkillDir, "SKILL.md"),
      stampedSkillMd,
      "utf8",
    );
  }

  // 4. Copy standalone skill packs from skills-src/* -> skills/*
  const skillsSrcDir = path.join(repoRoot, "skills-src");
  const skillsOutDir = path.join(repoRoot, "skills");
  if (existsSync(skillsSrcDir)) {
    const packs = readdirSync(skillsSrcDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name));

    for (const pack of packs) {
      const srcPackDir = path.join(skillsSrcDir, pack.name);
      const destPackDir = path.join(skillsOutDir, pack.name);
      rmSync(destPackDir, { recursive: true, force: true });
      copyDirectoryRecursive(srcPackDir, destPackDir);
    }
  }

  // 4b. Copy vendored modern-web-guidance skill -> skills/modern-web-guidance/
  const vendorWebRoot = path.join(repoRoot, "vendor", "modern-web-guidance");
  const vendorWebSkillDir = path.join(vendorWebRoot, "skill");
  if (!existsSync(path.join(vendorWebSkillDir, "SKILL.md"))) {
    throw new Error(
      `Missing vendored modern-web-guidance at ${vendorWebSkillDir}. Run "npm run sync:web" first.`,
    );
  }
  const destWebDir = path.join(skillsOutDir, "modern-web-guidance");
  rmSync(destWebDir, { recursive: true, force: true });
  copyDirectoryRecursive(vendorWebSkillDir, destWebDir);

  const vendorLicense = path.join(vendorWebRoot, "LICENSE");
  if (existsSync(vendorLicense)) {
    copyFileSync(vendorLicense, path.join(destWebDir, "LICENSE"));
  }
  const vendorNotices = path.join(vendorWebRoot, "THIRD_PARTY_NOTICES");
  if (existsSync(vendorNotices)) {
    copyFileSync(vendorNotices, path.join(destWebDir, "THIRD_PARTY_NOTICES"));
  }
  if (process.platform !== "win32") {
    try {
      chmodSync(path.join(destWebDir, "modern-web.mjs"), 0o755);
    } catch {
      // ignore chmod errors on unsupported filesystems
    }
  }

  // 5. Transpile src/{core,rag,legacy-scan,wcag-scan,cli}/**/*.ts -> skills/modern-dx-guidance/
  const libOutDir = path.join(primarySkillDir, "lib");
  rmSync(libOutDir, { recursive: true, force: true });

  const srcRoot = path.join(repoRoot, "src");
  const tsFiles = collectRuntimeTsFiles(srcRoot);
  let transpiledCount = 0;

  for (const srcRelPosix of tsFiles) {
    const absSrc = path.join(srcRoot, srcRelPosix);
    const tsSource = readFileSync(absSrc, "utf8").replace(/\r\n/g, "\n");
    const stripped = stripTypeScriptTypes(tsSource, { mode: "strip" });
    let jsOut = rewriteRelativeTsImports(stripped, srcRelPosix);

    const distRel = mapSourceToDistPath(srcRelPosix);
    const absDest = path.join(primarySkillDir, distRel);
    mkdirSync(path.dirname(absDest), { recursive: true });

    const isEntrypoint = ENTRYPOINT_MAP.has(srcRelPosix);
    if (distRel === "modern-dx.mjs") {
      jsOut = ensureMainEntrypointHeader(jsOut, true);
    } else if (isEntrypoint) {
      jsOut = ensureMainEntrypointHeader(jsOut, false);
    }

    writeFileSync(absDest, jsOut, "utf8");

    if (isEntrypoint && process.platform !== "win32") {
      try {
        chmodSync(absDest, 0o755);
      } catch {
        // ignore chmod errors on unsupported filesystems
      }
    }
    transpiledCount++;
  }

  process.stdout.write(
    `Build complete: ${guidesResult.guides.length} guides, ${transpiledCount} runtime modules -> ${primarySkillDir}\n`,
  );
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === import.meta.filename
) {
  const repoRoot = path.resolve(import.meta.dirname, "../..");
  buildDist(repoRoot);
}
