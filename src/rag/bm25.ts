export function tokenize(text: string): string[] {
  if (!text) {
    return [];
  }
  const rawTokens = text.toLowerCase().split(/[^a-z0-9]+/);
  const tokens: string[] = [];
  for (const tok of rawTokens) {
    if (tok.length >= 2 || (tok.length === 1 && tok >= "0" && tok <= "9")) {
      tokens.push(tok);
    }
  }
  return tokens;
}

export interface BM25DocumentRecord {
  id: string;
  len: number;
  tf: Record<string, number>;
}

export interface BM25IndexData {
  k1: number;
  b: number;
  avgdl: number;
  docCount: number;
  idf: Record<string, number>;
  docs: BM25DocumentRecord[];
}

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

export function buildBM25Index(
  docs: Array<{ id: string; tokens: string[] }>,
  k1 = 1.5,
  b = 0.75,
): BM25IndexData {
  const docCount = docs.length;
  const docFreq: Record<string, number> = Object.create(null);
  const records: BM25DocumentRecord[] = [];
  let totalLen = 0;

  for (const doc of docs) {
    const tf: Record<string, number> = Object.create(null);
    for (const token of doc.tokens) {
      tf[token] = (tf[token] ?? 0) + 1;
    }
    for (const term of Object.keys(tf)) {
      docFreq[term] = (docFreq[term] ?? 0) + 1;
    }
    totalLen += doc.tokens.length;
    records.push({
      id: doc.id,
      len: doc.tokens.length,
      tf,
    });
  }

  const avgdl = docCount > 0 ? round6(totalLen / docCount) : 0;
  const idf: Record<string, number> = Object.create(null);
  for (const [term, df] of Object.entries(docFreq)) {
    idf[term] = round6(Math.log(1 + (docCount - df + 0.5) / (df + 0.5)));
  }

  return {
    k1,
    b,
    avgdl,
    docCount,
    idf,
    docs: records,
  };
}

export function scoreBM25(
  queryTokens: string[],
  index: BM25IndexData,
): Array<{ id: string; score: number }> {
  if (queryTokens.length === 0 || index.docCount === 0 || index.avgdl === 0) {
    return [];
  }

  const uniqueQueryTerms = Array.from(new Set(queryTokens));
  const results: Array<{ id: string; score: number }> = [];
  const { k1, b, avgdl, idf } = index;

  for (const doc of index.docs) {
    let score = 0;
    for (const term of uniqueQueryTerms) {
      const termIdf = idf[term];
      if (termIdf === undefined) {
        continue;
      }
      const tf = doc.tf[term] ?? 0;
      if (tf === 0) {
        continue;
      }
      const denom = tf + k1 * (1 - b + (b * doc.len) / avgdl);
      score += termIdf * ((tf * (k1 + 1)) / denom);
    }
    if (score > 0) {
      results.push({ id: doc.id, score });
    }
  }

  results.sort((a, bDoc) => bDoc.score - a.score || a.id.localeCompare(bDoc.id));
  return results;
}
