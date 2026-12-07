import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { buildDist } from "./build-dist.ts";

export interface TarEntry {
  path: string;
  type: "file" | "dir";
  data: Buffer;
}

export interface UpstreamMetadata {
  name: "modern-web-guidance";
  repository: "https://github.com/GoogleChrome/modern-web-guidance";
  version: string;
  tarball: string;
  integrity: string;
  guideCount: number;
  syncedAt: string;
  codeLicense: "Apache-2.0";
  guidesLicense: "CC-BY-4.0";
}

interface NpmRegistryManifest {
  version?: string;
  dist?: {
    tarball?: string;
    integrity?: string;
    shasum?: string;
  };
}

const REGISTRY_BASE_URL = "https://registry.npmjs.org/modern-web-guidance";
const SKILL_PREFIX = "package/skills/modern-web-guidance/";

function readNullTerminatedAscii(buf: Buffer, start: number, length: number): string {
  const slice = buf.subarray(start, start + length);
  const zeroIdx = slice.indexOf(0);
  const effective = zeroIdx === -1 ? slice : slice.subarray(0, zeroIdx);
  return effective.toString("utf8");
}

function parseOctalField(buf: Buffer, start: number, length: number): number {
  const raw = readNullTerminatedAscii(buf, start, length).trim();
  if (!raw) {
    return 0;
  }
  const parsed = Number.parseInt(raw, 8);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`Invalid octal field in tar header: "${raw}"`);
  }
  return parsed;
}

function isZeroBlock(buf: Buffer, offset: number): boolean {
  for (let i = 0; i < 512; i++) {
    if (buf[offset + i] !== 0) {
      return false;
    }
  }
  return true;
}

function parsePaxRecords(data: Buffer): Record<string, string> {
  const records: Record<string, string> = {};
  let offset = 0;

  while (offset < data.length) {
    const spaceIdx = data.indexOf(0x20, offset);
    if (spaceIdx === -1) {
      break;
    }
    const lenStr = data.subarray(offset, spaceIdx).toString("ascii");
    const recLen = Number.parseInt(lenStr, 10);
    if (!Number.isFinite(recLen) || recLen <= 0 || offset + recLen > data.length) {
      break;
    }
    const recordBuf = data.subarray(spaceIdx + 1, offset + recLen);
    const trimmed =
      recordBuf[recordBuf.length - 1] === 0x0a
        ? recordBuf.subarray(0, recordBuf.length - 1)
        : recordBuf;
    const eqIdx = trimmed.indexOf(0x3d);
    if (eqIdx !== -1) {
      const key = trimmed.subarray(0, eqIdx).toString("utf8");
      const val = trimmed.subarray(eqIdx + 1).toString("utf8");
      records[key] = val;
    }
    offset += recLen;
  }

  return records;
}

function sanitizeTarPath(rawPath: string): string {
  const normalized = rawPath.replace(/\\/g, "/").replace(/\/+$/, "");
  if (!normalized) {
    return "";
  }
  if (normalized.startsWith("/") || /^[A-Za-z]:/.test(normalized)) {
    throw new Error(`Unsafe absolute path in tar archive: "${rawPath}"`);
  }
  const segments = normalized.split("/");
  for (const seg of segments) {
    if (seg === "..") {
      throw new Error(`Unsafe parent traversal in tar archive: "${rawPath}"`);
    }
  }
  const posixNorm = path.posix.normalize(normalized);
  if (posixNorm === ".." || posixNorm.startsWith("../") || posixNorm.startsWith("/")) {
    throw new Error(`Unsafe normalized path in tar archive: "${rawPath}"`);
  }
  return posixNorm;
}

