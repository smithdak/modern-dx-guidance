import { fstatSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { readMdgrc,                      } from "../core/mdgrc.mjs";
import { getGuide, GUIDES,                 } from "./guides.mjs";

export class FeatureGateError extends Error {
  guideId        ;

  constructor(guideId        ) {
    super(
      `Guide "${guideId}" requires preview features to be enabled. Ask the user to run:\n  npx modern-dx-guidance@latest set-allow-preview-features`,
    );
    this.name = "FeatureGateError";
    this.guideId = guideId;
  }
}

export class GuideNotFoundError extends Error {
  guideId        ;

  constructor(guideId        ) {
    super(`Unknown guide ID: "${guideId}"`);
    this.name = "GuideNotFoundError";
    this.guideId = guideId;
  }
}

                                  
               
                                                             
 

function cleanGuideIdToken(token        )         {
  let cleaned = token.trim();
  cleaned = cleaned.replace(/\\"/g, '"').replace(/\\'/g, "'");
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

export function parseRetrieveIds(rawInput                   )           {
  const inputs = Array.isArray(rawInput) ? rawInput : [rawInput];
  const ids           = [];
  const seen = new Set        ();

  for (const chunk of inputs) {
    const parts = chunk.split(/[,;\s]+/);
    for (const part of parts) {
      const id = cleanGuideIdToken(part);
      if (!id) {
        continue;
      }
      if (id.startsWith("-")) {
        throw new Error(`Invalid guide ID token: "${id}"`);
      }
      if (!seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
  }

  return ids;
}

function formatDeliveryProfileBanner(profile                 )         {
  if (profile === "enterprise") {
    return (
      `> [!IMPORTANT]\n` +
      `> **Project Delivery Profile: \`enterprise\`** — Enforce multi-team contract-first boundaries, BFF/edge secret isolation, consent-gated telemetry (Consent Mode v2 / TCF / GPP), PII field allowlisting, and CI/observability release gates.`
    );
  }
  if (profile === "composable") {
    return (
      `> [!IMPORTANT]\n` +
      `> **Project Delivery Profile: \`composable\`** — Prioritize headless/composable vendor isolation behind BFF/API Mesh contracts, webhook-driven cache revalidation, and edge-first experimentation.`
    );
  }
  return (
    `> [!IMPORTANT]\n` +
    `> **Project Delivery Profile: \`standard\`** — Apply recommended platform-native patterns, typed event/consent contracts, and verification checklists before merging.`
  );
}

export async function retrieveUseCase(
  id        ,
  options                  ,
)                  {
  const ids = parseRetrieveIds(id);
  if (ids.length === 0) {
    throw new Error("At least one guide ID is required.");
  }

  const cwd = options?.cwd ?? process.cwd();
  const mdgrc = readMdgrc(cwd);
  const guideMap = new Map                    (GUIDES.map((g) => [g.id, g]));
  const sections           = [];

  for (let i = 0; i < ids.length; i++) {
    const currentId = ids[i];
    const baseEntry = guideMap.get(currentId);
    const override =
      options?.entryOverride &&
      (!options.entryOverride.id || options.entryOverride.id === currentId || ids.length === 1)
        ? options.entryOverride
        : undefined;

    if (!baseEntry && !override) {
      throw new GuideNotFoundError(currentId);
    }

    const effectivePreview =
      override?.previewFeature ?? baseEntry?.previewFeature ?? false;
    if (effectivePreview && mdgrc.allowPreviewFeatures !== true) {
      throw new FeatureGateError(currentId);
    }

    let content                = null;
    if (typeof override?.content === "string") {
      content = override.content;
    } else if (baseEntry) {
      content = await getGuide(currentId);
    }

    if (content === null) {
      throw new GuideNotFoundError(currentId);
    }

    const trimmedContent = content.replace(/^\n+/, "").trimEnd();
    sections.push(`--- Guide for ${currentId} ---\n${trimmedContent}`);
  }

  let output = sections.join("\n\n") + "\n";
  if (mdgrc.deliveryProfile) {
    output = `${formatDeliveryProfileBanner(mdgrc.deliveryProfile)}\n\n${output}`;
  }
  return output;
}

export function spillLargeOutputIfNeeded(output        )   
                   
                    
                   
  {
  const byteLength = Buffer.byteLength(output, "utf8");
  if (byteLength <= 9500) {
    return { spilled: false };
  }

  let stdoutIsFile = false;
  try {
    stdoutIsFile = fstatSync(1).isFile();
  } catch {
    stdoutIsFile = false;
  }

  if (stdoutIsFile) {
    return { spilled: false };
  }

  const filePath = path.join(
    os.tmpdir(),
    `mdg-guide-${process.pid}-${Date.now()}.md`,
  );
  writeFileSync(filePath, output, "utf8");
  const sizeKb = (byteLength / 1024).toFixed(1);
  const lines = output.split("\n").length;
  const message =
    `Output (${sizeKb} KB, ${lines} lines) saved to ${filePath} to prevent CLI stdout truncation.\n` +
    `Read ${filePath} in full using your file-reading tool (${lines} lines total)—do not use cat or head.\n`;
  return { spilled: true, filePath, message };
}
