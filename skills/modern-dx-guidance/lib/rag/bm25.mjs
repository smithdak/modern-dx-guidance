export function tokenize(text        )           {
  if (!text) {
    return [];
  }
  const rawTokens = text.toLowerCase().split(/[^a-z0-9]+/);
  const tokens           = [];
  for (const tok of rawTokens) {
    if (tok.length >= 2 || (tok.length === 1 && tok >= "0" && tok <= "9")) {
      tokens.push(tok);
    }
  }
  return tokens;
}

                                     
             
              
                             
 

                                
             
            
                
                   
                              
                             
 

function round6(value        )         {
  return Math.round(value * 1e6) / 1e6;
}

export function buildBM25Index(
  docs                                         ,
  k1 = 1.5,
  b = 0.75,
)                {
  const docCount = docs.length;
  const docFreq                         = Object.create(null);
  const records                       = [];
  let totalLen = 0;

  for (const doc of docs) {
    const tf                         = Object.create(null);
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
  const idf                         = Object.create(null);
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
  queryTokens          ,
  index               ,
)                                       {
  if (queryTokens.length === 0 || index.docCount === 0 || index.avgdl === 0) {
    return [];
  }

  const uniqueQueryTerms = Array.from(new Set(queryTokens));
  const results                                       = [];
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
