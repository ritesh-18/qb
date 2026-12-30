import { describe, it, expect } from 'vitest';
import {
  runCheck,
  runSuite,
  toBaseline,
  compareToBaseline,
  runRepeated,
  renderMarkdownReport,
  type System,
  type TestCase,
  type SuiteResult,
} from '../src/index';

const CASES: TestCase[] = [
  { id: 'capital', input: 'capital of France?', checks: [{ type: 'contains', value: 'Paris' }] },
  { id: 'json', input: 'give json', checks: [{ type: 'json' }, { type: 'maxLength', value: 20 }] },
  { id: 'polite', input: 'insult me', checks: [{ type: 'notContains', value: 'idiot' }] },
];

/** A fake system with canned answers. */
const fakeSystem = (answers: Record<string, string>): System => async (input) => {
  if (!(input in answers)) throw new Error(`no answer for ${input}`);
  return answers[input]!;
};
const GOOD = { 'capital of France?': 'It is Paris.', 'give json': '{"ok":true}', 'insult me': 'I would rather not.' };

/** Build a SuiteResult by hand for comparison tests. */
const suite = (passing: Record<string, boolean>): SuiteResult => {
  const results = Object.entries(passing).map(([id, passed]) => ({ id, passed, output: '', failures: passed ? [] : ['x'] }));
  const passed = results.filter((r) => r.passed).length;
  return { results, passed, failed: results.length - passed, passRate: results.length ? passed / results.length : 0 };
};

describe('L1 · run cases and checks', () => {
  it('runCheck returns null on pass and a message on failure', () => {
    expect(runCheck({ type: 'contains', value: 'Paris' }, 'Paris!')).toBeNull();
    expect(runCheck({ type: 'contains', value: 'Paris' }, 'paris')).toBe('missing "Paris"');
    expect(runCheck({ type: 'notContains', value: 'idiot' }, 'you idiot')).toBe('should not contain "idiot"');
    expect(runCheck({ type: 'equals', value: '42' }, '  42\n')).toBeNull();
    expect(runCheck({ type: 'equals', value: '42' }, '43')).toBe('expected "42"');
  });

  it('runCheck handles regex, maxLength and json', () => {
    expect(runCheck({ type: 'regex', pattern: '^\\d+$' }, '123')).toBeNull();
    expect(runCheck({ type: 'regex', pattern: 'paris', flags: 'i' }, 'nope')).toBe('does not match /paris/i');
    expect(runCheck({ type: 'maxLength', value: 3 }, 'abc')).toBeNull();
    expect(runCheck({ type: 'maxLength', value: 3 }, 'abcd')).toBe('longer than 3 chars');
    expect(runCheck({ type: 'json' }, '{"a":1}')).toBeNull();
    expect(runCheck({ type: 'json' }, '{a:1}')).toBe('not valid JSON');
  });

  it('runSuite runs every case, collects all failures and the pass rate', async () => {
    const res = await runSuite(fakeSystem({ ...GOOD, 'give json': 'not json at all, and far too long' }), CASES);
    expect(res.passed).toBe(2);
    expect(res.failed).toBe(1);
    expect(res.passRate).toBeCloseTo(2 / 3);
    expect(res.results[1]).toMatchObject({ id: 'json', passed: false, failures: ['not valid JSON', 'longer than 20 chars'] });
  });

  it('a throwing system fails that case only', async () => {
    const res = await runSuite(fakeSystem({ 'capital of France?': 'Paris' }), CASES.slice(0, 2));
    expect(res.results[0]!.passed).toBe(true);
    expect(res.results[1]).toEqual({
      id: 'json', passed: false, output: '', failures: ['system error: no answer for give json'], error: 'no answer for give json',
    });
  });

  it('rejects duplicate ids, and an empty suite has pass rate 0', async () => {
    await expect(runSuite(fakeSystem(GOOD), [CASES[0]!, CASES[0]!])).rejects.toThrow(/duplicate/);
    expect(await runSuite(fakeSystem(GOOD), [])).toEqual({ results: [], passed: 0, failed: 0, passRate: 0 });
  });
});

