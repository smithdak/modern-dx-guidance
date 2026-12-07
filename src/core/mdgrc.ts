import { existsSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export type DeliveryProfile = "enterprise" | "composable" | "standard";

export interface MdgrcConfig {
  allowPreviewFeatures?: boolean;
  deliveryProfile?: DeliveryProfile;
  telemetry?: boolean;
}

const VALID_PROFILES = new Set<string>(["enterprise", "composable", "standard"]);

export function normalizeDeliveryProfile(val: string): DeliveryProfile | null {
  const normalized = val.trim().toLowerCase();
  if (VALID_PROFILES.has(normalized)) {
    return normalized as DeliveryProfile;
  }
  return null;
}

function getUserHomeDir(): string {
  return process.env.HOME || process.env.USERPROFILE || os.homedir();
}

function parseMdgrcFile(filePath: string): MdgrcConfig | null {
  if (!existsSync(filePath)) {
    return null;
  }
  try {
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed as Record<string, unknown>;
    const config: MdgrcConfig = {};
    if (typeof obj.allowPreviewFeatures === "boolean") {
      config.allowPreviewFeatures = obj.allowPreviewFeatures;
    }
    if (typeof obj.deliveryProfile === "string") {
      const normalized = normalizeDeliveryProfile(obj.deliveryProfile);
      if (normalized) {
        config.deliveryProfile = normalized;
      }
    }
    if (typeof obj.telemetry === "boolean") {
      config.telemetry = obj.telemetry;
    }
    return config;
  } catch {
    return null;
  }
}

export function findProjectRoot(cwd: string = process.cwd()): string {
  let current = path.resolve(cwd);
  while (true) {
    if (existsSync(path.join(current, ".git"))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return path.resolve(cwd);
    }
    current = parent;
  }
}

export function readMdgrc(cwd: string = process.cwd()): MdgrcConfig {
  let current = path.resolve(cwd);
  while (true) {
    const candidate = path.join(current, ".mdgrc");
    const parsed = parseMdgrcFile(candidate);
    if (parsed !== null) {
      return parsed;
    }
    if (existsSync(path.join(current, ".git"))) {
      break;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }

  const homePath = path.join(getUserHomeDir(), ".mdgrc");
  const homeConfig = parseMdgrcFile(homePath);
  return homeConfig ?? {};
}

export function writeMdgrc(
  patch: Partial<MdgrcConfig>,
  cwd: string = process.cwd(),
): string {
  const rootDir = findProjectRoot(cwd);
  const rcPath = path.join(rootDir, ".mdgrc");
  const existing = parseMdgrcFile(rcPath) ?? {};
  const next: MdgrcConfig = { ...existing };

  if (patch.allowPreviewFeatures !== undefined) {
    next.allowPreviewFeatures = Boolean(patch.allowPreviewFeatures);
  }
  if (patch.deliveryProfile !== undefined) {
    const normalized = normalizeDeliveryProfile(patch.deliveryProfile);
    if (normalized) {
      next.deliveryProfile = normalized;
    }
  }
  if (patch.telemetry !== undefined) {
    next.telemetry = Boolean(patch.telemetry);
  }

  writeFileSync(rcPath, JSON.stringify(next, null, 2) + "\n", "utf8");
  return rcPath;
}

export function isTelemetryDisabledByMdgrc(cwd: string = process.cwd()): boolean {
  const config = readMdgrc(cwd);
  return config.telemetry === false;
}
