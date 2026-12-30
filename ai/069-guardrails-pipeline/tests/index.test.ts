import { describe, it, expect, vi, afterEach } from 'vitest';
import { GuardrailsPipeline, type Check } from '../src/index';

const pass = (name: string, stage: Check['stage'] = 'input', extra: Partial<Check> = {}): Check => ({
  name, stage, run: () => ({ pass: true }), ...extra,
});
const fail = (name: string, reason: string, stage: Check['stage'] = 'input', extra: Partial<Check> = {}): Check => ({
  name, stage, run: () => ({ pass: false, reason }), ...extra,
});
const fixedClock = { now: () => 0 };

describe('L1 · input checks, then output checks', () => {
  it('runs input checks in order and reports each result', async () => {
    const order: string[] = [];
    const p = new GuardrailsPipeline(
      [
        { name: 'a', stage: 'input', run: () => (order.push('a'), { pass: true }) },
        { name: 'out', stage: 'output', run: () => (order.push('out'), { pass: true }) },
        { name: 'b', stage: 'input', run: async () => (order.push('b'), { pass: true }) },
      ],
      fixedClock,
    );
    const r = await p.runInput('hello');
    expect(order).toEqual(['a', 'b']);
    expect(r).toEqual({
      stage: 'input', allowed: true, blockedBy: null, warnings: [], totalMs: 0,
      results: [
        { name: 'a', status: 'pass', severity: 'block', durationMs: 0 },
        { name: 'b', status: 'pass', severity: 'block', durationMs: 0 },
      ],
    });
  });

  it('a failing check blocks and its reason is reported', async () => {
    const p = new GuardrailsPipeline([pass('len'), fail('pii', 'contains a phone number')], fixedClock);
    const r = await p.runInput('call me on 98765 43210');
    expect(r.allowed).toBe(false);
    expect(r.blockedBy).toBe('pii');
    expect(r.results[1]).toEqual({ name: 'pii', status: 'fail', severity: 'block', reason: 'contains a phone number', durationMs: 0 });
  });

  it('guard calls the LLM only when the input passes, then checks the output', async () => {
    const llm = vi.fn(async (q: string) => `answer to ${q}`);
    const ok = new GuardrailsPipeline([pass('in'), pass('out', 'output')], fixedClock);
    const r = await ok.guard('q1', llm);
    expect(r.status).toBe('ok');
    expect(r.output).toBe('answer to q1');
    expect(r.outputReport?.results.map((x) => x.name)).toEqual(['out']);

    const blockedIn = new GuardrailsPipeline([fail('in', 'bad')], fixedClock);
    llm.mockClear();
    const r2 = await blockedIn.guard('q2', llm);
    expect(r2).toMatchObject({ status: 'blocked-input', output: null, outputReport: null });
    expect(llm).not.toHaveBeenCalled();
  });

  it('guard withholds a blocked output', async () => {
    const p = new GuardrailsPipeline([fail('no-urls', 'link found', 'output')], fixedClock);
    const r = await p.guard('q', async () => 'see http://x.example');
    expect(r.status).toBe('blocked-output');
    expect(r.output).toBeNull();
    expect(r.outputReport?.blockedBy).toBe('no-urls');
  });

  it('passes the text to checks, propagates LLM errors, and rejects duplicate names', async () => {
    const seen: string[] = [];
    const p = new GuardrailsPipeline([{ name: 'spy', stage: 'output', run: (t) => (seen.push(t), { pass: true }) }]);
    await p.runOutput('the reply');
    expect(seen).toEqual(['the reply']);
    await expect(p.guard('q', async () => { throw new Error('llm down'); })).rejects.toThrow(/llm down/);
    expect(() => new GuardrailsPipeline([pass('x'), pass('x', 'output')])).toThrow(/duplicate/);
  });
});

