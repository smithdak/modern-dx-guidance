#!/usr/bin/env node
import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { getGenDir, getGuidesDir } from "./lib/core/data-dir.mjs";
import { stripFrontmatter } from "./lib/core/frontmatter.mjs";
import {
  buildBM25Index,
  scoreBM25,
  tokenize,
                     
} from "./lib/rag/bm25.mjs";
import { GUIDES,                 } from "./lib/rag/guides.mjs";
import { reciprocalRankFusion } from "./lib/rag/rrf.mjs";
import {
  buildTfIdfIndex,
  scoreTfIdf,
                      
} from "./lib/rag/tfidf.mjs";

                                     
                  
               
                      
                        
 

                               
             
                      
                   
                     
                     
 

let cachedIndex                            = null;

function buildFallbackIndex()                     {
  const guidesDir = getGuidesDir();
  const docs = GUIDES.map((entry) => {
    const filePath = path.join(guidesDir, entry.category, `${entry.id}.md`);
    const body = existsSync(filePath)
      ? stripFrontmatter(readFileSync(filePath, "utf8"))
      : "";
    const combinedText = [
      entry.id.replace(/-/g, " "),
      entry.category.replace(/-/g, " "),
      entry.description,
      ...(entry.platforms ?? []),
      ...(entry.standards ?? []),
      body,
    ].join(" ");
    return {
      id: entry.id,
      tokens: tokenize(combinedText),
    };
  });

  return {
    version: 1,
    rrfK: 60,
    bm25: buildBM25Index(docs),
    tfidf: buildTfIdfIndex(docs),
  };
}

function getSearchIndex()                     {
  if (cachedIndex) {
    return cachedIndex;
  }
  const indexPath = path.join(getGenDir(), "search-index.json.gz");
  if (existsSync(indexPath)) {
    const compressed = readFileSync(indexPath);
    const jsonText = gunzipSync(compressed).toString("utf8");
    cachedIndex = JSON.parse(jsonText)                      ;
    return cachedIndex;
  }
  cachedIndex = buildFallbackIndex();
  return cachedIndex;
}

export async function searchUseCases(
  query        ,
  limit = 10,
)                          {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) {
    return [];
  }

  const index = getSearchIndex();
  const bm25Ranked = scoreBM25(queryTokens, index.bm25);
  const tfidfRanked = scoreTfIdf(queryTokens, index.tfidf);
  const fused = reciprocalRankFusion(
    [bm25Ranked, tfidfRanked],
    index.rrfK || 60,
  );

  const guideById = new Map                    (
    GUIDES.map((g) => [g.id, g]),
  );

  const results                 = [];
  for (const item of fused) {
    if (results.length >= limit) {
      break;
    }
    const entry = guideById.get(item.id);
    if (!entry) {
      continue;
    }
    results.push({
      id: entry.id,
      description: entry.description,
      category: entry.category,
      tokenCount: entry.tokenCount,
      similarity: Number(item.score.toFixed(6)),
    });
  }

  return results;
}

export function isLikelyNonEnglishQuery(query        )          {
  return /\p{L}/u.test(query) && /[^\x00-\x7F]/.test(query);
}

async function runDirectSearchCli()                {
  const args = process.argv.slice(2);
  const queryParts           = [];
  let limit = 10;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--limit" || arg === "-n") {
      const val = Number(args[++i]);
      if (Number.isInteger(val) && val > 0) {
        limit = val;
      } else {
        process.stderr.write(`Invalid limit value\n`);
        process.exit(1);
      }
    } else if (arg.startsWith("-")) {
      process.stderr.write(`Unknown flag: ${arg}\n`);
      process.exit(1);
    } else {
      queryParts.push(arg);
    }
  }

  const query = queryParts.join(" ").trim();
  if (!query) {
    process.stderr.write(`Usage: search <query>\n`);
    process.exit(1);
  }

  const results = await searchUseCases(query, limit);
  const tokens = tokenize(query);
  if (
    isLikelyNonEnglishQuery(query) &&
    (results.length === 0 || tokens.length <= 1)
  ) {
    process.stderr.write(
      `Note: Search queries must be in English (e.g., search "consent mode server tagging").\n`,
    );
  }

  if (results.length === 0) {
    process.stdout.write("[]\n");
  } else {
    const lines = results.map((r) =>
      JSON.stringify({ id: r.id, description: r.description }),
    );
    process.stdout.write(`[\n${lines.join(",\n")}\n]\n`);
  }
}

const isExecutedAsMain = (() => {
  if (!process.argv[1]) {
    return false;
  }
  try {
    return realpathSync(process.argv[1]) === realpathSync(import.meta.filename);
  } catch {
    return path.resolve(process.argv[1]) === import.meta.filename;
  }
})();

if (isExecutedAsMain) {
  runDirectSearchCli().catch((err         ) => {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`${msg}\n`);
    process.exit(1);
  });
}
