/** Graded relevance: doc id → grade (0 = not relevant). A plain list means grade 1 for each id. */
export type Relevance = Record<string, number> | string[];

export interface QueryCase {
  id: string;
  query: string;
  relevant: Record<string, number>;
}

export type Retriever = (query: string) => Promise<string[]>;

export type Metric = 'recall' | 'precision' | 'rr' | 'ndcg';

export interface QueryScore {
  id: string;
  recall: number;
  precision: number;
  rr: number;
  ndcg: number;
}

export interface EvalResult {
  k: number;
  perQuery: QueryScore[];
  mean: Record<Metric, number>;
  skipped: string[];
}

export interface QueryDiff {
  id: string;
  a: number;
  b: number;
  delta: number;
}

export interface Comparison {
  metric: Metric;
  wins: string[];
  losses: string[];
  ties: string[];
  meanDelta: number;
  diffs: QueryDiff[];
}

function grades(rel: Relevance): Map<string, number> {
  if (Array.isArray(rel)) return new Map(rel.map((id) => [id, 1]));
  return new Map(Object.entries(rel));
}

function relevantSet(rel: Relevance): Set<string> {
  return new Set([...grades(rel)].filter(([, g]) => g > 0).map(([id]) => id));
}

function checkK(k: number): void {
  if (!Number.isInteger(k) || k < 1) throw new RangeError('k must be an integer >= 1');
}

/** Top-k ids with duplicates removed (a document can only count once). */
function topK(retrieved: string[], k: number): string[] {
  return [...new Set(retrieved)].slice(0, k);
}

export function recallAtK(retrieved: string[], relevant: Relevance, k: number): number {
  checkK(k);
  const rel = relevantSet(relevant);
  if (rel.size === 0) return 0;
  return topK(retrieved, k).filter((id) => rel.has(id)).length / rel.size;
}

export function precisionAtK(retrieved: string[], relevant: Relevance, k: number): number {
  checkK(k);
  const rel = relevantSet(relevant);
  // Divide by k, not by the number returned: returning fewer results is not a free pass.
  return topK(retrieved, k).filter((id) => rel.has(id)).length / k;
}

export function reciprocalRank(retrieved: string[], relevant: Relevance, k = Infinity): number {
  const rel = relevantSet(relevant);
  const list = [...new Set(retrieved)];
  const limit = Math.min(list.length, k);
  for (let i = 0; i < limit; i++) if (rel.has(list[i]!)) return 1 / (i + 1);
  return 0;
}

export function ndcgAtK(retrieved: string[], relevant: Relevance, k: number): number {
  checkK(k);
  const g = grades(relevant);
  const gain = (grade: number) => 2 ** grade - 1;
  const dcg = topK(retrieved, k).reduce((s, id, i) => s + gain(g.get(id) ?? 0) / Math.log2(i + 2), 0);
  const ideal = [...g.values()].filter((x) => x > 0).sort((a, b) => b - a).slice(0, k);
  const idcg = ideal.reduce((s, grade, i) => s + gain(grade) / Math.log2(i + 2), 0);
  return idcg === 0 ? 0 : dcg / idcg;
}

export async function evaluateRetriever(dataset: QueryCase[], retrieve: Retriever, k: number): Promise<EvalResult> {
  checkK(k);
  const perQuery: QueryScore[] = [];
  const skipped: string[] = [];
  for (const q of dataset) {
    if (relevantSet(q.relevant).size === 0) {
      skipped.push(q.id); // no relevant docs: every metric would be 0 or undefined
      continue;
    }
    const got = await retrieve(q.query);
    perQuery.push({
      id: q.id,
      recall: recallAtK(got, q.relevant, k),
      precision: precisionAtK(got, q.relevant, k),
      rr: reciprocalRank(got, q.relevant, k),
      ndcg: ndcgAtK(got, q.relevant, k),
    });
  }
  const avg = (m: Metric) => (perQuery.length === 0 ? 0 : perQuery.reduce((s, r) => s + r[m], 0) / perQuery.length);
  return { k, perQuery, mean: { recall: avg('recall'), precision: avg('precision'), rr: avg('rr'), ndcg: avg('ndcg') }, skipped };
}

export function compareSystems(a: EvalResult, b: EvalResult, metric: Metric, epsilon = 1e-9): Comparison {
  const bById = new Map(b.perQuery.map((r) => [r.id, r]));
  if (a.perQuery.length !== b.perQuery.length || a.perQuery.some((r) => !bById.has(r.id))) {
    throw new Error('query sets mismatch: both results must cover the same query ids');
  }
  const diffs: QueryDiff[] = a.perQuery.map((ra) => {
    const rb = bById.get(ra.id)!;
    return { id: ra.id, a: ra[metric], b: rb[metric], delta: rb[metric] - ra[metric] };
  });
  const wins = diffs.filter((d) => d.delta > epsilon).map((d) => d.id);
  const losses = diffs.filter((d) => d.delta < -epsilon).map((d) => d.id);
  const ties = diffs.filter((d) => Math.abs(d.delta) <= epsilon).map((d) => d.id);
  const meanDelta = diffs.length === 0 ? 0 : diffs.reduce((s, d) => s + d.delta, 0) / diffs.length;
  // Worst regressions first, so the report starts with what to look at.
  diffs.sort((x, y) => x.delta - y.delta || x.id.localeCompare(y.id));
  return { metric, wins, losses, ties, meanDelta, diffs };
}