export function extractTarEntries(tarBuffer: Buffer): TarEntry[] {
  const entries: TarEntry[] = [];
  let offset = 0;
  let pendingPaxPath: string | undefined;
  let pendingGnuLongName: string | undefined;

  while (offset + 512 <= tarBuffer.length) {
    if (isZeroBlock(tarBuffer, offset)) {
      break;
    }

    const header = tarBuffer.subarray(offset, offset + 512);
    offset += 512;

    const name = readNullTerminatedAscii(header, 0, 100);
    const size = parseOctalField(header, 124, 12);
    const typeFlagByte = header[156];
    const typeFlag = typeFlagByte === 0 ? "0" : String.fromCharCode(typeFlagByte);
    const prefix = readNullTerminatedAscii(header, 345, 155);

    const dataStart = offset;
    const dataEnd = dataStart + size;
    if (dataEnd > tarBuffer.length) {
      throw new Error("Truncated tar entry payload.");
    }

    const paddedSize = Math.ceil(size / 512) * 512;
    offset += paddedSize;

    const data = Buffer.from(tarBuffer.subarray(dataStart, dataEnd));

    if (typeFlag === "x") {
      const pax = parsePaxRecords(data);
      if (typeof pax.path === "string" && pax.path.length > 0) {
        pendingPaxPath = pax.path;
      }
      continue;
    }

    if (typeFlag === "g") {
      continue;
    }

    if (typeFlag === "L") {
      const longName = readNullTerminatedAscii(data, 0, data.length);
      if (longName.length > 0) {
        pendingGnuLongName = longName;
      }
      continue;
    }

    if (typeFlag === "K") {
      continue;
    }

    const ustarPath = prefix ? `${prefix}/${name}` : name;
    const resolvedRawPath = pendingPaxPath ?? pendingGnuLongName ?? ustarPath;
    pendingPaxPath = undefined;
    pendingGnuLongName = undefined;

    if (!resolvedRawPath) {
      continue;
    }

    const safePath = sanitizeTarPath(resolvedRawPath);
    if (!safePath || safePath === ".") {
      continue;
    }

    if (typeFlag === "5") {
      entries.push({ path: safePath, type: "dir", data: Buffer.alloc(0) });
    } else if (typeFlag === "0") {
      entries.push({ path: safePath, type: "file", data });
    }
  }

  return entries;
}

export function verifyTarballIntegrity(
  tgzBuffer: Buffer,
  expectedIntegrity?: string,
  expectedShasum?: string,
): void {
  if (expectedIntegrity) {
    const trimmed = expectedIntegrity.trim();
    const dashIdx = trimmed.indexOf("-");
    if (dashIdx === -1) {
      throw new Error(`Unsupported integrity format: "${expectedIntegrity}"`);
    }
    const alg = trimmed.slice(0, dashIdx).toLowerCase();
    const expectedDigest = trimmed.slice(dashIdx + 1);
    if (alg !== "sha512" && alg !== "sha256") {
      throw new Error(`Unsupported integrity algorithm: "${alg}"`);
    }
    const actualDigest = createHash(alg).update(tgzBuffer).digest("base64");
    if (actualDigest !== expectedDigest) {
      throw new Error(
        `Tarball ${alg} integrity mismatch: expected ${expectedIntegrity}, got ${alg}-${actualDigest}`,
      );
    }
  }

  if (expectedShasum) {
    const actualSha1 = createHash("sha1").update(tgzBuffer).digest("hex");
    if (actualSha1.toLowerCase() !== expectedShasum.trim().toLowerCase()) {
      throw new Error(
        `Tarball sha1 shasum mismatch: expected ${expectedShasum}, got ${actualSha1}`,
      );
    }
  }
}

function countMarkdownFiles(dirPath: string): number {
  if (!existsSync(dirPath)) {
    return 0;
  }
  let count = 0;
  for (const entry of readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      count += countMarkdownFiles(full);
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      count++;
    }
  }
  return count;
}