describe('L2 · blocking vs warning, short-circuit, errors', () => {
  it('warn checks never block but are listed in warnings', async () => {
    const p = new GuardrailsPipeline([fail('tone', 'rude', 'input', { severity: 'warn' }), pass('pii')], fixedClock);
    const r = await p.runInput('x');
    expect(r.allowed).toBe(true);
    expect(r.warnings).toEqual(['tone']);
    expect(r.results.map((x) => x.status)).toEqual(['fail', 'pass']);
  });

  it('stops after the first blocking failure and marks the rest skipped', async () => {
    const later = vi.fn(() => ({ pass: true }));
    const p = new GuardrailsPipeline(
      [pass('a'), fail('b', 'no'), { name: 'c', stage: 'input', run: later }, fail('d', 'also no', 'input', { severity: 'warn' })],
      fixedClock,
    );
    const r = await p.runInput('x');
    expect(later).not.toHaveBeenCalled();
    expect(r.results.map((x) => [x.name, x.status])).toEqual([['a', 'pass'], ['b', 'fail'], ['c', 'skipped'], ['d', 'skipped']]);
    expect(r.blockedBy).toBe('b');
    expect(r.warnings).toEqual([]);
  });

  it('a warn failure does not short-circuit', async () => {
    const later = vi.fn(() => ({ pass: true }));
    const p = new GuardrailsPipeline([fail('w', 'meh', 'input', { severity: 'warn' }), { name: 'z', stage: 'input', run: later }], fixedClock);
    await p.runInput('x');
    expect(later).toHaveBeenCalledOnce();
  });

  it('a check that throws counts as a failure (fail closed), sync or async', async () => {
    const p = new GuardrailsPipeline(
      [
        { name: 'sync', stage: 'input', severity: 'warn', run: () => { throw new Error('regex blew up'); } },
        { name: 'async', stage: 'input', run: async () => { throw new Error('service 500'); } },
      ],
      fixedClock,
    );
    const r = await p.runInput('x');
    expect(r.results[0]).toMatchObject({ status: 'error', reason: 'regex blew up' });
    expect(r.results[1]).toMatchObject({ status: 'error', reason: 'service 500' });
    expect(r.warnings).toEqual(['sync']);
    expect(r.blockedBy).toBe('async');
  });
});

describe('L3 · async checks with timeouts and an aggregated report', () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  const slow = (name: string, ms: number, result = { pass: true }, extra: Partial<Check> = {}): Check => ({
    name, stage: 'input', run: () => new Promise((res) => setTimeout(() => res(result), ms)), ...extra,
  });

  it('times out slow checks, fails closed by default, and aborts their signal', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const hang: Check = { name: 'moderation-api', stage: 'input', timeoutMs: 200, run: (_t, ctx) => { signal = ctx.signal; return new Promise(() => {}); } };
    const p = new GuardrailsPipeline([hang]);
    const pending = p.runInput('x');
    await vi.advanceTimersByTimeAsync(200);
    const r = await pending;
    expect(r.results[0]).toMatchObject({ name: 'moderation-api', status: 'timeout', durationMs: 200 });
    expect(r.results[0]!.reason).toMatch(/timed out/);
    expect(r.blockedBy).toBe('moderation-api');
    expect(signal?.aborted).toBe(true);
  });

  it('onTimeout "pass" lets the request through with a warning', async () => {
    vi.useFakeTimers();
    const p = new GuardrailsPipeline([slow('toxicity', 5000, { pass: false }, { timeoutMs: 100, onTimeout: 'pass' })]);
    const pending = p.runInput('x');
    await vi.advanceTimersByTimeAsync(100);
    const r = await pending;
    expect(r.allowed).toBe(true);
    expect(r.results[0]!.status).toBe('timeout');
    expect(r.warnings).toEqual(['toxicity']);
  });

  it('uses defaultTimeoutMs when a check has no timeout', async () => {
    vi.useFakeTimers();
    const p = new GuardrailsPipeline([slow('a', 300)], { defaultTimeoutMs: 250 });
    const pending = p.runInput('x');
    await vi.advanceTimersByTimeAsync(300);
    expect((await pending).results[0]!.status).toBe('timeout');
    expect(() => new GuardrailsPipeline([], { defaultTimeoutMs: 0 })).toThrow(RangeError);
  });

  it('parallel mode runs checks together: total time is the slowest check, results stay in order', async () => {
    vi.useFakeTimers();
    const checks = [slow('a', 100), slow('b', 300, { pass: false }), slow('c', 200)];
    const seq = new GuardrailsPipeline(checks.map((c) => ({ ...c, severity: 'warn' as const })));
    const par = new GuardrailsPipeline(checks, { mode: 'parallel' });

    const p1 = seq.runInput('x');
    await vi.advanceTimersByTimeAsync(600);
    expect((await p1).totalMs).toBe(600);

    const p2 = par.runInput('x');
    await vi.advanceTimersByTimeAsync(300);
    const r = await p2;
    expect(r.totalMs).toBe(300);
    expect(r.results.map((x) => [x.name, x.status, x.durationMs])).toEqual([['a', 'pass', 100], ['b', 'fail', 300], ['c', 'pass', 200]]);
    expect(r.blockedBy).toBe('b');
  });

  it('a fast check result is not affected by its timer later', async () => {
    vi.useFakeTimers();
    const p = new GuardrailsPipeline([slow('quick', 10, { pass: true }, { timeoutMs: 50 })]);
    const pending = p.runInput('x');
    await vi.advanceTimersByTimeAsync(10);
    const r = await pending;
    await vi.advanceTimersByTimeAsync(100);
    expect(r.results[0]).toMatchObject({ status: 'pass', durationMs: 10 });
    expect(vi.getTimerCount()).toBe(0);
  });
});
