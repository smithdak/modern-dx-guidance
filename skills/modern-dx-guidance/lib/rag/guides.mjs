import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
                                                          
import { getGenDir, getGuidesDir } from "../core/data-dir.mjs";
import { stripFrontmatter } from "../core/frontmatter.mjs";

                             
             
                      
                         
                                                   
                       
                       
                           
                     
                     
 

function loadGuidesManifest()               {
  const guidesJsonPath = path.join(getGenDir(), "guides.json");
  if (!existsSync(guidesJsonPath)) {
    return [];
  }
  try {
    const raw = readFileSync(guidesJsonPath, "utf8");
    const parsed = JSON.parse(raw)           ;
    return Array.isArray(parsed) ? (parsed                ) : [];
  } catch {
    return [];
  }
}

export const GUIDES               = loadGuidesManifest();
export const USE_CASES               = GUIDES;

const GUIDE_MAP = new Map                    (GUIDES.map((g) => [g.id, g]));

export async function getGuide(id        )                         {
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