export function syncWebFromTarballBuffer(
  repoRoot: string,
  tgzBuffer: Buffer,
  meta: { version: string; tarball: string; integrity: string; build?: boolean },
): { version: string; guideCount: number; vendorDir: string } {
  const tarBuffer = gunzipSync(tgzBuffer);
  const entries = extractTarEntries(tarBuffer);

  const vendorParent = path.join(repoRoot, "vendor");
  mkdirSync(vendorParent, { recursive: true });

  const vendorDir = path.join(vendorParent, "modern-web-guidance");
  const stagingDir = path.join(
    vendorParent,
    `.modern-web-guidance.staging-${process.pid}-${Date.now()}`,
  );
  const backupDir = path.join(
    vendorParent,
    `.modern-web-guidance.backup-${process.pid}-${Date.now()}`,
  );

  try {
    mkdirSync(path.join(stagingDir, "skill"), { recursive: true });

    let licenseBuf: Buffer | null = null;
    let noticesBuf: Buffer | null = null;

    for (const entry of entries) {
      if (entry.path === "package/LICENSE" && entry.type === "file") {
        licenseBuf = entry.data;
        continue;
      }
      if (entry.path === "package/THIRD_PARTY_NOTICES" && entry.type === "file") {
        noticesBuf = entry.data;
        continue;
      }

      if (!entry.path.startsWith(SKILL_PREFIX)) {
        continue;
      }
      const relInsideSkill = entry.path.slice(SKILL_PREFIX.length);
      if (!relInsideSkill) {
        continue;
      }
      const destPath = path.join(stagingDir, "skill", ...relInsideSkill.split("/"));
      if (entry.type === "dir") {
        mkdirSync(destPath, { recursive: true });
      } else {
        mkdirSync(path.dirname(destPath), { recursive: true });
        writeFileSync(destPath, entry.data);
      }
    }

    const requiredSkillFiles = [
      "SKILL.md",
      "modern-web.mjs",
      "package.json",
      path.join("gen", "guides.json"),
    ];
    for (const relReq of requiredSkillFiles) {
      const absReq = path.join(stagingDir, "skill", relReq);
      if (!existsSync(absReq)) {
        throw new Error(
          `Synced tarball is missing required modern-web-guidance file: skill/${relReq.replace(/\\/g, "/")}`,
        );
      }
    }

    if (!licenseBuf) {
      throw new Error("Synced tarball is missing package/LICENSE");
    }
    writeFileSync(path.join(stagingDir, "LICENSE"), licenseBuf);

    if (noticesBuf) {
      writeFileSync(path.join(stagingDir, "THIRD_PARTY_NOTICES"), noticesBuf);
    }

    if (process.platform !== "win32") {
      try {
        chmodSync(path.join(stagingDir, "skill", "modern-web.mjs"), 0o755);
      } catch {
        // Ignore chmod errors
      }
    }

    const guideCount = countMarkdownFiles(path.join(stagingDir, "skill", "guides"));
    if (guideCount === 0) {
      throw new Error("Synced tarball contains zero web guides under skill/guides/");
    }

    const upstreamMeta: UpstreamMetadata = {
      name: "modern-web-guidance",
      repository: "https://github.com/GoogleChrome/modern-web-guidance",
      version: meta.version,
      tarball: meta.tarball,
      integrity: meta.integrity,
      guideCount,
      syncedAt: new Date().toISOString(),
      codeLicense: "Apache-2.0",
      guidesLicense: "CC-BY-4.0",
    };

    writeFileSync(
      path.join(stagingDir, "UPSTREAM.json"),
      JSON.stringify(upstreamMeta, null, 2) + "\n",
      "utf8",
    );

    let movedOldToBackup = false;
    if (existsSync(vendorDir)) {
      renameSync(vendorDir, backupDir);
      movedOldToBackup = true;
    }

    try {
      renameSync(stagingDir, vendorDir);
    } catch (swapErr) {
      if (movedOldToBackup && existsSync(backupDir) && !existsSync(vendorDir)) {
        renameSync(backupDir, vendorDir);
      }
      throw swapErr;
    }

    if (movedOldToBackup && existsSync(backupDir)) {
      rmSync(backupDir, { recursive: true, force: true });
    }

    if (meta.build !== false) {
      buildDist(repoRoot);
    }

    return {
      version: meta.version,
      guideCount,
      vendorDir,
    };
  } finally {
    rmSync(stagingDir, { recursive: true, force: true });
    rmSync(backupDir, { recursive: true, force: true });
  }
}

interface SyncCliOptions {
  version: string;
  check: boolean;
  tarballPath?: string;
  build: boolean;
  help: boolean;
}

function parseSyncArgs(argv: readonly string[]): SyncCliOptions {
  let version = "latest";
  let check = false;
  let tarballPath: string | undefined;
  let build = true;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? "";
    if (arg === "-h" || arg === "--help") {
      help = true;
    } else if (arg === "--check") {
      check = true;
    } else if (arg === "--no-build") {
      build = false;
    } else if (arg === "--version") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("Missing value for --version");
      }
      version = next.trim();
      i += 1;
    } else if (arg.startsWith("--version=")) {
      version = arg.slice("--version=".length).trim();
    } else if (arg === "--tarball") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("Missing value for --tarball");
      }
      tarballPath = next.trim();
      i += 1;
    } else if (arg.startsWith("--tarball=")) {
      tarballPath = arg.slice("--tarball=".length).trim();
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  return { version, check, tarballPath, build, help };
}

