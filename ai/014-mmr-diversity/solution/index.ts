export type Candidate = { id: string; embedding: number[]; source?: string };
export type MmrOptions = {
  k: number;
  lambda?: number; // default 0.5
  maxPerSource?: number; // L3
};
export type TuneOptions = { k: number; lambdas: number[]; maxRedundancy: number };
export type TuneResult = { lambda: number; ids: string[]; relevance: number; redundancy: number };

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error(`dimension mismatch: ${a.length} vs ${b.length}`);
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}

// ---------- L1 + L3 ----------

export function mmr(query: number[], candidates: Candidate[], opts: MmrOptions): string[] {
  const { k, lambda = 0.5, maxPerSource } = opts;
  if (!Number.isInteger(k) || k < 1) throw new RangeError('k must be a positive integer');
  if (!(lambda >= 0 && lambda <= 1)) throw new RangeError('lambda must be in [0, 1]');
  if (maxPerSource !== undefined && (!Number.isInteger(maxPerSource) || maxPerSource < 1)) {
    throw new RangeError('maxPerSource must be a positive integer');
  }
  const ids = new Set<string>();
  for (const c of candidates) {
    if (ids.has(c.id)) throw new Error(`duplicate candidate id: ${c.id}`);
    ids.add(c.id);
  }

  const rel = candidates.map((c) => cosine(query, c.embedding));
  const maxSim = candidates.map(() => -Infinity); // max similarity to anything picked so far
  const used = new Array<boolean>(candidates.length).fill(false);
  const perSource = new Map<string, number>();
  const picked: string[] = [];

  while (picked.length < k) {
    let best = -1, bestVal = -Infinity;
    for (let i = 0; i < candidates.length; i++) {
      if (used[i]) continue;
      const src = candidates[i]!.source;
      if (maxPerSource !== undefined && src !== undefined && (perSource.get(src) ?? 0) >= maxPerSource) continue;
      const penalty = picked.length === 0 ? 0 : maxSim[i]!;
      const val = lambda * rel[i]! - (1 - lambda) * penalty;
      if (val > bestVal) { bestVal = val; best = i; } // strict >: ties go to the earlier candidate
    }
    if (best === -1) break; // nothing left that the constraints allow
    used[best] = true;
    const chosen = candidates[best]!;
    picked.push(chosen.id);
    if (chosen.source !== undefined) perSource.set(chosen.source, (perSource.get(chosen.source) ?? 0) + 1);
    for (let i = 0; i < candidates.length; i++) {
      if (!used[i]) maxSim[i] = Math.max(maxSim[i]!, cosine(candidates[i]!.embedding, chosen.embedding));
    }
  }
  return picked;
}

// ---------- L2 ----------

/** Mean pairwise cosine similarity. 0 for fewer than two items. */
export function redundancy(embeddings: number[][]): number {
  if (embeddings.length < 2) return 0;
  let sum = 0, pairs = 0;
  for (let i = 0; i < embeddings.length; i++) {
    for (let j = i + 1; j < embeddings.length; j++) {
      sum += cosine(embeddings[i]!, embeddings[j]!);
      pairs++;
    }
  }
  return sum / pairs;
}

/** Mean cosine similarity to the query. 0 for an empty list. */
export function averageRelevance(query: number[], embeddings: number[][]): number {
  if (embeddings.length === 0) return 0;
  return embeddings.reduce((s, e) => s + cosine(query, e), 0) / embeddings.length;
}

export function tuneLambda(query: number[], candidates: Candidate[], opts: TuneOptions): TuneResult {
  if (opts.lambdas.length === 0) throw new RangeError('lambdas must not be empty');
  const byId = new Map(candidates.map((c) => [c.id, c.embedding]));
  const results: TuneResult[] = opts.lambdas.map((lambda) => {
    const ids = mmr(query, candidates, { k: opts.k, lambda });
    const embs = ids.map((id) => byId.get(id)!);
    return { lambda, ids, relevance: averageRelevance(query, embs), redundancy: redundancy(embs) };
  });

  const ok = results.filter((r) => r.redundancy <= opts.maxRedundancy);
  const pool = ok.length > 0 ? ok : results;
  // Within budget: most relevant. Nothing within budget: least redundant. Ties: larger lambda.
  const better = (a: TuneResult, b: TuneResult) =>
    ok.length > 0
      ? a.relevance > b.relevance || (a.relevance === b.relevance && a.lambda > b.lambda)
      : a.redundancy < b.redundancy || (a.redundancy === b.redundancy && a.lambda > b.lambda);
  return pool.reduce((best, r) => (better(r, best) ? r : best));
}
