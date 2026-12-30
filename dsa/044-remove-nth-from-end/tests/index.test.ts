import { describe, it, expect } from 'vitest';
import { ListNode, fromArray, toArray, removeNthFromEnd, kthFromEnd, swapNodes } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute-force references on arrays.
function refRemove(a: number[], n: number): number[] {
  const b = [...a];
  b.splice(a.length - n, 1);
  return b;
}
function refSwap<T>(a: T[], k: number): T[] {
  const b = [...a];
  const i = k - 1;
  const j = a.length - k;
  [b[i], b[j]] = [b[j]!, b[i]!];
  return b;
}

function nodesOf(head: ListNode | null): ListNode[] {
  const out: ListNode[] = [];
  for (let n = head; n; n = n.next) out.push(n);
  return out;
}
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const randomArray = (rnd: () => number, len: number, maxAbs: number) =>
  Array.from({ length: len }, () => Math.floor(rnd() * (2 * maxAbs + 1)) - maxAbs);

/** An iterable that can be read only once, and counts how many items were pulled. */
function oneShot<T>(items: Iterable<T>) {
  let used = false;
  const state = { pulled: 0 };
  const iterable: Iterable<T> = {
    [Symbol.iterator]() {
      if (used) throw new Error('this sequence can only be read once');
      used = true;
      const it = items[Symbol.iterator]();
      return {
        next() {
          const r = it.next();
          if (!r.done) state.pulled++;
          return r;
        },
      };
    },
  };
  return { iterable, state };
}

describe('L1 · remove the n-th node from the end', () => {
  it('removes from the middle, the end and the front', () => {
    expect(toArray(removeNthFromEnd(fromArray([1, 2, 3, 4, 5]), 2))).toEqual([1, 2, 3, 5]);
    expect(toArray(removeNthFromEnd(fromArray([1, 2, 3, 4, 5]), 1))).toEqual([1, 2, 3, 4]);
    expect(toArray(removeNthFromEnd(fromArray([1, 2, 3, 4, 5]), 5))).toEqual([2, 3, 4, 5]);
  });

  it('removing the only node gives an empty list', () => {
    expect(removeNthFromEnd(fromArray([1]), 1)).toBeNull();
    expect(toArray(removeNthFromEnd(fromArray([1, 2]), 2))).toEqual([2]);
  });

  it('throws RangeError for n out of range and leaves the list unchanged', () => {
    const head = fromArray([1, 2, 3]);
    expect(() => removeNthFromEnd(head, 4)).toThrow(RangeError);
    expect(() => removeNthFromEnd(head, 0)).toThrow(RangeError);
    expect(() => removeNthFromEnd(head, 1.5)).toThrow(RangeError);
    expect(() => removeNthFromEnd(null, 1)).toThrow(RangeError);
    expect(toArray(head)).toEqual([1, 2, 3]);
  });

  it('matches the array reference on 400 random cases and keeps the other nodes', () => {
    const rnd = mulberry32(44);
    for (let t = 0; t < 400; t++) {
      const a = randomArray(rnd, 1 + Math.floor(rnd() * 25), 100);
      const n = 1 + Math.floor(rnd() * a.length);
      const head = fromArray(a);
      const before = nodesOf(head);
      const result = removeNthFromEnd(head, n);
      expect(toArray(result)).toEqual(refRemove(a, n));
      const expectedNodes = [...before];
      expectedNodes.splice(a.length - n, 1);
      expect(nodesOf(result)).toEqual(expectedNodes);
    }
  });
});

