import { describe, it, expect } from 'vitest';
import { ListNode, fromArray, toArray, mergeKLists, mergeSortedStreams } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function sortedRandom(rnd: () => number, len: number, lo = -50, hi = 50): number[] {
  return Array.from({ length: len }, () => lo + Math.floor(rnd() * (hi - lo + 1))).sort((a, b) => a - b);
}
// Brute-force reference: concatenate everything and sort.
const refMerge = (arrays: number[][]) => arrays.flat().sort((a, b) => a - b);

function nodeSet(heads: (ListNode | null)[]): Set<ListNode> {
  const s = new Set<ListNode>();
  for (const h of heads) for (let n = h; n; n = n.next) s.add(n);
  return s;
}
function take(gen: Iterator<number>, n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const r = gen.next();
    if (r.done) break;
    out.push(r.value);
  }
  return out;
}
function* multiples(step: number, counter?: { pulls: number }) {
  for (let v = step; ; v += step) {
    if (counter) counter.pulls++;
    yield v;
  }
}

describe('L1 · merge k sorted lists', () => {
  it('merges three lists', () => {
    const lists = [fromArray([1, 4, 5]), fromArray([1, 3, 4]), fromArray([2, 6])];
    expect(toArray(mergeKLists(lists))).toEqual([1, 1, 2, 3, 4, 4, 5, 6]);
  });

  it('handles no lists and only empty lists', () => {
    expect(mergeKLists([])).toBeNull();
    expect(mergeKLists([null, null, null])).toBeNull();
  });

  it('a single list comes back unchanged (same head node)', () => {
    const head = fromArray([-3, 0, 0, 8]);
    expect(mergeKLists([null, head])).toBe(head);
    expect(toArray(head)).toEqual([-3, 0, 0, 8]);
  });

  it('reuses the input nodes instead of creating new ones', () => {
    const lists = [fromArray([1, 5, 9]), fromArray([2, 2, 2]), fromArray([-7])];
    const before = nodeSet(lists);
    const merged = mergeKLists(lists);
    const after = nodeSet([merged]);
    expect(after.size).toBe(before.size);
    for (const n of after) expect(before.has(n)).toBe(true);
  });

  it('matches concat-and-sort on 300 random cases (negatives, duplicates)', () => {
    const rnd = mulberry32(49);
    for (let t = 0; t < 300; t++) {
      const k = Math.floor(rnd() * 8);
      const arrays = Array.from({ length: k }, () => sortedRandom(rnd, Math.floor(rnd() * 10)));
      expect(toArray(mergeKLists(arrays.map(fromArray)))).toEqual(refMerge(arrays));
    }
  });
});

describe('L2 · O(N log k)', () => {
  it('merges 10,000 lists of 20 nodes quickly', () => {
    const rnd = mulberry32(4901);
    const arrays = Array.from({ length: 10_000 }, () => sortedRandom(rnd, 20, -1e6, 1e6));
    const lists = arrays.map(fromArray);
    const start = performance.now();
    const merged = mergeKLists(lists);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(toArray(merged)).toEqual(refMerge(arrays));
  });

  it('merges 2 long lists of 100,000 nodes each quickly', () => {
    const a = Array.from({ length: 100_000 }, (_, i) => 2 * i);
    const b = Array.from({ length: 100_000 }, (_, i) => 2 * i + 1);
    const start = performance.now();
    const merged = toArray(mergeKLists([fromArray(a), fromArray(b)]));
    expect(performance.now() - start).toBeLessThan(1500);
    expect(merged).toEqual(Array.from({ length: 200_000 }, (_, i) => i));
  });

  it('handles 50,000 empty lists mixed with a few real ones', () => {
    const lists: (ListNode | null)[] = Array.from({ length: 50_000 }, () => null);
    lists[10] = fromArray([3, 6]);
    lists[49_999] = fromArray([1, 4]);
    lists[25_000] = fromArray([2, 5]);
    const start = performance.now();
    expect(toArray(mergeKLists(lists))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('all values equal', () => {
    const lists = Array.from({ length: 50 }, () => fromArray([7, 7, 7]));
    expect(toArray(mergeKLists(lists))).toEqual(Array<number>(150).fill(7));
  });
});

describe('L3 · lazy merge of sorted streams', () => {
  it('merges finite iterables, including arrays and empty ones', () => {
    expect([...mergeSortedStreams([[1, 4, 7], [], [2, 5], [0, 3, 6, 9]])]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 9]);
    expect([...mergeSortedStreams([])]).toEqual([]);
    expect([...mergeSortedStreams([[], []])]).toEqual([]);
  });

  it('works with infinite generators', () => {
    const merged = mergeSortedStreams([multiples(3), multiples(5), multiples(7)]);
    expect(take(merged, 10)).toEqual([3, 5, 6, 7, 9, 10, 12, 14, 15, 15]);
  });

  it('pulls lazily: at most one value ahead from each stream', () => {
    const counters = [{ pulls: 0 }, { pulls: 0 }, { pulls: 0 }];
    const merged = mergeSortedStreams([multiples(2, counters[0]), multiples(3, counters[1]), multiples(100, counters[2])]);
    expect(counters.reduce((s, c) => s + c.pulls, 0)).toBe(0); // nothing pulled before the first next()
    take(merged, 20);
    const total = counters.reduce((s, c) => s + c.pulls, 0);
    expect(total).toBeLessThanOrEqual(20 + 3);
    expect(counters[2]!.pulls).toBe(1); // 100 is never reached, so only its first value was read
  });

  it('matches concat-and-sort on random finite streams', () => {
    const rnd = mulberry32(4949);
    for (let t = 0; t < 200; t++) {
      const k = Math.floor(rnd() * 7);
      const arrays = Array.from({ length: k }, () => sortedRandom(rnd, Math.floor(rnd() * 12)));
      const gens = arrays.map(function* (a) {
        yield* a;
      });
      expect([...mergeSortedStreams(gens)]).toEqual(refMerge(arrays));
    }
  });
});