async function fetchNpmManifest(versionOrTag: string): Promise<NpmRegistryManifest> {
  const url = `${REGISTRY_BASE_URL}/${encodeURIComponent(versionOrTag)}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as NpmRegistryManifest;
}

async function runSyncCli(argv: readonly string[]): Promise<number> {
  const opts = parseSyncArgs(argv);
  if (opts.help) {
    process.stdout.write(
      [
        "Usage: node src/build/sync-web.ts [options]",
        "",
        "Options:",
        "  --version <ver>   npm version or dist-tag to sync (default: latest)",
        "  --check           Check if vendored modern-web-guidance matches npm",
        "  --tarball <path>  Sync from a local .tgz file instead of downloading",
        "  --no-build        Skip running buildDist() after syncing vendor/",
        "  -h, --help        Show this help message",
        "",
      ].join("\n"),
    );
    return 0;
  }

  const repoRoot = path.resolve(import.meta.dirname, "../..");
  const upstreamJsonPath = path.join(
    repoRoot,
    "vendor",
    "modern-web-guidance",
    "UPSTREAM.json",
  );

  if (opts.tarballPath) {
    const absTgz = path.resolve(process.cwd(), opts.tarballPath);
    const tgzBuf = readFileSync(absTgz);
    const computedIntegrity = `sha512-${createHash("sha512").update(tgzBuf).digest("base64")}`;
    const res = syncWebFromTarballBuffer(repoRoot, tgzBuf, {
      version: opts.version === "latest" ? "local-tarball" : opts.version,
      tarball: absTgz,
      integrity: computedIntegrity,
      build: opts.build,
    });
    process.stdout.write(
      `Synced modern-web-guidance@${res.version} (${res.guideCount} guides) from ${absTgz}\n`,
    );
    return 0;
  }

  const manifest = await fetchNpmManifest(opts.version);
  const remoteVersion = manifest.version;
  const tarballUrl = manifest.dist?.tarball;
  const integrity = manifest.dist?.integrity ?? "";
  const shasum = manifest.dist?.shasum;

  if (!remoteVersion || !tarballUrl) {
    throw new Error("npm registry manifest missing version or dist.tarball");
  }

  if (opts.check) {
    if (!existsSync(upstreamJsonPath)) {
      process.stdout.write(
        `Vendored modern-web-guidance is missing. Upstream version: ${remoteVersion}\n`,
      );
      return 2;
    }
    const localMeta = JSON.parse(
      readFileSync(upstreamJsonPath, "utf8"),
    ) as Partial<UpstreamMetadata>;
    if (localMeta.version === remoteVersion && (!integrity || localMeta.integrity === integrity)) {
      process.stdout.write(
        `modern-web-guidance is up to date (${remoteVersion}, ${localMeta.guideCount ?? "?"} guides).\n`,
      );
      return 0;
    }
    process.stdout.write(
      `modern-web-guidance update available: vendored=${localMeta.version ?? "unknown"} -> upstream=${remoteVersion}\n`,
    );
    return 2;
  }

  const dlRes = await fetch(tarballUrl);
  if (!dlRes.ok) {
    throw new Error(
      `Failed to download tarball ${tarballUrl}: HTTP ${dlRes.status} ${dlRes.statusText}`,
    );
  }
  const tgzBuffer = Buffer.from(await dlRes.arrayBuffer());
  verifyTarballIntegrity(tgzBuffer, integrity || undefined, shasum);

  const effectiveIntegrity =
    integrity || `sha512-${createHash("sha512").update(tgzBuffer).digest("base64")}`;

  const result = syncWebFromTarballBuffer(repoRoot, tgzBuffer, {
    version: remoteVersion,
    tarball: tarballUrl,
    integrity: effectiveIntegrity,
    build: opts.build,
  });

  process.stdout.write(
    `Synced modern-web-guidance@${result.version} (${result.guideCount} guides) -> ${result.vendorDir}\n`,
  );
  return 0;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === import.meta.filename
) {
  runSyncCli(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      process.stderr.write(`sync-web error: ${msg}\n`);
      process.exitCode = 1;
    },
  );
}
