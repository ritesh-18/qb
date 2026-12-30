import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createLogger, runWithContext, getContext, BatchTransport, REDACTED, type Level } from '../src/index';

function capture() {
  const lines: string[] = [];
  return { lines, sink: (l: string) => lines.push(l), records: () => lines.map((l) => JSON.parse(l)) };
}

describe('L1 · levels and JSON output', () => {
  it('writes one JSON line with level, time, msg and fields', () => {
    const out = capture();
    const log = createLogger({ sink: out.sink, now: () => 1700000000000 });
    log.info('order placed', { orderId: 'o-1', amount: 499 });
    expect(out.lines).toHaveLength(1);
    expect(out.records()[0]).toEqual({ level: 'info', time: 1700000000000, msg: 'order placed', orderId: 'o-1', amount: 499 });
  });

  it('drops records below the level (default info)', () => {
    const out = capture();
    const log = createLogger({ sink: out.sink, now: () => 0 });
    log.debug('noisy');
    log.info('a');
    log.warn('b');
    log.error('c');
    expect(out.records().map((r) => r.level)).toEqual(['info', 'warn', 'error']);
  });

  it('setLevel and isLevelEnabled', () => {
    const out = capture();
    const log = createLogger({ sink: out.sink, level: 'error', now: () => 0 });
    expect(log.isLevelEnabled('warn')).toBe(false);
    log.setLevel('debug');
    expect(log.isLevelEnabled('debug')).toBe(true);
    log.debug('now visible');
    expect(out.lines).toHaveLength(1);
    expect(() => log.setLevel('verbose' as Level)).toThrow(RangeError);
    expect(() => createLogger({ sink: out.sink, level: 'loud' as Level })).toThrow(RangeError);
  });

  it('fields cannot overwrite level, time or msg', () => {
    const out = capture();
    const log = createLogger({ sink: out.sink, now: () => 5 });
    log.warn('real', { level: 'debug', msg: 'fake', time: 0, user: 'u1' });
    expect(out.records()[0]).toEqual({ level: 'warn', time: 5, msg: 'real', user: 'u1' });
  });

  it('serialises Error fields with name and message', () => {
    const out = capture();
    const log = createLogger({ sink: out.sink, now: () => 0 });
    log.error('payment failed', { err: new TypeError('card declined') });
    expect(out.records()[0].err).toMatchObject({ name: 'TypeError', message: 'card declined' });
  });
});

describe('L2 · child loggers and redaction', () => {
  it('child loggers add bound context, and call fields win', () => {
    const out = capture();
    const root = createLogger({ sink: out.sink, now: () => 0 });
    const reqLog = root.child({ service: 'checkout', requestId: 'r-1' });
    const deeper = reqLog.child({ step: 'charge' });
    deeper.info('charging', { requestId: 'override' });
    root.info('plain');
    expect(out.records()).toEqual([
      { level: 'info', time: 0, msg: 'charging', service: 'checkout', requestId: 'override', step: 'charge' },
      { level: 'info', time: 0, msg: 'plain' },
    ]);
  });

  it('children share the level of their root', () => {
    const out = capture();
    const root = createLogger({ sink: out.sink, now: () => 0 });
    const child = root.child({ c: 1 });
    child.debug('hidden');
    root.setLevel('debug');
    child.debug('shown');
    expect(out.records().map((r) => r.msg)).toEqual(['shown']);
  });

  it('redacts keys at any depth, case-insensitively, without mutating input', () => {
    const out = capture();
    const log = createLogger({ sink: out.sink, now: () => 0, redact: ['password', 'authorization'] });
    const fields = { user: { name: 'asha', Password: 'p@ss' }, headers: { Authorization: 'Bearer x' }, list: [{ password: 'y' }] };
    log.info('login', fields);
    expect(out.records()[0]).toMatchObject({
      user: { name: 'asha', Password: REDACTED },
      headers: { Authorization: REDACTED },
      list: [{ password: REDACTED }],
    });
    expect(fields.user.Password).toBe('p@ss');
  });

  it('redaction also applies to child bindings', () => {
    const out = capture();
    const log = createLogger({ sink: out.sink, now: () => 0, redact: ['token'] }).child({ token: 'abc' });
    log.info('x');
    expect(out.records()[0].token).toBe(REDACTED);
  });

  it('circular references do not crash the logger', () => {
    const out = capture();
    const log = createLogger({ sink: out.sink, now: () => 0 });
    const a: Record<string, unknown> = { name: 'a' };
    a.self = a;
    const shared = { v: 1 };
    log.info('cycle', { a, x: shared, y: shared });
    const rec = out.records()[0];
    expect(rec.a).toEqual({ name: 'a', self: '[Circular]' });
    expect(rec.y).toEqual({ v: 1 }); // a shared object is not a cycle
  });
});

