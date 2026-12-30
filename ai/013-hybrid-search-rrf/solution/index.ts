export type Scored = { id: string; score: number };
export type WeightedList = { results: Scored[]; weight: number };
export type Chunk = { docId: string; embedding: number[] };
export type HybridHit = { id: string; docId: string; score: number };

export type FuseAndDiversifyOptions = {
  lists: string[][]; // ranked chunk ids, best first (e.g. BM25 and vector results)
  chunks: Record<string, Chunk>;
  k: number;
  lambda?: number; // default 0.7
  rrfK?: number; // default 60
};

const byScoreThenId = (a: Scored, b: Scored) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// ---------- L1 ----------

export function rrf(lists: string[][], k = 60): Scored[] {
  if (!Number.isFinite(k) || k < 0) throw new RangeError('k must be a finite number >= 0');
  const scores = new Map<string, number>();
  for (const list of lists) {
    const seen = new Set<string>();
    list.forEach((id, i) => {
      if (seen.has(id)) return; // only the best (first) rank in each list counts
      seen.add(id);
      scores.set(id, (scores.get(id) ?? 0) + 1 / (k + i + 1));
    });
  }
  return [...scores].map(([id, score]) => ({ id, score })).sort(byScoreThenId);
}

// ---------- L2 ----------

function dedupeMax(results: Scored[]): Scored[] {
  const best = new Map<string, number>();
  for (const r of results) best.set(r.id, Math.max(best.get(r.id) ?? -Infinity, r.score));
  return [...best].map(([id, score]) => ({ id, score }));
}

export function minMaxNormalize(results: Scored[]): Scored[] {
  if (results.length === 0) return [];
  let min = Infinity, max = -Infinity;
  for (const r of results) {
    min = Math.min(min, r.score);
    max = Math.max(max, r.score);
  }
  const range = max - min;
  return results.map((r) => ({ id: r.id, score: range === 0 ? 1 : (r.score - min) / range }));
}

export function weightedFusion(lists: WeightedList[]): Scored[] {
  const total = new Map<string, number>();
  for (const { results, weight } of lists) {
    if (!Number.isFinite(weight) || weight < 0) throw new RangeError('weights must be >= 0');
    for (const r of minMaxNormalize(dedupeMax(results))) {
      total.set(r.id, (total.get(r.id) ?? 0) + weight * r.score);
    }
  }
  return [...total].map(([id, score]) => ({ id, score })).sort(byScoreThenId);
}

// ---------- L3 ----------

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error('embedding dimension mismatch');
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}

export function fuseAndDiversify(opts: FuseAndDiversifyOptions): HybridHit[] {
  const { lists, chunks, k, lambda = 0.7, rrfK = 60 } = opts;
  if (!Number.isInteger(k) || k < 1) throw new RangeError('k must be a positive integer');
  if (lambda < 0 || lambda > 1) throw new RangeError('lambda must be in [0, 1]');

  // 1. Fuse by chunk id.
  const fused = rrf(lists, rrfK);
  for (const r of fused) if (!chunks[r.id]) throw new Error(`unknown chunk: ${r.id}`);

  // 2. Dedupe by document: keep each doc's best chunk. `fused` is sorted, so the first one wins.
  const seenDocs = new Set<string>();
  const pool: HybridHit[] = [];
  for (const r of fused) {
    const docId = chunks[r.id]!.docId;
    if (seenDocs.has(docId)) continue;
    seenDocs.add(docId);
    pool.push({ id: r.id, docId, score: r.score });
  }

  // 3. MMR. Relevance is min-max normalised so it lives on the same 0..1 scale as cosine.
  const rel = minMaxNormalize(pool).map((r) => r.score);
  const maxSim = pool.map(() => -Infinity);
  const picked: HybridHit[] = [];
  const used = new Set<number>();
  while (picked.length < k && used.size < pool.length) {
    let best = -1, bestVal = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      if (used.has(i)) continue;
      const penalty = picked.length === 0 ? 0 : maxSim[i]!;
      const val = lambda * rel[i]! - (1 - lambda) * penalty;
      if (val > bestVal) { bestVal = val; best = i; } // strict > keeps the earlier (better fused) one on ties
    }
    used.add(best);
    const chosen = pool[best]!;
    picked.push(chosen);
    const e = chunks[chosen.id]!.embedding;
    for (let i = 0; i < pool.length; i++) {
      if (!used.has(i)) maxSim[i] = Math.max(maxSim[i]!, cosine(chunks[pool[i]!.id]!.embedding, e));
    }
  }
  return picked;
}
