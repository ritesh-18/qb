import { describe, it, expect } from 'vitest';
import { insert, insertMany, RangeModule, type Interval } from '../src/index';

// Seeded random number generator (mulberry32), so every run is the same.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randInt = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

// Brute-force reference: concatenate everything, sort, merge overlapping or touching.
function bruteMergeAll(...lists: Interval[][]): Interval[] {
  const all = lists.flat().map(([s, e]) => [s, e] as Interval);
  all.sort((x, y) => x[0] - y[0]);
  const out: Interval[] = [];
  for (const [s, e] of all) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

// A random sorted list of closed intervals with gaps of at least 1 between them.
function randSortedList(r: () => number, n: number): Interval[] {
  const out: Interval[] = [];
  let at = randInt(r, -10, 0);
  for (let i = 0; i < n; i++) {
    const s = at + randInt(r, 1, 4);
    const e = s + randInt(r, 0, 4);
    out.push([s, e]);
    at = e + 1;
  }
  return out;
}

const randInterval = (r: () => number, lo: number, hi: number, maxLen: number): Interval => {
  const s = randInt(r, lo, hi);
  return [s, s + randInt(r, 0, maxLen)];
};

describe('L1 · insert one interval', () => {
  it('matches the worked examples', () => {
    expect(insert([[1, 3], [6, 9]], [2, 5])).toEqual([[1, 5], [6, 9]]);
    expect(insert([[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8])).toEqual([[1, 2], [3, 10], [12, 16]]);
  });

  it('inserts into an empty list, at the front and at the back', () => {
    expect(insert([], [5, 7])).toEqual([[5, 7]]);
    expect(insert([[4, 5]], [1, 2])).toEqual([[1, 2], [4, 5]]);
    expect(insert([[1, 5]], [6, 8])).toEqual([[1, 5], [6, 8]]);
  });

  it('merges with touching intervals and swallows covered ones', () => {
    expect(insert([[1, 2], [5, 6]], [2, 5])).toEqual([[1, 6]]);
    expect(insert([[3, 5], [8, 9]], [1, 10])).toEqual([[1, 10]]);
    expect(insert([[1, 10]], [3, 4])).toEqual([[1, 10]]);
  });

  it('rejects an interval whose start is after its end', () => {
    expect(() => insert([[1, 2]], [5, 4])).toThrow(RangeError);
  });

  it('does not change the caller\'s array or its intervals', () => {
    const input: Interval[] = [[1, 3], [6, 9]];
    const out = insert(input, [2, 5]);
    out.forEach((x) => (x[1] = 100));
    expect(input).toEqual([[1, 3], [6, 9]]);
  });

  it('matches a sort-and-merge reference on random inputs', () => {
    const r = rng(78);
    for (let trial = 0; trial < 300; trial++) {
      const list = randSortedList(r, randInt(r, 0, 10));
      const extra = randInterval(r, -10, 50, 8);
      expect(insert(list, extra)).toEqual(bruteMergeAll(list, [extra]));
    }
  });
});

describe('L2 · insert many intervals at once', () => {
  it('handles unsorted new intervals that overlap each other', () => {
    expect(insertMany([[1, 2], [10, 12]], [[7, 8], [3, 4], [4, 6], [11, 15]])).toEqual([
      [1, 2],
      [3, 6],
      [7, 8],
      [10, 15],
    ]);
  });

  it('handles empty lists on either side', () => {
    expect(insertMany([], [])).toEqual([]);
    expect(insertMany([[1, 2]], [])).toEqual([[1, 2]]);
    expect(insertMany([], [[5, 6], [1, 1]])).toEqual([[1, 1], [5, 6]]);
  });

  it('rejects any invalid new interval and leaves the inputs unchanged', () => {
    expect(() => insertMany([[1, 2]], [[3, 4], [9, 8]])).toThrow(RangeError);
    const base: Interval[] = [[1, 2]];
    const extra: Interval[] = [[5, 6], [0, 1]];
    insertMany(base, extra);
    expect(base).toEqual([[1, 2]]);
    expect(extra).toEqual([[5, 6], [0, 1]]);
  });

  it('matches a sort-and-merge reference on random inputs', () => {
    const r = rng(780);
    for (let trial = 0; trial < 200; trial++) {
      const list = randSortedList(r, randInt(r, 0, 12));
      const extra = Array.from({ length: randInt(r, 0, 8) }, () => randInterval(r, -10, 60, 6));
      expect(insertMany(list, extra)).toEqual(bruteMergeAll(list, extra));
    }
  });

  it('100,000 new intervals into a list of 100,000 finish well under 1.5 s', () => {
    const r = rng(781);
    const list = Array.from({ length: 100_000 }, (_, i) => [10 * i, 10 * i + 3] as Interval);
    const extra = Array.from({ length: 100_000 }, () => randInterval(r, 0, 1_000_000, 4));
    const start = performance.now();
    const out = insertMany(list, extra);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out).toEqual(bruteMergeAll(list, extra));
  });
});

describe('L3 · a range module (half-open ranges)', () => {
  it('matches the worked example', () => {
    const rm = new RangeModule();
    rm.addRange(10, 20);
    rm.removeRange(14, 16);
    expect(rm.queryRange(10, 14)).toBe(true);
    expect(rm.queryRange(13, 15)).toBe(false);
    expect(rm.queryRange(16, 17)).toBe(true);
    expect(rm.ranges()).toEqual([[10, 14], [16, 20]]);
  });

  it('adjacent ranges join, and an empty module covers nothing', () => {
    const rm = new RangeModule();
    expect(rm.queryRange(0, 1)).toBe(false);
    expect(rm.ranges()).toEqual([]);
    rm.addRange(1, 3);
    rm.addRange(3, 5);
    expect(rm.ranges()).toEqual([[1, 5]]);
    expect(rm.queryRange(1, 5)).toBe(true);
    expect(rm.queryRange(4, 6)).toBe(false);
  });

  it('removing a range that only touches leaves it alone, removing everything empties it', () => {
    const rm = new RangeModule();
    rm.addRange(5, 10);
    rm.removeRange(10, 12);
    rm.removeRange(1, 5);
    expect(rm.ranges()).toEqual([[5, 10]]);
    rm.removeRange(0, 100);
    expect(rm.ranges()).toEqual([]);
  });

  it('rejects empty or reversed ranges', () => {
    const rm = new RangeModule();
    expect(() => rm.addRange(5, 5)).toThrow(RangeError);
    expect(() => rm.removeRange(6, 2)).toThrow(RangeError);
    expect(() => rm.queryRange(3, 3)).toThrow(RangeError);
  });

  it('matches a cell-by-cell reference on random operations', () => {
    const r = rng(7800);
    const SIZE = 40;
    for (let trial = 0; trial < 20; trial++) {
      const rm = new RangeModule();
      const cells = new Array<boolean>(SIZE).fill(false); // cell c means [c, c + 1)
      for (let step = 0; step < 60; step++) {
        const left = randInt(r, 0, SIZE - 1);
        const right = randInt(r, left + 1, Math.min(SIZE, left + 12));
        const op = randInt(r, 0, 2);
        if (op === 0) {
          rm.addRange(left, right);
          for (let c = left; c < right; c++) cells[c] = true;
        } else if (op === 1) {
          rm.removeRange(left, right);
          for (let c = left; c < right; c++) cells[c] = false;
        } else {
          expect(rm.queryRange(left, right)).toBe(cells.slice(left, right).every(Boolean));
        }
        const expected: Interval[] = [];
        for (let c = 0; c < SIZE; c++) {
          if (!cells[c]) continue;
          const last = expected[expected.length - 1];
          if (last && last[1] === c) last[1] = c + 1;
          else expected.push([c, c + 1]);
        }
        expect(rm.ranges()).toEqual(expected);
      }
    }
  });
});
