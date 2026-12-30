import { describe, it, expect } from 'vitest';
import { ListNode, fromArray, fromArrayWithCycle, hasCycle, detectCycle, findCycle } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute-force references: remember every node / value we've seen.
function refCycleStart(head: ListNode | null): ListNode | null {
  const seen = new Set<ListNode>();
  for (let n = head; n; n = n.next) {
    if (seen.has(n)) return n;
    seen.add(n);
  }
  return null;
}
function refFindCycle(f: (x: number) => number, x0: number) {
  const index = new Map<number, number>();
  let x = x0;
  for (let i = 0; ; i++) {
    const prev = index.get(x);
    if (prev !== undefined) return { mu: prev, lambda: i - prev };
    index.set(x, i);
    x = f(x);
  }
}

/** Collects up to `limit` distinct nodes, then freezes them so any attempt to modify the list throws. */
function snapshotAndFreeze(head: ListNode | null): Array<[ListNode, ListNode | null, number]> {
  const out: Array<[ListNode, ListNode | null, number]> = [];
  const seen = new Set<ListNode>();
  for (let n = head; n && !seen.has(n); n = n.next) {
    seen.add(n);
    out.push([n, n.next, n.val]);
  }
  for (const [n] of out) Object.freeze(n);
  return out;
}
function nodeAt(head: ListNode | null, i: number): ListNode | null {
  let n = head;
  while (i-- > 0 && n) n = n.next;
  return n;
}

function randomCase(rnd: () => number) {
  const len = 1 + Math.floor(rnd() * 60);
  const values = Array.from({ length: len }, () => Math.floor(rnd() * 5) - 2); // lots of duplicate values
  const pos = rnd() < 0.3 ? -1 : Math.floor(rnd() * len);
  return { values, pos };
}

describe('L1 · has a cycle?', () => {
  it('an empty list and a single node have no cycle', () => {
    expect(hasCycle(null)).toBe(false);
    expect(hasCycle(fromArray([1]))).toBe(false);
  });

  it('detects a node that points to itself', () => {
    expect(hasCycle(fromArrayWithCycle([1], 0))).toBe(true);
  });

  it('detects cycles at the head, middle and tail', () => {
    expect(hasCycle(fromArrayWithCycle([3, 2, 0, -4], 1))).toBe(true);
    expect(hasCycle(fromArrayWithCycle([1, 2], 0))).toBe(true);
    expect(hasCycle(fromArrayWithCycle([1, 2, 3, 4, 5], 4))).toBe(true);
    expect(hasCycle(fromArray([1, 2, 3, 4, 5]))).toBe(false);
  });

  it('is not fooled by repeated values', () => {
    expect(hasCycle(fromArray([7, 7, 7, 7, 7, 7]))).toBe(false);
  });

  it('matches a Set-based reference on 300 random lists', () => {
    const rnd = mulberry32(47);
    for (let t = 0; t < 300; t++) {
      const { values, pos } = randomCase(rnd);
      const head = fromArrayWithCycle(values, pos);
      expect(hasCycle(head)).toBe(refCycleStart(head) !== null);
    }
  });
});

describe('L2 · where does the cycle start? (O(1) space, list unchanged)', () => {
  it('returns the exact node where the cycle starts', () => {
    const head = fromArrayWithCycle([3, 2, 0, -4], 1);
    expect(detectCycle(head)).toBe(nodeAt(head, 1));
    const self = fromArrayWithCycle([9], 0);
    expect(detectCycle(self)).toBe(self);
  });

  it('returns null when there is no cycle', () => {
    expect(detectCycle(null)).toBeNull();
    expect(detectCycle(fromArray([1]))).toBeNull();
    expect(detectCycle(fromArray([1, 2, 3]))).toBeNull();
  });

  it('does not modify or mark the nodes (they are frozen)', () => {
    const head = fromArrayWithCycle([1, 2, 3, 4, 5, 6], 2);
    const before = snapshotAndFreeze(head);
    expect(detectCycle(head)).toBe(nodeAt(head, 2));
    for (const [node, next, val] of before) {
      expect(node.next).toBe(next);
      expect(node.val).toBe(val);
    }
  });

  it('matches the reference on 300 random lists', () => {
    const rnd = mulberry32(4747);
    for (let t = 0; t < 300; t++) {
      const { values, pos } = randomCase(rnd);
      const head = fromArrayWithCycle(values, pos);
      expect(detectCycle(head)).toBe(refCycleStart(head));
    }
  });

  it('handles 200,000 nodes quickly', () => {
    const head = fromArrayWithCycle(Array.from({ length: 200_000 }, (_, i) => i), 123_456);
    snapshotAndFreeze(head);
    const start = performance.now();
    const node = detectCycle(head);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(node?.val).toBe(123_456);
  });
});

describe('L3 · cycle in an iterated function', () => {
  it('a pure cycle has mu = 0', () => {
    expect(findCycle((x) => (x + 1) % 5, 0)).toEqual({ mu: 0, lambda: 5 });
  });

  it('a fixed point is a cycle of length 1', () => {
    expect(findCycle(() => 4, 4)).toEqual({ mu: 0, lambda: 1 });
    expect(findCycle(() => 4, 9)).toEqual({ mu: 1, lambda: 1 });
  });

  it('finds tail and cycle lengths for a lookup table', () => {
    // 0 → 6 → 3 → 1 → 6 ...   tail [0], cycle [6, 3, 1]
    const table = [6, 6, 0, 1, 4, 3, 3, 4, 0];
    expect(findCycle((x) => table[x]!, 0)).toEqual({ mu: 1, lambda: 3 });
    // 2 → 0 → 6 → 3 → 1 → 6   tail [2, 0]
    expect(findCycle((x) => table[x]!, 2)).toEqual({ mu: 2, lambda: 3 });
  });

  it('matches a Map-based reference on random functions', () => {
    const rnd = mulberry32(474747);
    for (let t = 0; t < 200; t++) {
      const m = 1 + Math.floor(rnd() * 500);
      const table = Array.from({ length: m }, () => Math.floor(rnd() * m));
      const x0 = Math.floor(rnd() * m);
      const f = (x: number) => table[x]!;
      expect(findCycle(f, x0)).toEqual(refFindCycle(f, x0));
    }
  });

  it('works on x² + c mod m (Pollard rho style) with few calls to f', () => {
    const m = 1_000_003;
    let calls = 0;
    const f = (x: number) => {
      calls++;
      return (x * x + 7) % m;
    };
    const expected = refFindCycle((x) => (x * x + 7) % m, 2);
    const got = findCycle(f, 2);
    expect(got).toEqual(expected);
    expect(calls).toBeLessThanOrEqual(6 * (expected.mu + expected.lambda) + 10);
  });
});
