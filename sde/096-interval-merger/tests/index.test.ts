import { describe, it, expect } from 'vitest';
import { mergeIntervals, insertInterval, findGaps, IntervalTree, type Interval } from '../src/index';

describe('L1 · merge overlapping intervals', () => {
  it('merges overlapping intervals given in any order', () => {
    expect(mergeIntervals([[8, 10], [1, 3], [2, 6], [15, 18]])).toEqual([[1, 6], [8, 10], [15, 18]]);
  });

  it('merges touching intervals and swallows nested ones', () => {
    expect(mergeIntervals([[1, 3], [3, 5]])).toEqual([[1, 5]]);
    expect(mergeIntervals([[1, 10], [2, 3], [4, 5]])).toEqual([[1, 10]]);
  });

  it('handles empty input, one interval and zero-length intervals', () => {
    expect(mergeIntervals([])).toEqual([]);
    expect(mergeIntervals([[4, 4]])).toEqual([[4, 4]]);
    expect(mergeIntervals([[2, 2], [2, 2], [5, 5]])).toEqual([[2, 2], [5, 5]]);
  });

  it('does not mutate the input', () => {
    const input: Interval[] = [[5, 6], [1, 4], [3, 5]];
    const copy = JSON.parse(JSON.stringify(input));
    mergeIntervals(input);
    expect(input).toEqual(copy);
  });

  it('rejects intervals whose start is after the end', () => {
    expect(() => mergeIntervals([[1, 2], [5, 3]])).toThrow(RangeError);
    expect(() => mergeIntervals([[Number.NaN, 1]])).toThrow(RangeError);
  });
});

describe('L2 · insert and find gaps', () => {
  it('insertInterval merges with every interval it overlaps', () => {
    expect(insertInterval([[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8])).toEqual([
      [1, 2], [3, 10], [12, 16],
    ]);
  });

  it('insertInterval places a non-overlapping interval at the start, middle or end', () => {
    expect(insertInterval([[3, 4]], [0, 1])).toEqual([[0, 1], [3, 4]]);
    expect(insertInterval([[1, 2], [8, 9]], [4, 5])).toEqual([[1, 2], [4, 5], [8, 9]]);
    expect(insertInterval([[1, 2]], [5, 6])).toEqual([[1, 2], [5, 6]]);
    expect(insertInterval([], [5, 6])).toEqual([[5, 6]]);
  });

  it('findGaps returns free slots inside the window', () => {
    // 9:00 to 17:00 in minutes, with meetings at 9:30-10:00, 10:00-11:00 and 13:00-14:00
    const busy: Interval[] = [[600, 660], [570, 600], [780, 840]];
    expect(findGaps(busy, [540, 1020])).toEqual([[540, 570], [660, 780], [840, 1020]]);
  });

  it('findGaps clips busy intervals that stick out of the window', () => {
    expect(findGaps([[0, 10], [18, 30]], [5, 20])).toEqual([[10, 18]]);
    expect(findGaps([[0, 100]], [5, 20])).toEqual([]);
  });

  it('findGaps with no meetings returns the whole window', () => {
    expect(findGaps([], [9, 17])).toEqual([[9, 17]]);
  });

  it('findGaps drops gaps shorter than minLength', () => {
    const busy: Interval[] = [[10, 20], [25, 40], [41, 50]];
    expect(findGaps(busy, [0, 60], 10)).toEqual([[0, 10], [50, 60]]);
    expect(() => findGaps(busy, [0, 60], -1)).toThrow(RangeError);
  });
});

describe('L3 · interval tree', () => {
  it('finds every stored interval that overlaps a query, sorted by start', () => {
    const t = new IntervalTree();
    t.insert('a', [1, 5]);
    t.insert('b', [10, 15]);
    t.insert('c', [4, 11]);
    t.insert('d', [20, 25]);
    expect(t.overlapping([5, 10]).map((x) => x.id)).toEqual(['a', 'c', 'b']);
    expect(t.overlapping([16, 19])).toEqual([]);
    expect(t.size).toBe(4);
  });

  it('stabbing finds intervals containing a point, including endpoints', () => {
    const t = new IntervalTree();
    t.insert('x', [1, 3]);
    t.insert('y', [3, 6]);
    t.insert('z', [7, 8]);
    expect(t.stabbing(3)).toEqual([
      { id: 'x', interval: [1, 3] },
      { id: 'y', interval: [3, 6] },
    ]);
    expect(t.stabbing(6.5)).toEqual([]);
  });

  it('delete removes by id and reports whether it existed', () => {
    const t = new IntervalTree();
    t.insert('a', [1, 5]);
    t.insert('b', [1, 5]);
    expect(t.delete('a')).toBe(true);
    expect(t.delete('a')).toBe(false);
    expect(t.stabbing(2).map((x) => x.id)).toEqual(['b']);
    expect(t.size).toBe(1);
  });

  it('rejects duplicate ids and invalid intervals', () => {
    const t = new IntervalTree();
    t.insert('a', [1, 2]);
    expect(() => t.insert('a', [3, 4])).toThrow(/duplicate/);
    expect(() => t.insert('b', [4, 3])).toThrow(RangeError);
  });

  it('matches a brute-force scan on seeded random data with deletes', () => {
    let seed = 7;
    const rand = (m: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % m;
    };
    const t = new IntervalTree();
    const live = new Map<string, Interval>();
    for (let i = 0; i < 400; i++) {
      const s = rand(1000);
      const iv: Interval = [s, s + rand(50)];
      t.insert(`i${i}`, iv);
      live.set(`i${i}`, iv);
      if (i % 3 === 0) {
        const victim = `i${rand(i + 1)}`;
        expect(t.delete(victim)).toBe(live.delete(victim));
      }
    }
    for (let q = 0; q < 100; q++) {
      const s = rand(1000);
      const query: Interval = [s, s + rand(80)];
      const expected = [...live.entries()]
        .filter(([, [a, b]]) => a <= query[1] && b >= query[0])
        .sort(([ia, [a]], [ib, [b]]) => a - b || (ia < ib ? -1 : 1))
        .map(([id]) => id);
      expect(t.overlapping(query).map((x) => x.id)).toEqual(expected);
    }
    expect(t.size).toBe(live.size);
  });

  it('stays fast with 20k intervals inserted in sorted order', () => {
    const t = new IntervalTree();
    const start = performance.now();
    for (let i = 0; i < 20_000; i++) t.insert(`n${i}`, [i, i + 2]);
    for (let i = 0; i < 20_000; i += 10) expect(t.stabbing(i + 1).length).toBe(i === 0 ? 2 : 3);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
