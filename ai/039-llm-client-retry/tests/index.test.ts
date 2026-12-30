import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  ResilientLlmClient,
  HttpError,
  TimeoutError,
  LlmUnavailableError,
  isRetryable,
  type Provider,
} from '../src/index';

/** A provider that plays back outcomes in order; the last one repeats. */
function scripted(name: string, outcomes: Array<string | Error>) {
  let i = 0;
  const call = vi.fn(async (_prompt: string, _signal: AbortSignal) => {
    const o = outcomes[Math.min(i++, outcomes.length - 1)]!;
    if (o instanceof Error) throw o;
    return o;
  });
  return { name, call } satisfies Provider;
}
const hanging = (signals: AbortSignal[]) => (_p: string, s: AbortSignal) => {
  signals.push(s);
  return new Promise<string>(() => {});
};
const random = () => 0.5;

afterEach(() => { vi.useRealTimers(); });

describe('L1 · retry with exponential backoff', () => {
  it('isRetryable: 408, 429 and 5xx yes; other 4xx and plain errors no', () => {
    expect([408, 429, 500, 503].map((s) => isRetryable(new HttpError(s)))).toEqual([true, true, true, true]);
    expect([400, 401, 404].map((s) => isRetryable(new HttpError(s)))).toEqual([false, false, false]);
    expect(isRetryable(new TimeoutError(10))).toBe(true);
    expect(isRetryable(new TypeError('bug'))).toBe(false);
  });

  it('backoffDelay doubles per attempt with equal jitter and a cap', () => {
    const c = new ResilientLlmClient({ providers: [scripted('a', ['x'])], sleep: async () => {}, random, maxDelayMs: 250 });
    expect([0, 1, 5].map((a) => c.backoffDelay(a))).toEqual([75, 150, 187]);
    const lo = new ResilientLlmClient({ providers: [scripted('a', ['x'])], sleep: async () => {}, random: () => 0 });
    expect(lo.backoffDelay(2)).toBe(200);
  });

  it('retries 429 and 5xx, then succeeds', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const a = scripted('a', [new HttpError(429), new HttpError(503), 'hello']);
    const c = new ResilientLlmClient({ providers: [a], sleep, random });
    expect(await c.complete('hi')).toEqual({ text: 'hello', provider: 'a', attempts: 3 });
    expect(sleep.mock.calls.map((x) => x[0])).toEqual([75, 150]);
  });

  it('a non-retryable error is thrown at once, unchanged', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const a = scripted('a', [new HttpError(400, 'bad request')]);
    const c = new ResilientLlmClient({ providers: [a], sleep, random });
    await expect(c.complete('hi')).rejects.toMatchObject({ status: 400 });
    expect(a.call).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('gives up after maxRetries with LlmUnavailableError holding every error', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const a = scripted('a', [new HttpError(500)]);
    const c = new ResilientLlmClient({ providers: [a], sleep, random, maxRetries: 2 });
    const err = await c.complete('hi').catch((e) => e);
    expect(err).toBeInstanceOf(LlmUnavailableError);
    expect(err.errors).toHaveLength(3);
    expect(a.call).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2); // no sleep after the final attempt
  });

  it('needs at least one provider', () => {
    expect(() => new ResilientLlmClient({ providers: [], sleep: async () => {} })).toThrow(RangeError);
  });
});

