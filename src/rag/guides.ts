import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { CategorySlug } from "../core/categories.ts";
import { getGenDir, getGuidesDir } from "../core/data-dir.ts";
import { stripFrontmatter } from "../core/frontmatter.ts";

export interface GuideEntry {
  id: string;
  description: string;
  category: CategorySlug;
  guideType: "discipline" | "pattern" | "platform";
  platforms?: string[];
  standards?: string[];
  previewFeature?: boolean;
  featured?: boolean;
  tokenCount: number;
}

function loadGuidesManifest(): GuideEntry[] {
  const guidesJsonPath = path.join(getGenDir(), "guides.json");
  if (!existsSync(guidesJsonPath)) {
    return [];
  }
  try {
    const raw = readFileSync(guidesJsonPath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as GuideEntry[]) : [];
  } catch {
    return [];
  }
}

export const GUIDES: GuideEntry[] = loadGuidesManifest();
export const USE_CASES: GuideEntry[] = GUIDES;

const GUIDE_MAP = new Map<string, GuideEntry>(GUIDES.map((g) => [g.id, g]));

export async function getGuide(id: string): Promise<string | null> {
  const entry = GUIDE_MAP.get(id);
  if (!entry) {
    return null;
  }
  const filePath = path.join(getGuidesDir(), entry.category, `${entry.id}.md`);
  if (!existsSync(filePath)) {
    return null;
  }
  const raw = readFileSync(filePath, "utf8");
  return stripFrontmatter(raw);
}
