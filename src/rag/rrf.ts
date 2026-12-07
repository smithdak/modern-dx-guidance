export interface RankedItem {
  id: string;
  score: number;
}

export function reciprocalRankFusion(
  rankings: RankedItem[][],
  k = 60,
): RankedItem[] {
  const fused = new Map<string, number>();

  for (const list of rankings) {
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (item.score <= 0) {
        continue;
      }
      const rank = i + 1;
      const contrib = 1 / (k + rank);
      fused.set(item.id, (fused.get(item.id) ?? 0) + contrib);
    }
  }

  const merged: RankedItem[] = [];
  for (const [id, score] of fused.entries()) {
    merged.push({ id, score });
  }
  merged.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return merged;
}
