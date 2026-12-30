// Write your solution here. Keep exported names and signatures.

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

// L1
export function buildJudgePrompt(rubric: Rubric, c: JudgeCase): string {
  throw new Error('TODO');
}

export function parseScore(text: string, scale: Scale): number | null {
  throw new Error('TODO');
}

export async function runJudge(
  llm: LLM,
  rubric: Rubric,
  cases: JudgeCase[],
  opts: { maxRetries?: number } = {},
): Promise<JudgeResult[]> {
  throw new Error('TODO');
}

// L2
export function buildPairwisePrompt(input: string, first: string, second: string): string {
  throw new Error('TODO');
}

export function parseVerdict(text: string): Verdict | null {
  throw new Error('TODO');
}

export async function comparePair(llm: LLM, c: PairCase): Promise<PairResult> {
  throw new Error('TODO');
}

export function summarizePairs(results: PairResult[]): PairSummary {
  throw new Error('TODO');
}

// L3
export function cohensKappa(a: Label[], b: Label[]): number {
  throw new Error('TODO');
}

export function agreement(judge: Array<Label | null>, human: Label[]): Agreement {
  throw new Error('TODO');
}
