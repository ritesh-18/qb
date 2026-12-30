// Reference solution: edit distance utilities.

const chars = (s: string) => Array.from(s); // code points, so emoji count as one

// ---------- L1 ----------

export function levenshtein(a: string, b: string): number {
  let A = chars(a);
  let B = chars(b);
  if (A.length < B.length) [A, B] = [B, A]; // keep the row as short as possible
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  let cur = new Array<number>(B.length + 1);
  for (let i = 1; i <= A.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= B.length; j++) {
      const cost = A[i - 1] === B[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j - 1]! + cost, prev[j]! + 1, cur[j - 1]! + 1);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[B.length]!;
}

// ---------- L2 ----------

/** Optimal string alignment (restricted Damerau-Levenshtein): adjacent swaps cost 1. */
export function damerauLevenshtein(a: string, b: string): number {
  const A = chars(a);
  const B = chars(b);
  const n = A.length;
  const m = B.length;
  // Needs three rows: i-2 for the transposition case.
  let prev2 = new Array<number>(m + 1).fill(0);
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  let cur = new Array<number>(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    for (let j = 1; j <= m; j++) {
      const cost = A[i - 1] === B[j - 1] ? 0 : 1;
      let v = Math.min(prev[j - 1]! + cost, prev[j]! + 1, cur[j - 1]! + 1);
      if (i > 1 && j > 1 && A[i - 1] === B[j - 2] && A[i - 2] === B[j - 1]) {
        v = Math.min(v, prev2[j - 2]! + 1);
      }
      cur[j] = v;
    }
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  return prev[m]!;
}

export type SimilarityOptions = { damerau?: boolean; caseInsensitive?: boolean };

export function similarity(a: string, b: string, opts: SimilarityOptions = {}): number {
  if (opts.caseInsensitive) {
    a = a.toLowerCase();
    b = b.toLowerCase();
  }
  const maxLen = Math.max(chars(a).length, chars(b).length);
  if (maxLen === 0) return 1;
  const d = opts.damerau ? damerauLevenshtein(a, b) : levenshtein(a, b);
  return 1 - d / maxLen;
}

// ---------- L3 ----------

/** Levenshtein limited to a diagonal band of width maxDistance. Returns null when the distance exceeds it. */
export function boundedLevenshtein(a: string, b: string, maxDistance: number): number | null {
  if (!Number.isInteger(maxDistance) || maxDistance < 0) throw new RangeError('maxDistance must be a non-negative integer');
  const A = chars(a);
  const B = chars(b);
  return banded(A, B, maxDistance);
}

function banded(A: string[], B: string[], k: number): number | null {
  const n = A.length;
  const m = B.length;
  if (Math.abs(n - m) > k) return null; // length difference alone needs that many edits
  if (n === 0) return m;
  if (m === 0) return n;
  const INF = k + 1; // any value > k means "too far"; we never need the exact number
  let prev = new Array<number>(m + 1).fill(INF);
  let cur = new Array<number>(m + 1).fill(INF);
  for (let j = 0; j <= Math.min(m, k); j++) prev[j] = j;
  for (let i = 1; i <= n; i++) {
    cur.fill(INF);
    const lo = Math.max(1, i - k);
    const hi = Math.min(m, i + k);
    let rowMin = INF;
    if (i <= k) rowMin = cur[0] = i;
    for (let j = lo; j <= hi; j++) {
      const cost = A[i - 1] === B[j - 1] ? 0 : 1;
      const v = Math.min(prev[j - 1]! + cost, prev[j]! + 1, cur[j - 1]! + 1, INF);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > k) return null; // every path already costs more than k
    [prev, cur] = [cur, prev];
  }
  return prev[m]! <= k ? prev[m]! : null;
}

export type FuzzyMatch = { candidate: string; index: number; distance: number };

export function fuzzyMatch(
  query: string,
  candidates: string[],
  opts: { maxDistance: number; limit?: number; caseInsensitive?: boolean },
): FuzzyMatch[] {
  const { maxDistance, limit = Infinity, caseInsensitive = false } = opts;
  if (!Number.isInteger(maxDistance) || maxDistance < 0) throw new RangeError('maxDistance must be a non-negative integer');
  const Q = chars(caseInsensitive ? query.toLowerCase() : query);
  const out: FuzzyMatch[] = [];
  candidates.forEach((candidate, index) => {
    const C = chars(caseInsensitive ? candidate.toLowerCase() : candidate);
    if (Math.abs(C.length - Q.length) > maxDistance) return; // cheap length filter first
    const d = banded(Q, C, maxDistance);
    if (d !== null) out.push({ candidate, index, distance: d });
  });
  out.sort((x, y) => x.distance - y.distance || x.index - y.index);
  return out.slice(0, limit);
}