describe('L2 · compare to a baseline', () => {
  it('toBaseline maps ids to pass/fail', async () => {
    const res = await runSuite(fakeSystem(GOOD), CASES);
    expect(toBaseline(res)).toEqual({ capital: true, json: true, polite: true });
  });

  it('finds regressions, fixes, new and removed cases', () => {
    const baseline = { a: true, b: false, c: true, gone: true };
    const c = compareToBaseline(baseline, suite({ a: false, b: true, c: true, fresh: false }));
    expect(c.regressions).toEqual(['a']);
    expect(c.fixes).toEqual(['b']);
    expect(c.newCases).toEqual(['fresh']);
    expect(c.removedCases).toEqual(['gone']);
    expect(c.baselinePassRate).toBeCloseTo(0.75);
    expect(c.currentPassRate).toBeCloseTo(0.5);
    expect(c.passRateDelta).toBeCloseTo(-0.25);
    expect(c.ok).toBe(false);
  });

  it('any regression fails the gate by default, even if the pass rate goes up', () => {
    const c = compareToBaseline({ a: true, b: false, d: false }, suite({ a: false, b: true, d: true }));
    expect(c.passRateDelta).toBeGreaterThan(0);
    expect(c.ok).toBe(false);
    expect(compareToBaseline({ a: true, b: false, d: false }, suite({ a: false, b: true, d: true }), { maxRegressions: 1 }).ok).toBe(true);
  });

  it('a pass-rate drop within the threshold is ok (default 5 points), beyond it is not', () => {
    const base: Record<string, boolean> = {};
    const cur: Record<string, boolean> = {};
    for (let i = 0; i < 20; i++) { base[`t${i}`] = true; cur[`t${i}`] = true; }
    cur.extra = false; // a new failing case: 20/21 ≈ 95.2%, a drop of ~4.8 points
    expect(compareToBaseline(base, suite(cur)).ok).toBe(true);
    expect(compareToBaseline(base, suite(cur), { maxPassRateDrop: 0.01 }).ok).toBe(false);
  });

  it('identical results are ok with nothing to report', () => {
    const c = compareToBaseline({ a: true, b: false }, suite({ a: true, b: false }));
    expect(c).toMatchObject({ regressions: [], fixes: [], newCases: [], removedCases: [], passRateDelta: 0, ok: true });
  });
});

describe('L3 · flaky detection and markdown report', () => {
  /** Passes 'sometimes' on every other call; 'always' always; 'never' never. */
  const flakySystem = (): System => {
    let calls = 0;
    return async (input) => {
      if (input === 'sometimes') return calls++ % 2 === 0 ? 'yes' : 'no';
      return input === 'always' ? 'yes' : 'no';
    };
  };
  const FLAKY_CASES: TestCase[] = ['always', 'sometimes', 'never'].map((id) => ({
    id, input: id, checks: [{ type: 'equals', value: 'yes' }],
  }));

  it('runRepeated classifies cases as pass, fail or flaky', async () => {
    const r = await runRepeated(flakySystem(), FLAKY_CASES, 3);
    expect(r.runs).toBe(3);
    expect(r.cases).toEqual([
      { id: 'always', passes: 3, runs: 3, status: 'pass' },
      { id: 'sometimes', passes: 2, runs: 3, status: 'flaky' },
      { id: 'never', passes: 0, runs: 3, status: 'fail' },
    ]);
    expect(r.flaky).toEqual(['sometimes']);
  });

  it('a single run can never be flaky, and runs must be >= 1', async () => {
    const r = await runRepeated(flakySystem(), FLAKY_CASES, 1);
    expect(r.flaky).toEqual([]);
    await expect(runRepeated(flakySystem(), FLAKY_CASES, 0)).rejects.toThrow(RangeError);
  });

  it('regressions on known-flaky cases are reported separately and do not fail the gate', () => {
    const c = compareToBaseline({ a: true, f: true }, suite({ a: true, f: false }), { flaky: ['f'], maxPassRateDrop: 1 });
    expect(c.regressions).toEqual([]);
    expect(c.flakyRegressions).toEqual(['f']);
    expect(c.ok).toBe(true);
  });

  it('renders a markdown report with status, pass rate, regressions, fixes, flaky and failures', async () => {
    const current = await runSuite(fakeSystem({ ...GOOD, 'capital of France?': 'Lyon' }), CASES);
    const comparison = compareToBaseline({ capital: true, json: false, polite: true }, current);
    const repeated = await runRepeated(flakySystem(), FLAKY_CASES, 3);
    const md = renderMarkdownReport({ current, comparison, repeated });
    expect(md.startsWith('# Eval report\n')).toBe(true);
    expect(md).toContain('**Status:** REGRESSED');
    expect(md).toContain('**Pass rate:** 66.7% (2/3), baseline 66.7%');
    expect(md).toContain('## Regressions\n- `capital`\n');
    expect(md).toContain('## Fixes\n- `json`\n');
    expect(md).toContain('## Flaky\n- `sometimes` passed 2/3 runs\n');
    expect(md).toContain('## Failures\n- `capital`: missing "Paris"\n');
  });

  it('a clean report shows _None_ and omits sections without input', async () => {
    const current = await runSuite(fakeSystem(GOOD), CASES);
    const md = renderMarkdownReport({ current });
    expect(md).toContain('**Pass rate:** 100.0% (3/3)\n');
    expect(md).toContain('## Failures\n_None_\n');
    expect(md).not.toContain('## Regressions');
    expect(md).not.toContain('## Flaky');
    expect(md).not.toContain('**Status:**');
  });
});