describe('L2 · retry-after and timeouts', () => {
  it('waits exactly retry-after instead of the backoff', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const a = scripted('a', [new HttpError(429, 'slow down', 2000), 'ok']);
    const c = new ResilientLlmClient({ providers: [a], sleep, random });
    await c.complete('hi');
    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it('a retry-after above maxRetryAfterMs is not waited for', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const a = scripted('a', [new HttpError(429, 'quota', 120_000), 'ok']);
    const c = new ResilientLlmClient({ providers: [a], sleep, random, maxRetryAfterMs: 60_000 });
    await expect(c.complete('hi')).rejects.toBeInstanceOf(LlmUnavailableError);
    expect(sleep).not.toHaveBeenCalled();
    expect(a.call).toHaveBeenCalledTimes(1);
  });

  it('a slow attempt times out, its signal is aborted, and the error is a TimeoutError', async () => {
    vi.useFakeTimers();
    const signals: AbortSignal[] = [];
    const c = new ResilientLlmClient({ providers: [{ name: 'a', call: hanging(signals) }], sleep: async () => {}, timeoutMs: 1000, maxRetries: 0 });
    const result = c.complete('hi').catch((e) => e);
    await vi.advanceTimersByTimeAsync(999);
    expect(signals[0]!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const err = await result;
    expect(err).toBeInstanceOf(LlmUnavailableError);
    expect(err.errors[0]).toBeInstanceOf(TimeoutError);
    expect(signals[0]!.aborted).toBe(true);
  });

  it('a timed-out attempt is retried', async () => {
    vi.useFakeTimers();
    let n = 0;
    const call = (_p: string, _s: AbortSignal) => (n++ === 0 ? new Promise<string>(() => {}) : Promise.resolve('second time'));
    const c = new ResilientLlmClient({ providers: [{ name: 'a', call }], sleep: async () => {}, timeoutMs: 500 });
    const p = c.complete('hi');
    await vi.advanceTimersByTimeAsync(500);
    expect(await p).toEqual({ text: 'second time', provider: 'a', attempts: 2 });
  });

  it('a fast response clears its timer', async () => {
    vi.useFakeTimers();
    const c = new ResilientLlmClient({ providers: [scripted('a', ['fast'])], sleep: async () => {}, timeoutMs: 1000 });
    await c.complete('hi');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('L3 · fallback chain and circuit breaker', () => {
  it('falls back to the next provider when one is exhausted', async () => {
    const a = scripted('a', [new HttpError(503)]);
    const b = scripted('b', ['from b']);
    const c = new ResilientLlmClient({ providers: [a, b], sleep: async () => {}, random, maxRetries: 1 });
    expect(await c.complete('hi')).toEqual({ text: 'from b', provider: 'b', attempts: 3 });
  });

  it('does not fall back on a non-retryable error', async () => {
    const a = scripted('a', [new HttpError(400)]);
    const b = scripted('b', ['from b']);
    const c = new ResilientLlmClient({ providers: [a, b], sleep: async () => {}, random });
    await expect(c.complete('hi')).rejects.toBeInstanceOf(HttpError);
    expect(b.call).not.toHaveBeenCalled();
  });

  it('the breaker opens after failureThreshold failures and skips the provider', async () => {
    let clock = 0;
    const a = scripted('a', [new HttpError(500)]);
    const b = scripted('b', ['from b']);
    const c = new ResilientLlmClient({
      providers: [a, b], sleep: async () => {}, random, maxRetries: 5,
      now: () => clock, breaker: { failureThreshold: 2, cooldownMs: 10_000 },
    });
    expect((await c.complete('1')).provider).toBe('b');
    expect(a.call).toHaveBeenCalledTimes(2);
    expect(c.breakerState('a')).toBe('open');
    clock = 5000;
    await c.complete('2');
    expect(a.call).toHaveBeenCalledTimes(2); // skipped while open
    expect(c.breakerState('b')).toBe('closed');
  });

  it('after the cooldown one trial call is allowed; success closes the breaker', async () => {
    let clock = 0;
    const a = scripted('a', [new HttpError(500), new HttpError(500), 'a is back']);
    const b = scripted('b', ['from b']);
    const c = new ResilientLlmClient({
      providers: [a, b], sleep: async () => {}, random, now: () => clock,
      breaker: { failureThreshold: 2, cooldownMs: 10_000 },
    });
    await c.complete('1');
    clock = 10_000;
    expect(c.breakerState('a')).toBe('half-open');
    expect(await c.complete('2')).toMatchObject({ text: 'a is back', provider: 'a' });
    expect(c.breakerState('a')).toBe('closed');
  });

  it('a failed trial call re-opens the breaker straight away', async () => {
    let clock = 0;
    const a = scripted('a', [new HttpError(500)]);
    const b = scripted('b', ['from b']);
    const c = new ResilientLlmClient({
      providers: [a, b], sleep: async () => {}, random, now: () => clock,
      breaker: { failureThreshold: 2, cooldownMs: 10_000 },
    });
    await c.complete('1');
    clock = 10_000;
    await c.complete('2');
    expect(a.call).toHaveBeenCalledTimes(3); // exactly one trial
    clock = 19_999;
    expect(c.breakerState('a')).toBe('open'); // cooldown restarted at 10_000
  });

  it('when every breaker is open, the error says so', async () => {
    let clock = 0;
    const a = scripted('a', [new HttpError(500)]);
    const c = new ResilientLlmClient({
      providers: [a], sleep: async () => {}, random, now: () => clock,
      breaker: { failureThreshold: 1, cooldownMs: 1000 },
    });
    await expect(c.complete('1')).rejects.toBeInstanceOf(LlmUnavailableError);
    const err = await c.complete('2').catch((e) => e);
    expect(err.errors[0].message).toMatch(/circuit open/);
    expect(a.call).toHaveBeenCalledTimes(1);
  });
});
