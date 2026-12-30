import { describe, it, expect } from 'vitest';
import { TimeMap } from '../src/index';

// Seeded random number generator (mulberry32), so every run sees the same inputs.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randInt = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

/** Brute-force reference: keeps a map of key -> (timestamp -> value) and scans. */
class BruteTimeMap {
  private data = new Map<string, Map<number, string>>();
  set(key: string, value: string, t: number) {
    if (!this.data.has(key)) this.data.set(key, new Map());
    this.data.get(key)!.set(t, value);
  }
  get(key: string, t: number): string {
    let best = -Infinity;
    let val = '';
    for (const [ts, v] of this.data.get(key) ?? []) if (ts <= t && ts > best) { best = ts; val = v; }
    return val;
  }
  history(key: string, from: number, to: number) {
    return [...(this.data.get(key) ?? [])]
      .filter(([ts]) => ts >= from && ts <= to)
      .sort((a, b) => a[0] - b[0])
      .map(([timestamp, value]) => ({ timestamp, value }));
  }
}

describe('L1 · set and get', () => {
  it('returns the latest value at or before the timestamp', () => {
    const s = new TimeMap();
    s.set('foo', 'bar', 1);
    expect(s.get('foo', 1)).toBe('bar');
    expect(s.get('foo', 3)).toBe('bar');
    s.set('foo', 'bar2', 4);
    expect(s.get('foo', 4)).toBe('bar2');
    expect(s.get('foo', 5)).toBe('bar2');
    expect(s.get('foo', 3)).toBe('bar');
  });

  it('returns an empty string before the first version and for unknown keys', () => {
    const s = new TimeMap();
    s.set('foo', 'bar', 5);
    expect(s.get('foo', 4)).toBe('');
    expect(s.get('foo', 0)).toBe('');
    expect(s.get('nope', 9)).toBe('');
  });

  it('keeps keys independent', () => {
    const s = new TimeMap();
    s.set('a', 'a1', 1);
    s.set('b', 'b2', 2);
    s.set('a', 'a3', 3);
    expect(s.get('a', 2)).toBe('a1');
    expect(s.get('b', 2)).toBe('b2');
    expect(s.get('b', 1)).toBe('');
    expect(s.get('a', 1_000_000_000)).toBe('a3');
  });

  it('stores empty-string values and large timestamps', () => {
    const s = new TimeMap();
    s.set('k', 'x', 1);
    s.set('k', '', 1_000_000_000);
    expect(s.get('k', 999_999_999)).toBe('x');
    expect(s.get('k', 1_000_000_000)).toBe('');
  });

  it('matches a brute-force store on random in-order workloads', () => {
    const r = rng(36);
    for (let round = 0; round < 50; round++) {
      const s = new TimeMap();
      const b = new BruteTimeMap();
      let t = 0;
      for (let op = 0; op < 60; op++) {
        const key = `k${randInt(r, 0, 3)}`;
        if (r() < 0.5) {
          t += randInt(r, 1, 5);
          const v = `v${op}`;
          s.set(key, v, t);
          b.set(key, v, t);
        } else {
          const q = randInt(r, 0, t + 3);
          expect(s.get(key, q)).toBe(b.get(key, q));
        }
      }
    }
  });
});

describe('L2 · O(log n) reads', () => {
  it('answers 100,000 gets over 100,000 versions quickly', () => {
    const s = new TimeMap();
    for (let i = 1; i <= 100_000; i++) s.set('hot', `v${i}`, i * 10);
    const start = performance.now();
    let hits = 0;
    for (let q = 0; q < 100_000; q++) {
      const t = 1_000_000 - ((q * 7919) % 1_000_000); // spread across the whole range
      if (s.get('hot', t) === `v${Math.floor(t / 10)}`) hits++;
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(hits).toBe(100_000);
  });

  it('gets between versions return the earlier one', () => {
    const s = new TimeMap();
    for (let i = 1; i <= 1000; i++) s.set('k', `v${i}`, i * 100);
    expect(s.get('k', 150)).toBe('v1');
    expect(s.get('k', 199)).toBe('v1');
    expect(s.get('k', 200)).toBe('v2');
    expect(s.get('k', 99)).toBe('');
    expect(s.get('k', 100_000)).toBe('v1000');
  });

  it('100,000 in-order sets are fast (append, not insert)', () => {
    const s = new TimeMap();
    const start = performance.now();
    for (let i = 1; i <= 100_000; i++) s.set(`k${i % 10}`, 'v', i);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(s.get('k3', 100_000)).toBe('v');
  });

  it('handles many keys with a few versions each', () => {
    const s = new TimeMap();
    for (let i = 1; i <= 30_000; i++) s.set(`user:${i % 3000}`, `n${i}`, i);
    expect(s.get('user:7', 6_000)).toBe('n3007');
    expect(s.get('user:7', 3_006)).toBe('n7');
    expect(s.get('user:0', 2_999)).toBe('');
  });
});

describe('L3 · out-of-order writes and history', () => {
  it('accepts late writes', () => {
    const s = new TimeMap();
    s.set('k', 'v10', 10);
    s.set('k', 'v5', 5);
    s.set('k', 'v7', 7);
    expect(s.get('k', 4)).toBe('');
    expect(s.get('k', 6)).toBe('v5');
    expect(s.get('k', 8)).toBe('v7');
    expect(s.get('k', 11)).toBe('v10');
  });

  it('overwrites a version with the same timestamp', () => {
    const s = new TimeMap();
    s.set('k', 'a', 5);
    s.set('k', 'b', 9);
    s.set('k', 'c', 5);
    s.set('k', 'd', 9);
    expect(s.get('k', 5)).toBe('c');
    expect(s.get('k', 9)).toBe('d');
    expect(s.history('k', 0, 100)).toEqual([
      { timestamp: 5, value: 'c' },
      { timestamp: 9, value: 'd' },
    ]);
  });

  it('history returns an inclusive, sorted range', () => {
    const s = new TimeMap();
    for (const t of [30, 10, 50, 20, 40]) s.set('k', `v${t}`, t);
    expect(s.history('k', 20, 40).map((v) => v.timestamp)).toEqual([20, 30, 40]);
    expect(s.history('k', 21, 39).map((v) => v.timestamp)).toEqual([30]);
    expect(s.history('k', 41, 49)).toEqual([]);
    expect(s.history('k', 50, 50)).toEqual([{ timestamp: 50, value: 'v50' }]);
    expect(s.history('missing', 0, 100)).toEqual([]);
  });

  it('history rejects a reversed range', () => {
    const s = new TimeMap();
    s.set('k', 'v', 1);
    expect(() => s.history('k', 10, 5)).toThrow(RangeError);
  });

  it('matches a brute-force store on random out-of-order workloads', () => {
    const r = rng(3600);
    for (let round = 0; round < 60; round++) {
      const s = new TimeMap();
      const b = new BruteTimeMap();
      for (let op = 0; op < 80; op++) {
        const key = `k${randInt(r, 0, 2)}`;
        const roll = r();
        if (roll < 0.45) {
          const t = randInt(r, 1, 40);
          s.set(key, `v${op}`, t);
          b.set(key, `v${op}`, t);
        } else if (roll < 0.85) {
          const q = randInt(r, 0, 42);
          expect(s.get(key, q)).toBe(b.get(key, q));
        } else {
          const from = randInt(r, 0, 40);
          const to = randInt(r, from, 42);
          expect(s.history(key, from, to)).toEqual(b.history(key, from, to));
        }
      }
    }
  });
});
