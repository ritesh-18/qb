export type LLM = (prompt: string) => Promise<string>;

export interface Scale {
  min: number;
  max: number;
}

export interface Rubric {
  name: string;
  criteria: string;
  scale: Scale;
}

export interface JudgeCase {
  id: string;
  input: string;
  output: string;
  reference?: string;
}

export interface JudgeResult {
  id: string;
  score: number | null;
  raw: string;
  attempts: number;
  error?: string;
}

export type Verdict = 'A' | 'B' | 'tie';

export interface PairCase {
  id: string;
  input: string;
  outputA: string;
  outputB: string;
}

export interface PairResult {
  id: string;
  winner: Verdict | null;
  consistent: boolean;
  /** [verdict with A shown first, verdict with B shown first mapped back to the original labels] */
  verdicts: [Verdict | null, Verdict | null];
}

export interface PairSummary {
  aWins: number;
  bWins: number;
  ties: number;
  inconsistent: number;
  invalid: number;
  winRateB: number;
}

export type Label = string | number;

export interface Agreement {
  n: number;
  skipped: number;
  accuracy: number;
  kappa: number;
}

// ---------- L1: pointwise scoring ----------

export function buildJudgePrompt(rubric: Rubric, c: JudgeCase): string {
  const parts = [
    `You are grading a response using the rubric "${rubric.name}".`,
    `Criteria:\n${rubric.criteria}`,
    `Input:\n${c.input}`,
    `Response:\n${c.output}`,
  ];
  if (c.reference !== undefined) parts.push(`Reference answer:\n${c.reference}`);
  parts.push(
    `Explain your reasoning briefly, then end with a line "Score: <integer from ${rubric.scale.min} to ${rubric.scale.max}>".`,
  );
  return parts.join('\n\n');
}

export function parseScore(text: string, scale: Scale): number | null {
  let value: number | undefined;
  // 1. A JSON object with a numeric "score" wins.
  for (const m of text.matchAll(/\{[^{}]*\}/g)) {
    try {
      const obj = JSON.parse(m[0]) as unknown;
      if (obj && typeof obj === 'object' && typeof (obj as { score?: unknown }).score === 'number') {
        value = (obj as { score: number }).score;
        break;
      }
    } catch {
      // not JSON, keep looking
    }
  }
  // 2. Otherwise the LAST "score: N" (reasoning often mentions scores before the final one).
  if (value === undefined) {
    const all = [...text.matchAll(/score\s*[:=]\s*(-?\d+(?:\.\d+)?)/gi)];
    const last = all[all.length - 1];
    if (last) value = Number(last[1]);
  }
  if (value === undefined || !Number.isFinite(value)) return null;
  return value >= scale.min && value <= scale.max ? value : null;
}

export async function runJudge(
  llm: LLM,
  rubric: Rubric,
  cases: JudgeCase[],
  opts: { maxRetries?: number } = {},
): Promise<JudgeResult[]> {
  const maxAttempts = 1 + (opts.maxRetries ?? 1);
  const results: JudgeResult[] = [];
  for (const c of cases) {
    const prompt = buildJudgePrompt(rubric, c);
    let raw = '';
    let error: string | undefined;
    let score: number | null = null;
    let attempts = 0;
    while (attempts < maxAttempts) {
      attempts++;
      try {
        raw = await llm(prompt);
        score = parseScore(raw, rubric.scale);
        error = score === null ? 'unparseable score' : undefined;
      } catch (e) {
        raw = '';
        error = e instanceof Error ? e.message : String(e);
      }
      if (score !== null) break;
    }
    results.push(error === undefined ? { id: c.id, score, raw, attempts } : { id: c.id, score, raw, attempts, error });
  }
  return results;
}

// ---------- L2: pairwise with position swap ----------

export function buildPairwisePrompt(input: string, first: string, second: string): string {
  return [
    'Compare two responses to the same input. Judge only quality; ignore length and order.',
    `Input:\n${input}`,
    `[A]\n${first}`,
    `[B]\n${second}`,
    'End with a line "Verdict: A", "Verdict: B" or "Verdict: tie".',
  ].join('\n\n');
}

export function parseVerdict(text: string): Verdict | null {
  const all = [...text.matchAll(/verdict\s*[:=]\s*\**\s*(a|b|tie)\b/gi)];
  const last = all[all.length - 1];
  if (!last) return null;
  const v = last[1]!.toLowerCase();
  return v === 'tie' ? 'tie' : (v.toUpperCase() as Verdict);
}

const swap = (v: Verdict | null): Verdict | null => (v === 'A' ? 'B' : v === 'B' ? 'A' : v);

export async function comparePair(llm: LLM, c: PairCase): Promise<PairResult> {
  const v1 = parseVerdict(await llm(buildPairwisePrompt(c.input, c.outputA, c.outputB)));
  const v2 = swap(parseVerdict(await llm(buildPairwisePrompt(c.input, c.outputB, c.outputA))));
  if (v1 === null || v2 === null) return { id: c.id, winner: null, consistent: false, verdicts: [v1, v2] };
  if (v1 === v2) return { id: c.id, winner: v1, consistent: true, verdicts: [v1, v2] };
  // The judge changed its mind when the order changed: position bias. Call it a tie.
  return { id: c.id, winner: 'tie', consistent: false, verdicts: [v1, v2] };
}

export function summarizePairs(results: PairResult[]): PairSummary {
  let aWins = 0, bWins = 0, ties = 0, inconsistent = 0, invalid = 0;
  for (const r of results) {
    if (r.winner === null) { invalid++; continue; }
    if (!r.consistent) inconsistent++;
    if (r.winner === 'A') aWins++;
    else if (r.winner === 'B') bWins++;
    else ties++;
  }
  const valid = aWins + bWins + ties;
  return { aWins, bWins, ties, inconsistent, invalid, winRateB: valid === 0 ? 0 : (bWins + 0.5 * ties) / valid };
}

// ---------- L3: agreement with human labels ----------

export function cohensKappa(a: Label[], b: Label[]): number {
  if (a.length !== b.length) throw new RangeError('label lists must have the same length');
  if (a.length === 0) throw new RangeError('no labels');
  const n = a.length;
  const countA = new Map<Label, number>();
  const countB = new Map<Label, number>();
  let agree = 0;
  for (let i = 0; i < n; i++) {
    if (a[i] === b[i]) agree++;
    countA.set(a[i]!, (countA.get(a[i]!) ?? 0) + 1);
    countB.set(b[i]!, (countB.get(b[i]!) ?? 0) + 1);
  }
  const po = agree / n;
  let pe = 0;
  for (const [label, ca] of countA) pe += (ca / n) * ((countB.get(label) ?? 0) / n);
  if (pe === 1) return 1; // both raters used one identical label everywhere
  return (po - pe) / (1 - pe);
}

export function agreement(judge: Array<Label | null>, human: Label[]): Agreement {
  if (judge.length !== human.length) throw new RangeError('label lists must have the same length');
  const a: Label[] = [];
  const b: Label[] = [];
  judge.forEach((j, i) => {
    if (j === null) return;
    a.push(j);
    b.push(human[i]!);
  });
  const n = a.length;
  if (n === 0) return { n: 0, skipped: judge.length, accuracy: 0, kappa: 0 };
  const accuracy = a.filter((x, i) => x === b[i]).length / n;
  return { n, skipped: judge.length - n, accuracy, kappa: cohensKappa(a, b) };
}
