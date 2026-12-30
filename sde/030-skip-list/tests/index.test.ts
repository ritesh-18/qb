import { describe, it, expect } from 'vitest';
import { SkipList } from '../src/index';

// Small seeded PRNG (mulberry32) so every run builds the same towers.
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Random inserts and deletes, mirrored in a Map so we know the right answer.
function buildRandom(seed: number, ops: number, random: () => number = seeded(seed + 1)) {
  const rnd = seeded(seed);
  const list = new SkipList<number, string>({ random });
  const model = new Map<number, string>();
  for (let i = 0; i < ops; i++) {
    const k = Math.floor(rnd() * 500);
    if (rnd() < 0.7) {
      list.set(k, `v${i}`);
      model.set(k, `v${i}`);
    } else {
      expect(list.delete(k)).toBe(model.delete(k));
    }
  }
  const sorted = [...model.entries()].sort((a, b) => a[0] - b[0]);
  return { list, model, sorted };
}

describe('L1 · insert, search, delete', () => {
  it('stores, finds and overwrites keys', () => {
    const s = new SkipList<number, string>({ random: seeded(1) });
    s.set(5, 'five');
    s.set(1, 'one');
    s.set(9, 'nine');
    s.set(5, 'FIVE');
    expect(s.get(5)).toBe('FIVE');
    expect(s.get(1)).toBe('one');
    expect(s.get(7)).toBeUndefined();
    expect(s.has(9)).toBe(true);
    expect(s.has(2)).toBe(false);
    expect(s.size).toBe(3);
  });

  it('delete reports whether the key existed', () => {
    const s = new SkipList<number, string>({ random: seeded(2) });
    s.set(1, 'a');
    s.set(2, 'b');
    expect(s.delete(1)).toBe(true);
    expect(s.delete(1)).toBe(false);
    expect(s.delete(42)).toBe(false);
    expect(s.get(1)).toBeUndefined();
    expect(s.get(2)).toBe('b');
    expect(s.size).toBe(1);
  });

  it('matches a Map over thousands of random operations', () => {
    const { list, model } = buildRandom(7, 3000);
    expect(list.size).toBe(model.size);
    for (let k = 0; k < 500; k++) expect(list.get(k)).toBe(model.get(k));
  });

  it('stays correct when the random source never or always promotes', () => {
    for (const random of [() => 0.99, () => 0]) {
      const { list, model } = buildRandom(3, 800, random);
      for (let k = 0; k < 500; k++) expect(list.has(k)).toBe(model.has(k));
    }
  });

  it('uses a custom comparator', () => {
    const s = new SkipList<string, number>({
      compare: (a, b) => a.toLowerCase().localeCompare(b.toLowerCase()),
      random: seeded(4),
    });
    s.set('Apple', 1);
    s.set('apple', 2); // same key under this comparator
    expect(s.size).toBe(1);
    expect(s.get('APPLE')).toBe(2);
  });

  it('is O(log n): 50k inserts and lookups finish quickly', () => {
    const s = new SkipList<number, number>({ random: seeded(5) });
    const start = performance.now();
    for (let i = 0; i < 50_000; i++) s.set((i * 7919) % 50_000, i);
    for (let i = 0; i < 50_000; i++) s.get(i);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(s.size).toBe(50_000);
  });

  it('rejects invalid options', () => {
    expect(() => new SkipList({ p: 1 })).toThrow(RangeError);
    expect(() => new SkipList({ p: 0 })).toThrow(RangeError);
    expect(() => new SkipList({ maxLevel: 0 })).toThrow(RangeError);
  });
});

describe('L2 · ordered iteration and range queries', () => {
  it('iterates entries in key order', () => {
    const { list, sorted } = buildRandom(11, 2000);
    expect([...list]).toEqual(sorted);
    expect(list.keys()).toEqual(sorted.map(([k]) => k));
  });

  it('an empty list iterates nothing', () => {
    const s = new SkipList<number, string>({ random: seeded(12) });
    expect([...s]).toEqual([]);
    expect(s.range(0, 100)).toEqual([]);
  });

  it('range returns from <= key < to', () => {
    const s = new SkipList<number, string>({ random: seeded(13) });
    for (const k of [10, 20, 30, 40, 50]) s.set(k, `v${k}`);
    expect(s.range(20, 40)).toEqual([[20, 'v20'], [30, 'v30']]);
    expect(s.range(15, 45).map(([k]) => k)).toEqual([20, 30, 40]);
    expect(s.range(0, 1000).length).toBe(5);
    expect(s.range(51, 1000)).toEqual([]);
    expect(s.range(40, 40)).toEqual([]);
    expect(s.range(40, 20)).toEqual([]);
  });

  it('range matches a filtered sorted array after random operations', () => {
    const { list, sorted } = buildRandom(14, 2000);
    expect(list.range(100, 300)).toEqual(sorted.filter(([k]) => k >= 100 && k < 300));
  });
});

describe('L3 · rank and index via spans', () => {
  it('rank is the number of smaller keys, present or not', () => {
    const s = new SkipList<number, string>({ random: seeded(21) });
    expect(s.rank(5)).toBe(0);
    for (const k of [10, 20, 30, 40]) s.set(k, '');
    expect(s.rank(10)).toBe(0);
    expect(s.rank(30)).toBe(2);
    expect(s.rank(25)).toBe(2);
    expect(s.rank(5)).toBe(0);
    expect(s.rank(99)).toBe(4);
  });

  it('at returns the entry at a 0-based index, or undefined', () => {
    const s = new SkipList<number, string>({ random: seeded(22) });
    for (const k of [30, 10, 20]) s.set(k, `v${k}`);
    expect(s.at(0)).toEqual([10, 'v10']);
    expect(s.at(2)).toEqual([30, 'v30']);
    expect(s.at(3)).toBeUndefined();
    expect(s.at(-1)).toBeUndefined();
    expect(s.at(1.5)).toBeUndefined();
  });

  it('rank and at agree with a sorted array after random inserts and deletes', () => {
    for (const seed of [31, 32, 33]) {
      const { list, sorted } = buildRandom(seed, 2500);
      sorted.forEach(([k, v], i) => {
        expect(list.at(i)).toEqual([k, v]);
        expect(list.rank(k)).toBe(i);
      });
      expect(list.at(sorted.length)).toBeUndefined();
    }
  });

  it('spans stay correct for degenerate tower heights', () => {
    for (const random of [() => 0.99, () => 0]) {
      const { list, sorted } = buildRandom(41, 600, random);
      sorted.forEach(([k], i) => expect(list.rank(k)).toBe(i));
    }
  });

  it('rank and at are O(log n): 30k of each finish quickly', () => {
    const s = new SkipList<number, number>({ random: seeded(51) });
    for (let i = 0; i < 30_000; i++) s.set(i, i);
    const start = performance.now();
    for (let i = 0; i < 30_000; i++) {
      expect(s.at(i)![0]).toBe(i);
      if (s.rank(i) !== i) throw new Error('bad rank');
    }
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
