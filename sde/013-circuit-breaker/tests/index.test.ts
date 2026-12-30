import { describe, it, expect, vi } from 'vitest';
import { CircuitBreaker, CircuitOpenError } from '../src/index';

const ok = () => Promise.resolve('ok');
const boom = () => Promise.reject(new Error('boom'));

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function failTimes(cb: CircuitBreaker, n: number) {
  for (let i = 0; i < n; i++) await cb.execute(boom).catch(() => {});
}

describe('L1 · closed and open', () => {
  it('starts closed and passes results and errors through', async () => {
    const cb = new CircuitBreaker({ failureThreshold: 3 });
    expect(cb.state).toBe('closed');
    await expect(cb.execute(ok)).resolves.toBe('ok');
    await expect(cb.execute(boom)).rejects.toThrow('boom');
    expect(cb.state).toBe('closed');
  });

  it('opens after N consecutive failures', async () => {
    const cb = new CircuitBreaker({ failureThreshold: 3 });
    await failTimes(cb, 3);
    expect(cb.state).toBe('open');
  });

  it('a success resets the consecutive failure count', async () => {
    const cb = new CircuitBreaker({ failureThreshold: 3 });
    await failTimes(cb, 2);
    await cb.execute(ok);
    await failTimes(cb, 2);
    expect(cb.state).toBe('closed');
  });

  it('fails fast with CircuitOpenError and does not call fn when open', async () => {
    const cb = new CircuitBreaker({ failureThreshold: 1 });
    await failTimes(cb, 1);
    const fn = vi.fn(ok);
    await expect(cb.execute(fn)).rejects.toThrow(CircuitOpenError);
    expect(fn).not.toHaveBeenCalled();
  });

  it('rejects an invalid failureThreshold', () => {
    expect(() => new CircuitBreaker({ failureThreshold: 0 })).toThrow(RangeError);
    expect(() => new CircuitBreaker({ failureThreshold: 2.5 })).toThrow(RangeError);
  });
});

describe('L2 · half-open after cooldown', () => {
  it('stays open until the cooldown passes, then becomes half-open', async () => {
    const clock = fakeClock();
    const cb = new CircuitBreaker({ failureThreshold: 1, cooldownMs: 1000, now: clock.now });
    await failTimes(cb, 1);
    clock.advance(999);
    expect(cb.state).toBe('open');
    clock.advance(1);
    expect(cb.state).toBe('half-open');
  });

  it('a successful trial call closes the circuit', async () => {
    const clock = fakeClock();
    const cb = new CircuitBreaker({ failureThreshold: 1, cooldownMs: 100, now: clock.now });
    await failTimes(cb, 1);
    clock.advance(100);
    await expect(cb.execute(ok)).resolves.toBe('ok');
    expect(cb.state).toBe('closed');
  });

  it('a failed trial call reopens it and restarts the cooldown', async () => {
    const clock = fakeClock();
    const cb = new CircuitBreaker({ failureThreshold: 1, cooldownMs: 100, now: clock.now });
    await failTimes(cb, 1);
    clock.advance(150);
    await expect(cb.execute(boom)).rejects.toThrow('boom');
    expect(cb.state).toBe('open');
    clock.advance(99);
    expect(cb.state).toBe('open');
    clock.advance(1);
    expect(cb.state).toBe('half-open');
  });

  it('allows only halfOpenMaxCalls trial calls at once', async () => {
    const clock = fakeClock();
    const cb = new CircuitBreaker({ failureThreshold: 1, cooldownMs: 10, halfOpenMaxCalls: 2, now: clock.now });
    await failTimes(cb, 1);
    clock.advance(10);
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const p1 = cb.execute(() => d1.promise);
    const p2 = cb.execute(() => d2.promise);
    await expect(cb.execute(ok)).rejects.toThrow(CircuitOpenError);
    d1.resolve('a');
    await p1;
    expect(cb.state).toBe('half-open'); // needs both trials to succeed
    d2.resolve('b');
    await p2;
    expect(cb.state).toBe('closed');
  });

  it('with no cooldownMs the circuit stays open', async () => {
    const clock = fakeClock();
    const cb = new CircuitBreaker({ failureThreshold: 1, now: clock.now });
    await failTimes(cb, 1);
    clock.advance(1e9);
    expect(cb.state).toBe('open');
  });
});

describe('L3 · failure rate window and events', () => {
  it('opens when the failure rate reaches the threshold with enough calls', async () => {
    const clock = fakeClock();
    const cb = new CircuitBreaker({
      failureThreshold: 100,
      failureRateThreshold: 0.5,
      minimumCalls: 4,
      windowMs: 10_000,
      now: clock.now,
    });
    await cb.execute(ok);
    await failTimes(cb, 1);
    await cb.execute(ok);
    expect(cb.state).toBe('closed'); // only 3 calls, below minimumCalls
    await failTimes(cb, 1); // 2 of 4 failed = 50%
    expect(cb.state).toBe('open');
  });

  it('does not open below the minimum number of calls, even at 100% failures', async () => {
    const clock = fakeClock();
    const cb = new CircuitBreaker({ failureThreshold: 100, failureRateThreshold: 0.5, minimumCalls: 5, now: clock.now });
    await failTimes(cb, 4);
    expect(cb.state).toBe('closed');
  });

  it('forgets outcomes older than windowMs', async () => {
    const clock = fakeClock();
    const cb = new CircuitBreaker({
      failureThreshold: 100,
      failureRateThreshold: 0.5,
      minimumCalls: 4,
      windowMs: 1000,
      now: clock.now,
    });
    await failTimes(cb, 3);
    clock.advance(1000); // the three failures fall out of the window
    await cb.execute(ok);
    await cb.execute(ok);
    await cb.execute(ok);
    await failTimes(cb, 1); // 1 of 4 = 25%
    expect(cb.state).toBe('closed');
  });

  it('emits every state change in order', async () => {
    const clock = fakeClock();
    const onStateChange = vi.fn();
    const cb = new CircuitBreaker({ failureThreshold: 1, cooldownMs: 50, now: clock.now, onStateChange });
    await failTimes(cb, 1);
    clock.advance(50);
    await cb.execute(ok);
    expect(onStateChange.mock.calls).toEqual([
      ['closed', 'open'],
      ['open', 'half-open'],
      ['half-open', 'closed'],
    ]);
  });

  it('rejects a failureRateThreshold outside (0, 1]', () => {
    expect(() => new CircuitBreaker({ failureRateThreshold: 0 })).toThrow(RangeError);
    expect(() => new CircuitBreaker({ failureRateThreshold: 1.5 })).toThrow(RangeError);
  });
});
