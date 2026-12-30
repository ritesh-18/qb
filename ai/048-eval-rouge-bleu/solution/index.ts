export interface RougeScore {
  precision: number;
  recall: number;
  f1: number;
}

export type Smoothing = 'none' | 'add1';

export interface BleuOptions {
  maxN?: number;
  smoothing?: Smoothing;
}

export interface CorpusPair {
  candidate: string;
  references: string[];
}

export function tokenize(s: string): string[] {
  return s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function lcsLength(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  // Two rolling rows: O(|b|) memory instead of a full table.
  let prev = new Array<number>(b.length + 1).fill(0);
  let cur = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1]! + 1 : Math.max(prev[j]!, cur[j - 1]!);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[b.length]!;
}

export function rougeL(candidate: string, reference: string): RougeScore {
  const c = tokenize(candidate);
  const r = tokenize(reference);
  const lcs = lcsLength(c, r);
  if (lcs === 0) return { precision: 0, recall: 0, f1: 0 };
  const precision = lcs / c.length;
  const recall = lcs / r.length;
  return { precision, recall, f1: (2 * precision * recall) / (precision + recall) };
}

function ngramCounts(tokens: string[], n: number): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 0; i + n <= tokens.length; i++) {
    const g = tokens.slice(i, i + n).join('\u0000');
    out.set(g, (out.get(g) ?? 0) + 1);
  }
  return out;
}

interface SentenceStats {
  matches: number[]; // index n-1
  totals: number[];
  candLen: number;
  refLen: number;
}

function closestRefLength(c: number, refs: string[][]): number {
  let best = refs[0]!.length;
  for (const r of refs) {
    const d = Math.abs(r.length - c), bd = Math.abs(best - c);
    if (d < bd || (d === bd && r.length < best)) best = r.length;
  }
  return best;
}

function stats(candidate: string, references: string[], maxN: number): SentenceStats {
  if (references.length === 0) throw new RangeError('at least one reference is required');
  const cand = tokenize(candidate);
  const refs = references.map(tokenize);
  const matches: number[] = [];
  const totals: number[] = [];
  for (let n = 1; n <= maxN; n++) {
    const cc = ngramCounts(cand, n);
    // Clip each n-gram by the most times it appears in any single reference.
    const maxRef = new Map<string, number>();
    for (const r of refs) for (const [g, k] of ngramCounts(r, n)) maxRef.set(g, Math.max(maxRef.get(g) ?? 0, k));
    let m = 0;
    for (const [g, k] of cc) m += Math.min(k, maxRef.get(g) ?? 0);
    matches.push(m);
    totals.push(Math.max(cand.length - n + 1, 0));
  }
  return { matches, totals, candLen: cand.length, refLen: closestRefLength(cand.length, refs) };
}

function score(s: SentenceStats, maxN: number, smoothing: Smoothing): number {
  if (s.candLen === 0) return 0;
  let logSum = 0;
  for (let i = 0; i < maxN; i++) {
    let m = s.matches[i]!, t = s.totals[i]!;
    if (smoothing === 'add1' && i > 0) { m += 1; t += 1; }
    if (m === 0 || t === 0) return 0;
    logSum += Math.log(m / t);
  }
  const bp = s.candLen > s.refLen ? 1 : Math.exp(1 - s.refLen / s.candLen);
  return bp * Math.exp(logSum / maxN);
}

function options(opts: BleuOptions): { maxN: number; smoothing: Smoothing } {
  const maxN = opts.maxN ?? 4;
  if (!Number.isInteger(maxN) || maxN < 1) throw new RangeError('maxN must be an integer >= 1');
  return { maxN, smoothing: opts.smoothing ?? 'none' };
}

export function bleu(candidate: string, references: string[], opts: BleuOptions = {}): number {
  const { maxN, smoothing } = options(opts);
  return score(stats(candidate, references, maxN), maxN, smoothing);
}

export function corpusBleu(pairs: CorpusPair[], opts: BleuOptions = {}): number {
  const { maxN, smoothing } = options(opts);
  if (pairs.length === 0) throw new RangeError('corpus is empty');
  // Sum the counts over all sentences first, then compute one score.
  const total: SentenceStats = { matches: Array(maxN).fill(0), totals: Array(maxN).fill(0), candLen: 0, refLen: 0 };
  for (const p of pairs) {
    const s = stats(p.candidate, p.references, maxN);
    for (let i = 0; i < maxN; i++) {
      total.matches[i]! += s.matches[i]!;
      total.totals[i]! += s.totals[i]!;
    }
    total.candLen += s.candLen;
    total.refLen += s.refLen;
  }
  return score(total, maxN, smoothing);
}
