export interface Example {
  id: string;
  category: string;
  prediction: string;
  answers: string[];
}

export interface Summary {
  n: number;
  exactMatch: number;
  f1: number;
  exactMatchCI: [number, number];
  f1CI: [number, number];
}

export interface EvalReport {
  overall: Summary;
  byCategory: Record<string, Summary>;
}

export interface EvalOptions {
  rng: () => number;
  resamples?: number;
  confidence?: number;
}

/** SQuAD normalization: lowercase, drop punctuation, drop articles, collapse whitespace. */
export function normalizeAnswer(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\p{P}\p{S}]/gu, '')
    .replace(/\b(a|an|the)\b/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
}

function golds(gold: string | string[]): string[] {
  const list = Array.isArray(gold) ? gold : [gold];
  if (list.length === 0) throw new RangeError('at least one gold answer is required');
  return list;
}

export function exactMatch(prediction: string, gold: string | string[]): 0 | 1 {
  const p = normalizeAnswer(prediction);
  return golds(gold).some((g) => normalizeAnswer(g) === p) ? 1 : 0;
}

function f1Single(prediction: string, gold: string): number {
  const p = normalizeAnswer(prediction).split(' ').filter(Boolean);
  const g = normalizeAnswer(gold).split(' ').filter(Boolean);
  if (p.length === 0 || g.length === 0) return p.length === g.length ? 1 : 0;
  const counts = new Map<string, number>();
  for (const t of g) counts.set(t, (counts.get(t) ?? 0) + 1);
  let common = 0;
  for (const t of p) {
    const c = counts.get(t) ?? 0;
    if (c > 0) {
      common++;
      counts.set(t, c - 1); // multiset: each gold token can match once
    }
  }
  if (common === 0) return 0;
  const precision = common / p.length;
  const recall = common / g.length;
  return (2 * precision * recall) / (precision + recall);
}

export function f1Score(prediction: string, gold: string | string[]): number {
  return Math.max(...golds(gold).map((g) => f1Single(prediction, g)));
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

function summarize(em: number[], f1: number[], rng: () => number, resamples: number, confidence: number): Summary {
  const n = em.length;
  const emMeans: number[] = [];
  const f1Means: number[] = [];
  for (let b = 0; b < resamples; b++) {
    let se = 0, sf = 0;
    for (let i = 0; i < n; i++) {
      const j = Math.floor(rng() * n); // same resampled examples for both metrics
      se += em[j]!;
      sf += f1[j]!;
    }
    emMeans.push(se / n);
    f1Means.push(sf / n);
  }
  const lo = Math.floor(((1 - confidence) / 2) * resamples);
  const hi = resamples - 1 - lo;
  const ci = (xs: number[]): [number, number] => {
    xs.sort((a, b) => a - b);
    return [xs[lo]!, xs[hi]!];
  };
  return { n, exactMatch: mean(em), f1: mean(f1), exactMatchCI: ci(emMeans), f1CI: ci(f1Means) };
}

export function evaluate(examples: Example[], opts: EvalOptions): EvalReport {
  const resamples = opts.resamples ?? 1000;
  const confidence = opts.confidence ?? 0.95;
  if (examples.length === 0) throw new RangeError('no examples');
  if (!Number.isInteger(resamples) || resamples < 1) throw new RangeError('resamples must be >= 1');
  if (!(confidence > 0 && confidence < 1)) throw new RangeError('confidence must be in (0, 1)');

  const em = examples.map((e) => exactMatch(e.prediction, e.answers));
  const f1 = examples.map((e) => f1Score(e.prediction, e.answers));
  const overall = summarize(em, f1, opts.rng, resamples, confidence);

  const groups = new Map<string, number[]>();
  examples.forEach((e, i) => {
    const g = groups.get(e.category) ?? [];
    g.push(i);
    groups.set(e.category, g);
  });
  const byCategory: Record<string, Summary> = {};
  for (const cat of [...groups.keys()].sort()) {
    const idx = groups.get(cat)!;
    byCategory[cat] = summarize(idx.map((i) => em[i]!), idx.map((i) => f1[i]!), opts.rng, resamples, confidence);
  }
  return { overall, byCategory };
}
