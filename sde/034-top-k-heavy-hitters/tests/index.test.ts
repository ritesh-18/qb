import { describe, it, expect } from 'vitest';
import { HeavyHitters, CountMinSketch, SlidingTopK } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

describe('L1 · exact top-k with a hash map and a heap', () => {
  it('counts items and returns the k most frequent, highest first', () => {
    const hh = new HeavyHitters();
    for (const w of 'a b a c a b d'.split(' ')) hh.add(w);
    expect(hh.topK(2)).toEqual([
      { item: 'a', count: 3 },
      { item: 'b', count: 2 },
    ]);
    expect(hh.count('a')).toBe(3);
    expect(hh.count('zzz')).toBe(0);
  });

  it('breaks ties by item name, ascending', () => {
    const hh = new HeavyHitters();
    for (const w of ['pear', 'apple', 'fig', 'fig', 'apple', 'pear']) hh.add(w);
    expect(hh.topK(2).map((x) => x.item)).toEqual(['apple', 'fig']);
  });

  it('supports add with a count, k larger than the number of items, and k = 0', () => {
    const hh = new HeavyHitters();
    hh.add('x', 5);
    hh.add('y', 2);
    hh.add('x');
    expect(hh.topK(10)).toEqual([{ item: 'x', count: 6 }, { item: 'y', count: 2 }]);
    expect(hh.topK(0)).toEqual([]);
    expect(new HeavyHitters().topK(3)).toEqual([]);
  });

  it('rejects invalid counts and k', () => {
    const hh = new HeavyHitters();
    expect(() => hh.add('x', 0)).toThrow(RangeError);
    expect(() => hh.add('x', 1.5)).toThrow(RangeError);
    expect(() => hh.topK(-1)).toThrow(RangeError);
  });

  it('matches a full sort on a larger random stream', () => {
    const hh = new HeavyHitters();
    const truth = new Map<string, number>();
    let seed = 42;
    for (let i = 0; i < 20_000; i++) {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      const item = `k${Math.floor(Math.sqrt(seed % 1_000_000))}`; // skewed
      hh.add(item);
      truth.set(item, (truth.get(item) ?? 0) + 1);
    }
    const expected = [...truth]
      .map(([item, count]) => ({ item, count }))
      .sort((a, b) => b.count - a.count || (a.item < b.item ? -1 : 1))
      .slice(0, 15);
    expect(hh.topK(15)).toEqual(expected);
  });
});

describe('L2 · count-min sketch', () => {
  it('is exact when there are no collisions to speak of', () => {
    const cms = new CountMinSketch({ width: 1000, depth: 5 });
    cms.add('a', 3);
    cms.add('b');
    expect(cms.estimate('a')).toBe(3);
    expect(cms.estimate('b')).toBe(1);
    expect(cms.estimate('never')).toBe(0);
    expect(cms.totalCount).toBe(4);
  });

  it('never underestimates, even when the table is tiny', () => {
    const cms = new CountMinSketch({ width: 8, depth: 3 });
    const truth = new Map<string, number>();
    for (let i = 0; i < 500; i++) {
      const item = `u${i % 37}`;
      cms.add(item);
      truth.set(item, (truth.get(item) ?? 0) + 1);
    }
    for (const [item, count] of truth) expect(cms.estimate(item)).toBeGreaterThanOrEqual(count);
  });

  it('stays within the error bound for heavy items with a sensible size', () => {
    const cms = CountMinSketch.fromError(0.01, 0.01);
    for (let i = 0; i < 10_000; i++) cms.add(`noise${i}`);
    cms.add('hot', 2000);
    const bound = 0.01 * cms.totalCount;
    expect(cms.estimate('hot')).toBeGreaterThanOrEqual(2000);
    expect(cms.estimate('hot')).toBeLessThanOrEqual(2000 + bound);
  });

  it('fromError picks width = ceil(e/eps) and depth = ceil(ln(1/delta))', () => {
    const cms = CountMinSketch.fromError(0.001, 0.01);
    expect(cms.width).toBe(2719);
    expect(cms.depth).toBe(5);
    expect(() => CountMinSketch.fromError(0, 0.1)).toThrow(RangeError);
    expect(() => new CountMinSketch({ width: 0, depth: 2 })).toThrow(RangeError);
  });

  it('merges sketches of the same size, and refuses different sizes', () => {
    const a = new CountMinSketch({ width: 100, depth: 4 });
    const b = new CountMinSketch({ width: 100, depth: 4 });
    a.add('x', 2);
    b.add('x', 5);
    a.merge(b);
    expect(a.estimate('x')).toBe(7);
    expect(a.totalCount).toBe(7);
    expect(() => a.merge(new CountMinSketch({ width: 50, depth: 4 }))).toThrow(/dimension/);
  });
});

describe('L3 · sliding window top-k', () => {
  it('counts only events inside the window', () => {
    const clock = fakeClock();
    const s = new SlidingTopK({ windowMs: 1000, now: clock.now });
    s.add('a', 5);
    clock.advance(500);
    s.add('b', 3);
    expect(s.topK(2)).toEqual([{ item: 'a', count: 5 }, { item: 'b', count: 3 }]);
    clock.advance(500); // a's event is now exactly windowMs old: expired
    expect(s.topK(2)).toEqual([{ item: 'b', count: 3 }]);
    expect(s.count('a')).toBe(0);
  });

  it('expires each event separately', () => {
    const clock = fakeClock();
    const s = new SlidingTopK({ windowMs: 100, now: clock.now });
    s.add('x');
    clock.advance(50);
    s.add('x');
    clock.advance(60); // first x expired, second still live
    expect(s.count('x')).toBe(1);
    clock.advance(40);
    expect(s.count('x')).toBe(0);
  });

  it('size drops items whose events have all expired', () => {
    const clock = fakeClock();
    const s = new SlidingTopK({ windowMs: 10, now: clock.now });
    s.add('a');
    s.add('b');
    expect(s.size).toBe(2);
    clock.advance(10);
    expect(s.size).toBe(0);
    expect(s.topK(5)).toEqual([]);
  });

  it('ranking changes as old traffic leaves the window', () => {
    const clock = fakeClock();
    const s = new SlidingTopK({ windowMs: 60_000, now: clock.now });
    s.add('#cricket', 100);
    clock.advance(30_000);
    s.add('#election', 40);
    s.add('#budget', 10);
    expect(s.topK(1)[0]!.item).toBe('#cricket');
    clock.advance(30_000);
    expect(s.topK(2).map((x) => x.item)).toEqual(['#election', '#budget']);
  });

  it('rejects a bad window and handles many events quickly', () => {
    expect(() => new SlidingTopK({ windowMs: 0 })).toThrow(RangeError);
    const clock = fakeClock();
    const s = new SlidingTopK({ windowMs: 1000, now: clock.now });
    const start = performance.now();
    for (let i = 0; i < 100_000; i++) {
      s.add(`i${i % 500}`);
      clock.advance(1);
    }
    expect(s.size).toBe(500);
    expect(s.topK(3)).toHaveLength(3);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
