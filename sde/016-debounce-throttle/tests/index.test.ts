import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { debounce, throttle } from '../src/index';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});
afterEach(() => {
  vi.useRealTimers();
});

/** Records (time, arg) for every real call. */
function recorder() {
  const calls: Array<[number, string]> = [];
  const fn = vi.fn((x: string) => {
    calls.push([Date.now(), x]);
    return x.toUpperCase();
  });
  return { fn, calls };
}

describe('L1 · debounce (trailing)', () => {
  it('calls fn once, after the wait, with the last arguments', () => {
    const { fn, calls } = recorder();
    const d = debounce(fn, 100);
    d('a');
    d('b');
    d('c');
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(calls).toEqual([[100, 'c']]);
  });

  it('every call restarts the wait', () => {
    const { fn, calls } = recorder();
    const d = debounce(fn, 100);
    d('a');
    vi.advanceTimersByTime(50);
    d('b');
    vi.advanceTimersByTime(50);
    d('c');
    vi.advanceTimersByTime(99);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(calls).toEqual([[200, 'c']]);
  });

  it('separate bursts give separate calls', () => {
    const { fn, calls } = recorder();
    const d = debounce(fn, 100);
    d('a');
    vi.advanceTimersByTime(150);
    d('b');
    vi.advanceTimersByTime(150);
    expect(calls).toEqual([
      [100, 'a'],
      [250, 'b'],
    ]);
  });

  it('never calls fn if never invoked, and rejects a negative wait', () => {
    const { fn } = recorder();
    debounce(fn, 100);
    vi.advanceTimersByTime(1000);
    expect(fn).not.toHaveBeenCalled();
    expect(() => debounce(fn, -1)).toThrow(RangeError);
  });
});

describe('L2 · leading, trailing, cancel, flush', () => {
  it('leading: calls at once, and a single call is not repeated at the end', () => {
    const { fn, calls } = recorder();
    const d = debounce(fn, 100, { leading: true });
    d('a');
    expect(calls).toEqual([[0, 'a']]);
    vi.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('leading + trailing: first and last call of a burst', () => {
    const { fn, calls } = recorder();
    const d = debounce(fn, 100, { leading: true, trailing: true });
    d('a');
    vi.advanceTimersByTime(30);
    d('b');
    vi.advanceTimersByTime(30);
    d('c');
    vi.advanceTimersByTime(100);
    expect(calls).toEqual([
      [0, 'a'],
      [160, 'c'],
    ]);
  });

  it('leading only: one call per burst, a new burst fires again', () => {
    const { fn, calls } = recorder();
    const d = debounce(fn, 100, { leading: true, trailing: false });
    d('a');
    d('b');
    vi.advanceTimersByTime(100);
    d('c');
    vi.advanceTimersByTime(100);
    expect(calls).toEqual([
      [0, 'a'],
      [100, 'c'],
    ]);
  });

  it('cancel drops the pending call', () => {
    const { fn } = recorder();
    const d = debounce(fn, 100);
    d('a');
    expect(d.pending()).toBe(true);
    d.cancel();
    expect(d.pending()).toBe(false);
    vi.advanceTimersByTime(200);
    expect(fn).not.toHaveBeenCalled();
  });

  it('flush runs the pending call now and returns its result', () => {
    const { fn, calls } = recorder();
    const d = debounce(fn, 100);
    d('a');
    d('b');
    vi.advanceTimersByTime(10);
    expect(d.flush()).toBe('B');
    expect(calls).toEqual([[10, 'b']]);
    vi.advanceTimersByTime(200);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(d.flush()).toBe('B'); // nothing pending: returns the last result
  });
});

describe('L3 · maxWait, throttle and return values', () => {
  it('maxWait forces a call during a never-ending burst', () => {
    const { fn, calls } = recorder();
    const d = debounce(fn, 100, { maxWait: 200 });
    for (let t = 0; t <= 450; t += 50) {
      d(`t${t}`);
      vi.advanceTimersByTime(50);
    }
    // calls at 0..450 every 50ms; forced at 200 and 400, then trailing at 550
    vi.advanceTimersByTime(100);
    expect(calls).toEqual([
      [200, 't150'],
      [400, 't350'],
      [550, 't450'],
    ]);
  });

  it('throttle: leading call, then one trailing call with the latest args', () => {
    const { fn, calls } = recorder();
    const t = throttle(fn, 100);
    t('a');
    vi.advanceTimersByTime(20);
    t('b');
    vi.advanceTimersByTime(20);
    t('c');
    vi.advanceTimersByTime(200);
    expect(calls).toEqual([
      [0, 'a'],
      [100, 'c'],
    ]);
  });

  it('throttle keeps calls at least waitMs apart under constant load', () => {
    const { fn, calls } = recorder();
    const t = throttle(fn, 100);
    for (let i = 0; i < 30; i++) {
      t(`x${i}`);
      vi.advanceTimersByTime(10);
    }
    vi.advanceTimersByTime(300);
    const times = calls.map((c) => c[0]);
    expect(times).toEqual([0, 100, 200, 300]);
    for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(100);
  });

  it('throttle with leading: false waits for the end of the window', () => {
    const { fn, calls } = recorder();
    const t = throttle(fn, 100, { leading: false });
    t('a');
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(calls).toEqual([[100, 'a']]);
    expect(() => throttle(fn, 100, { leading: false, trailing: false })).toThrow(RangeError);
  });

  it('each call returns the result of the most recent real call', () => {
    const { fn } = recorder();
    const d = debounce(fn, 100, { leading: true });
    expect(d('a')).toBe('A');
    expect(d('b')).toBe('A'); // b has not run yet
    vi.advanceTimersByTime(100);
    expect(d('c')).toBe('C'); // new burst, leading call runs
    const t = throttle(fn, 100);
    expect(t('x')).toBe('X');
  });

  it('rejects maxWait smaller than waitMs', () => {
    const { fn } = recorder();
    expect(() => debounce(fn, 100, { maxWait: 50 })).toThrow(RangeError);
  });
});