describe('L3 · sampling, batching, correlation ids', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('samples debug/info but always keeps warn and error', () => {
    const out = capture();
    const values = [0.1, 0.9, 0.4, 0.6];
    let i = 0;
    const log = createLogger({ sink: out.sink, now: () => 0, level: 'debug', sampleRate: 0.5, random: () => values[i++ % 4]! });
    log.info('1'); // 0.1 kept
    log.info('2'); // 0.9 dropped
    log.debug('3'); // 0.4 kept
    log.debug('4'); // 0.6 dropped
    log.warn('5');
    log.error('6');
    expect(out.records().map((r) => r.msg)).toEqual(['1', '3', '5', '6']);
    expect(() => createLogger({ sink: out.sink, sampleRate: 1.5 })).toThrow(RangeError);
  });

  it('batches lines and flushes on size', async () => {
    const write = vi.fn(async (_lines: string[]) => {});
    const t = new BatchTransport({ write, maxBatch: 3, flushIntervalMs: 1000 });
    t.sink('a');
    t.sink('b');
    expect(write).not.toHaveBeenCalled();
    t.sink('c');
    expect(write).toHaveBeenCalledWith(['a', 'b', 'c']);
    await t.flush();
    expect(t.stats()).toEqual({ written: 3, failed: 0, dropped: 0 });
  });

  it('flushes on the interval timer', async () => {
    const write = vi.fn(async (_lines: string[]) => {});
    const t = new BatchTransport({ write, maxBatch: 100, flushIntervalMs: 500 });
    t.sink('x');
    await vi.advanceTimersByTimeAsync(499);
    expect(write).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(write).toHaveBeenCalledWith(['x']);
  });

  it('flush waits for in-flight writes; close drops later lines; failures are reported', async () => {
    let release!: () => void;
    const write = vi.fn(
      (lines: string[]) =>
        new Promise<void>((resolve, reject) => {
          if (lines.includes('bad')) reject(new Error('disk full'));
          else release = resolve;
        }),
    );
    const onError = vi.fn();
    const t = new BatchTransport({ write, maxBatch: 2, onError });
    t.sink('a');
    t.sink('b'); // write starts, stays pending
    let flushed = false;
    const f = t.flush().then(() => {
      flushed = true;
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(flushed).toBe(false);
    release();
    await f;
    expect(flushed).toBe(true);

    t.sink('bad');
    await t.close();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: 'disk full' }), ['bad']);
    t.sink('late');
    expect(t.stats()).toEqual({ written: 2, failed: 1, dropped: 1 });
  });

  it('propagates correlation ids through async code with AsyncLocalStorage', async () => {
    vi.useRealTimers();
    const out = capture();
    const log = createLogger({ sink: out.sink, now: () => 0 });
    const handle = (id: string, delay: number) =>
      runWithContext({ correlationId: id }, async () => {
        await new Promise((r) => setTimeout(r, delay));
        log.info('done');
      });
    await Promise.all([handle('req-A', 3), handle('req-B', 1)]);
    expect(out.records()).toEqual([
      { level: 'info', time: 0, msg: 'done', correlationId: 'req-B' },
      { level: 'info', time: 0, msg: 'done', correlationId: 'req-A' },
    ]);
  });

  it('nested contexts merge; precedence is bindings < context < fields', () => {
    const out = capture();
    const log = createLogger({ sink: out.sink, now: () => 0 }).child({ who: 'binding', svc: 'api' });
    runWithContext({ correlationId: 'c1', who: 'context' }, () => {
      runWithContext({ userId: 'u9' }, () => {
        expect(getContext()).toEqual({ correlationId: 'c1', who: 'context', userId: 'u9' });
        log.info('hi', { userId: 'field' });
      });
    });
    expect(getContext()).toEqual({});
    expect(out.records()[0]).toEqual({ level: 'info', time: 0, msg: 'hi', who: 'context', svc: 'api', correlationId: 'c1', userId: 'field' });
  });
});