describe('L2 · one pass over a read-once sequence', () => {
  it('finds the k-th item from the end', () => {
    expect(kthFromEnd([1, 2, 3, 4, 5], 2)).toBe(4);
    expect(kthFromEnd([1, 2, 3, 4, 5], 1)).toBe(5);
    expect(kthFromEnd([1, 2, 3, 4, 5], 5)).toBe(1);
    expect(kthFromEnd('hello', 3)).toBe('l');
  });

  it('reads a one-shot generator exactly once, all the way through', () => {
    function* letters() {
      yield* ['a', 'b', 'c', 'd'];
    }
    const { iterable, state } = oneShot(letters());
    expect(kthFromEnd(iterable, 3)).toBe('b');
    expect(state.pulled).toBe(4);
  });

  it('throws RangeError for bad k or a sequence that is too short', () => {
    expect(() => kthFromEnd([1, 2, 3], 4)).toThrow(RangeError);
    expect(() => kthFromEnd([], 1)).toThrow(RangeError);
    expect(() => kthFromEnd([1, 2, 3], 0)).toThrow(RangeError);
    expect(() => kthFromEnd([1, 2, 3], 2.5)).toThrow(RangeError);
  });

  it('handles a 2,000,000-item stream quickly with a small k', () => {
    function* numbers(n: number) {
      for (let i = 1; i <= n; i++) yield i;
    }
    const { iterable, state } = oneShot(numbers(2_000_000));
    const start = performance.now();
    expect(kthFromEnd(iterable, 10)).toBe(1_999_991);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(state.pulled).toBe(2_000_000);
  });

  it('removeNthFromEnd works on 300,000 nodes in linear time', () => {
    const a = range(300_000);
    const head = fromArray(a);
    const start = performance.now();
    let result = removeNthFromEnd(head, 150_000);
    result = removeNthFromEnd(result, 1);
    result = removeNthFromEnd(result, 299_998);
    expect(performance.now() - start).toBeLessThan(1500);
    const out = toArray(result);
    expect(out.length).toBe(299_997);
    expect(out[0]).toBe(2);
    expect(out[out.length - 1]).toBe(299_999);
    expect(out.includes(150_001)).toBe(false);
  });
});

describe('L3 · swap the k-th node from the start and the end', () => {
  it('swaps non-adjacent nodes', () => {
    expect(toArray(swapNodes(fromArray([1, 2, 3, 4, 5]), 2))).toEqual([1, 4, 3, 2, 5]);
    expect(toArray(swapNodes(fromArray([7, 9, 6, 6, 7, 8, 3, 0, 9, 5]), 5))).toEqual([7, 9, 6, 6, 8, 7, 3, 0, 9, 5]);
  });

  it('handles the head and tail, adjacent nodes, and the middle node', () => {
    expect(toArray(swapNodes(fromArray([1, 2, 3, 4, 5]), 1))).toEqual([5, 2, 3, 4, 1]);
    expect(toArray(swapNodes(fromArray([1, 2, 3, 4, 5]), 5))).toEqual([5, 2, 3, 4, 1]);
    expect(toArray(swapNodes(fromArray([1, 2, 3, 4]), 2))).toEqual([1, 3, 2, 4]);
    expect(toArray(swapNodes(fromArray([1, 2]), 1))).toEqual([2, 1]);
    expect(toArray(swapNodes(fromArray([1, 2, 3]), 2))).toEqual([1, 2, 3]);
    expect(toArray(swapNodes(fromArray([42]), 1))).toEqual([42]);
  });

  it('throws RangeError when k is out of range', () => {
    expect(() => swapNodes(fromArray([1, 2, 3]), 4)).toThrow(RangeError);
    expect(() => swapNodes(fromArray([1, 2, 3]), 0)).toThrow(RangeError);
    expect(() => swapNodes(null, 1)).toThrow(RangeError);
  });

  it('relinks nodes (not values) and matches the reference on random cases', () => {
    const rnd = mulberry32(4444);
    for (let t = 0; t < 400; t++) {
      const a = randomArray(rnd, 1 + Math.floor(rnd() * 20), 5);
      const k = 1 + Math.floor(rnd() * a.length);
      const head = fromArray(a);
      const before = nodesOf(head);
      const result = swapNodes(head, k);
      expect(nodesOf(result)).toEqual(refSwap(before, k));
      expect(toArray(result)).toEqual(refSwap(a, k));
    }
  });
});
