import { describe, it, expect, vi } from 'vitest';
import {
  buildJudgePrompt,
  parseScore,
  runJudge,
  buildPairwisePrompt,
  parseVerdict,
  comparePair,
  summarizePairs,
  cohensKappa,
  agreement,
  type Rubric,
  type JudgeCase,
  type LLM,
  type PairResult,
} from '../src/index';

const RUBRIC: Rubric = { name: 'helpfulness', criteria: 'Is the answer correct and complete?', scale: { min: 1, max: 5 } };
const CASE: JudgeCase = { id: 'c1', input: 'What is 2+2?', output: 'It is 4.', reference: '4' };

describe('L1 · pointwise judge with a rubric', () => {
  it('buildJudgePrompt includes the rubric, the case and the scale', () => {
    const p = buildJudgePrompt(RUBRIC, CASE);
    for (const part of ['helpfulness', 'Is the answer correct and complete?', 'What is 2+2?', 'It is 4.', 'Reference answer:', 'Score:', '1', '5']) {
      expect(p).toContain(part);
    }
    expect(buildJudgePrompt(RUBRIC, { ...CASE, reference: undefined })).not.toContain('Reference answer:');
  });

  it('parseScore reads "Score: N", taking the last one', () => {
    expect(parseScore('Reasoning...\nScore: 4', RUBRIC.scale)).toBe(4);
    expect(parseScore('A score: 2 would be harsh. Final SCORE = 3', RUBRIC.scale)).toBe(3);
    expect(parseScore('score:4.5', RUBRIC.scale)).toBe(4.5);
  });

  it('parseScore prefers a JSON object with a numeric score', () => {
    expect(parseScore('Score: 1 for style. {"reason": "ok", "score": 5}', RUBRIC.scale)).toBe(5);
    expect(parseScore('{"score": "5"} Score: 2', RUBRIC.scale)).toBe(2); // string score is not numeric
  });

  it('parseScore returns null when missing or out of range', () => {
    expect(parseScore('I think it is good.', RUBRIC.scale)).toBeNull();
    expect(parseScore('Score: 7', RUBRIC.scale)).toBeNull();
    expect(parseScore('Score: 0', RUBRIC.scale)).toBeNull();
  });

  it('runJudge scores every case in order', async () => {
    const llm = vi.fn<LLM>(async (p) => (p.includes('It is 4.') ? 'Score: 5' : 'Score: 2'));
    const res = await runJudge(llm, RUBRIC, [CASE, { id: 'c2', input: 'x', output: 'wrong' }]);
    expect(res).toEqual([
      { id: 'c1', score: 5, raw: 'Score: 5', attempts: 1 },
      { id: 'c2', score: 2, raw: 'Score: 2', attempts: 1 },
    ]);
  });

  it('runJudge retries unparseable output and errors, then gives up with score null', async () => {
    const replies = ['no idea', 'Score: 4'];
    const flaky = vi.fn<LLM>(async () => replies.shift() ?? '');
    expect((await runJudge(flaky, RUBRIC, [CASE]))[0]).toEqual({ id: 'c1', score: 4, raw: 'Score: 4', attempts: 2 });

    const broken = vi.fn<LLM>(async () => { throw new Error('rate limited'); });
    const [r] = await runJudge(broken, RUBRIC, [CASE], { maxRetries: 2 });
    expect(r).toEqual({ id: 'c1', score: null, raw: '', attempts: 3, error: 'rate limited' });

    const vague = vi.fn<LLM>(async () => 'looks fine');
    const [v] = await runJudge(vague, RUBRIC, [CASE], { maxRetries: 0 });
    expect(v).toMatchObject({ score: null, attempts: 1, error: 'unparseable score' });
  });
});

/** Pull the response shown in slot [A] out of a pairwise prompt. */
const slotA = (prompt: string) => prompt.split('[A]\n')[1]!.split('\n\n[B]')[0]!;
const slotB = (prompt: string) => prompt.split('[B]\n')[1]!.split('\n\n')[0]!;

