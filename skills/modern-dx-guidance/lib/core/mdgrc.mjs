import { existsSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

                                                                       

                              
                                 
                                    
                      
 

const VALID_PROFILES = new Set        (["enterprise", "composable", "standard"]);

export function normalizeDeliveryProfile(val        )                         {
  const normalized = val.trim().toLowerCase();
  if (VALID_PROFILES.has(normalized)) {
    return normalized                   ;
  }
  return null;
}

function getUserHomeDir()         {
  return process.env.HOME || process.env.USERPROFILE || os.homedir();
}

function parseMdgrcFile(filePath        )                     {
  if (!existsSync(filePath)) {
    return null;
  }
  try {
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw)           ;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed                           ;
    const config              = {};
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

export function findProjectRoot(cwd         = process.cwd())         {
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

export function readMdgrc(cwd         = process.cwd())              {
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
  patch                      ,
  cwd         = process.cwd(),
)         {
  const rootDir = findProjectRoot(cwd);
  const rcPath = path.join(rootDir, ".mdgrc");
  const existing = parseMdgrcFile(rcPath) ?? {};
  const next              = { ...existing };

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

export function isTelemetryDisabledByMdgrc(cwd         = process.cwd())          {
  const config = readMdgrc(cwd);
  return config.telemetry === false;
}
