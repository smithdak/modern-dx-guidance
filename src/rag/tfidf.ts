export interface TfIdfDocumentRecord {
  id: string;
  vec: Record<string, number>;
}

export interface TfIdfIndexData {
  docCount: number;
  idf: Record<string, number>;
  docs: TfIdfDocumentRecord[];
}

export function extractUnigramsAndBigrams(tokens: string[]): string[] {
  if (tokens.length === 0) {
    return [];
  }
  const terms: string[] = [...tokens];
  for (let i = 0; i < tokens.length - 1; i++) {
    terms.push(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return terms;
}

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

export function buildTfIdfIndex(
  docs: Array<{ id: string; tokens: string[] }>,
): TfIdfIndexData {
  const docCount = docs.length;
  const docFreq: Record<string, number> = Object.create(null);
  const rawTfs: Array<{ id: string; counts: Record<string, number> }> = [];

  for (const doc of docs) {
    const terms = extractUnigramsAndBigrams(doc.tokens);
    const counts: Record<string, number> = Object.create(null);
    for (const term of terms) {
      counts[term] = (counts[term] ?? 0) + 1;
    }
    for (const term of Object.keys(counts)) {
      docFreq[term] = (docFreq[term] ?? 0) + 1;
    }
    rawTfs.push({ id: doc.id, counts });
  }

  const idf: Record<string, number> = Object.create(null);
  for (const [term, df] of Object.entries(docFreq)) {
    idf[term] = round6(Math.log((1 + docCount) / (1 + df)) + 1);
  }

  const normalizedDocs: TfIdfDocumentRecord[] = [];
  for (const doc of rawTfs) {
    const vec: Record<string, number> = Object.create(null);
    let normSq = 0;
    for (const [term, count] of Object.entries(doc.counts)) {
      const weight = (1 + Math.log(count)) * (idf[term] ?? 1);
      vec[term] = weight;
      normSq += weight * weight;
    }
    const norm = Math.sqrt(normSq);
    if (norm > 0) {
      for (const term of Object.keys(vec)) {
        vec[term] = round6(vec[term] / norm);
      }
    }
    normalizedDocs.push({ id: doc.id, vec });
  }

  return {
    docCount,
    idf,
    docs: normalizedDocs,
  };
}

export function scoreTfIdf(
  queryTokens: string[],
  index: TfIdfIndexData,
): Array<{ id: string; score: number }> {
  const queryTerms = extractUnigramsAndBigrams(queryTokens);
  if (queryTerms.length === 0 || index.docCount === 0) {
    return [];
  }

  const counts: Record<string, number> = Object.create(null);
  for (const term of queryTerms) {
    counts[term] = (counts[term] ?? 0) + 1;
  }

  const qVec: Record<string, number> = Object.create(null);
  let qNormSq = 0;
  for (const [term, count] of Object.entries(counts)) {
    const termIdf = index.idf[term];
    if (termIdf === undefined) {
      continue;
    }
    const weight = (1 + Math.log(count)) * termIdf;
    qVec[term] = weight;
    qNormSq += weight * weight;
  }

  const qNorm = Math.sqrt(qNormSq);
  if (qNorm === 0) {
    return [];
  }
  for (const term of Object.keys(qVec)) {
    qVec[term] = qVec[term] / qNorm;
  }

  const results: Array<{ id: string; score: number }> = [];
  for (const doc of index.docs) {
    let dot = 0;
    for (const [term, qWeight] of Object.entries(qVec)) {
      const dWeight = doc.vec[term];
      if (dWeight !== undefined) {
        dot += qWeight * dWeight;
      }
    }
    if (dot > 0) {
      results.push({ id: doc.id, score: dot });
    }
  }

  results.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return results;
}