describe('L2 · pairwise comparison with position swap', () => {
  it('buildPairwisePrompt puts the first response in [A] and the second in [B]', () => {
    const p = buildPairwisePrompt('Q?', 'first answer', 'second answer');
    expect(p).toContain('Q?');
    expect(slotA(p)).toBe('first answer');
    expect(slotB(p)).toBe('second answer');
    expect(p).toContain('Verdict');
  });

  it('parseVerdict reads the last verdict, case-insensitive', () => {
    expect(parseVerdict('Verdict: A')).toBe('A');
    expect(parseVerdict('maybe verdict: a ... final Verdict = **B**')).toBe('B');
    expect(parseVerdict('VERDICT: Tie')).toBe('tie');
    expect(parseVerdict('B is better')).toBeNull();
  });

  it('a fair judge agrees in both orders', async () => {
    const fair: LLM = async (p) => (slotA(p).includes('correct') ? 'Verdict: A' : slotB(p).includes('correct') ? 'Verdict: B' : 'Verdict: tie');
    const r = await comparePair(fair, { id: 'p1', input: 'q', outputA: 'meh', outputB: 'correct answer' });
    expect(r).toEqual({ id: 'p1', winner: 'B', consistent: true, verdicts: ['B', 'B'] });
  });

  it('a judge that always picks the first slot is caught and scored as a tie', async () => {
    const llm = vi.fn<LLM>(async () => 'Verdict: A');
    const r = await comparePair(llm, { id: 'p2', input: 'q', outputA: 'x', outputB: 'y' });
    expect(llm).toHaveBeenCalledTimes(2);
    expect(r).toEqual({ id: 'p2', winner: 'tie', consistent: false, verdicts: ['A', 'B'] });
  });

  it('an unparseable verdict gives winner null', async () => {
    const r = await comparePair(async () => 'both are fine', { id: 'p3', input: 'q', outputA: 'x', outputB: 'y' });
    expect(r.winner).toBeNull();
    expect(r.consistent).toBe(false);
  });

  it('summarizePairs counts outcomes and computes B win rate with ties as half', () => {
    const rs: PairResult[] = [
      { id: '1', winner: 'B', consistent: true, verdicts: ['B', 'B'] },
      { id: '2', winner: 'B', consistent: true, verdicts: ['B', 'B'] },
      { id: '3', winner: 'A', consistent: true, verdicts: ['A', 'A'] },
      { id: '4', winner: 'tie', consistent: false, verdicts: ['A', 'B'] },
      { id: '5', winner: null, consistent: false, verdicts: [null, 'A'] },
    ];
    expect(summarizePairs(rs)).toEqual({ aWins: 1, bWins: 2, ties: 1, inconsistent: 1, invalid: 1, winRateB: 2.5 / 4 });
    expect(summarizePairs([]).winRateB).toBe(0);
  });
});

describe("L3 · agreement with human labels (Cohen's kappa)", () => {
  it('matches a textbook example (po = 0.7, pe = 0.5 → 0.4)', () => {
    const a: string[] = [], b: string[] = [];
    const add = (x: string, y: string, n: number) => { for (let i = 0; i < n; i++) { a.push(x); b.push(y); } };
    add('yes', 'yes', 20);
    add('yes', 'no', 5);
    add('no', 'yes', 10);
    add('no', 'no', 15);
    expect(cohensKappa(a, b)).toBeCloseTo(0.4);
  });

  it('perfect agreement is 1, systematic disagreement is negative', () => {
    expect(cohensKappa([1, 2, 3, 1], [1, 2, 3, 1])).toBe(1);
    expect(cohensKappa([1, 2, 1, 2], [2, 1, 2, 1])).toBeCloseTo(-1);
    expect(cohensKappa(['x', 'x'], ['x', 'x'])).toBe(1);
  });

  it('high raw agreement can still mean low kappa when one label dominates', () => {
    const human = Array(10).fill('pass');
    human[9] = 'fail';
    const judge = Array(10).fill('pass'); // always says pass
    expect(agreement(judge, human).accuracy).toBeCloseTo(0.9);
    expect(cohensKappa(judge, human)).toBeCloseTo(0);
  });

  it('agreement skips cases where the judge produced no score', () => {
    const r = agreement([5, null, 3, 4], [5, 2, 3, 2]);
    expect(r.n).toBe(3);
    expect(r.skipped).toBe(1);
    expect(r.accuracy).toBeCloseTo(2 / 3);
    expect(r.kappa).toBeCloseTo(cohensKappa([5, 3, 4], [5, 3, 2]));
  });

  it('rejects mismatched or empty inputs', () => {
    expect(() => cohensKappa([1], [1, 2])).toThrow(RangeError);
    expect(() => cohensKappa([], [])).toThrow(RangeError);
    expect(() => agreement([1], [])).toThrow(RangeError);
  });
});
