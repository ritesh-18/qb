import { describe, it, expect } from 'vitest';
import {
  RandomNode,
  RandomTreeNode,
  fromPairs,
  toPairs,
  describeTree,
  copyRandomList,
  copyRandomTree,
} from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute-force reference: index every node in an array, then copy by index.
function refCopyPairs(head: RandomNode | null): [number, number | null][] {
  const nodes: RandomNode[] = [];
  for (let n = head; n; n = n.next) nodes.push(n);
  return nodes.map((n) => [n.val, n.random === null ? null : nodes.indexOf(n.random)]);
}

function nodesOf(head: RandomNode | null): RandomNode[] {
  const out: RandomNode[] = [];
  for (let n = head; n; n = n.next) out.push(n);
  return out;
}

function randomPairs(rnd: () => number, len: number, maxAbs: number): [number, number | null][] {
  return Array.from({ length: len }, () => [
    Math.floor(rnd() * (2 * maxAbs + 1)) - maxAbs,
    rnd() < 0.25 ? null : Math.floor(rnd() * len),
  ]);
}

/** Snapshot of every original node's next and random, to check the original is untouched. */
function snapshot(head: RandomNode | null) {
  return nodesOf(head).map((n) => ({ node: n, val: n.val, next: n.next, random: n.random }));
}

/** Builds a random tree of n nodes with random pointers. */
function randomTree(rnd: () => number, n: number): RandomTreeNode | null {
  if (n === 0) return null;
  const nodes = Array.from({ length: n }, () => new RandomTreeNode(Math.floor(rnd() * 7) - 3));
  for (let i = 1; i < n; i++) {
    // Attach node i to a random earlier node that still has a free child slot.
    for (;;) {
      const p = nodes[Math.floor(rnd() * i)]!;
      if (rnd() < 0.5 ? !p.left : false) { p.left = nodes[i]!; break; }
      if (!p.right) { p.right = nodes[i]!; break; }
      if (!p.left) { p.left = nodes[i]!; break; }
    }
  }
  for (const node of nodes) node.random = rnd() < 0.3 ? null : nodes[Math.floor(rnd() * n)]!;
  return nodes[0]!;
}

function treeNodes(root: RandomTreeNode | null): RandomTreeNode[] {
  const out: RandomTreeNode[] = [];
  const stack = root ? [root] : [];
  while (stack.length) {
    const n = stack.pop()!;
    out.push(n);
    if (n.left) stack.push(n.left);
    if (n.right) stack.push(n.right);
  }
  return out;
}

describe('L1 · deep copy a list with random pointers', () => {
  it('copies values, next and random pointers', () => {
    const pairs: [number, number | null][] = [[7, null], [13, 0], [11, 4], [10, 2], [1, 0]];
    expect(toPairs(copyRandomList(fromPairs(pairs)))).toEqual(pairs);
  });

  it('the copy shares no nodes with the original', () => {
    const head = fromPairs([[1, 1], [2, 1], [3, 0]]);
    const original = new Set(nodesOf(head));
    const copy = copyRandomList(head);
    const copyNodes = nodesOf(copy);
    expect(copyNodes.length).toBe(3);
    for (const n of copyNodes) {
      expect(original.has(n)).toBe(false);
      if (n.random) expect(original.has(n.random)).toBe(false);
    }
  });

  it('handles an empty list and a node whose random points to itself', () => {
    expect(copyRandomList(null)).toBeNull();
    const copy = copyRandomList(fromPairs([[5, 0]]));
    expect(copy).not.toBeNull();
    expect(copy!.random).toBe(copy);
    expect(copy!.next).toBeNull();
  });

  it('matches the brute-force reference on 300 random lists', () => {
    const rnd = mulberry32(45);
    for (let t = 0; t < 300; t++) {
      const head = fromPairs(randomPairs(rnd, Math.floor(rnd() * 25), 1000));
      const expected = refCopyPairs(head);
      expect(toPairs(copyRandomList(head))).toEqual(expected);
    }
  });
});

describe('L2 · no map, original left intact', () => {
  it('leaves every original node exactly as it was', () => {
    const rnd = mulberry32(4545);
    for (let t = 0; t < 100; t++) {
      const head = fromPairs(randomPairs(rnd, Math.floor(rnd() * 30), 5));
      const before = snapshot(head);
      copyRandomList(head);
      expect(snapshot(head)).toEqual(before);
    }
  });

  it('works when every value is the same (you cannot match nodes by value)', () => {
    const pairs: [number, number | null][] = [[4, 3], [4, null], [4, 0], [4, 1], [4, 3]];
    const copy = copyRandomList(fromPairs(pairs));
    expect(toPairs(copy)).toEqual(pairs);
  });

  it('handles all-null randoms and every random pointing at the head', () => {
    const none: [number, number | null][] = [[1, null], [2, null], [3, null]];
    expect(toPairs(copyRandomList(fromPairs(none)))).toEqual(none);
    const toHead: [number, number | null][] = [[-1, 0], [-2, 0], [-3, 0], [-4, 0]];
    const copy = copyRandomList(fromPairs(toHead));
    expect(toPairs(copy)).toEqual(toHead);
    for (const n of nodesOf(copy)) expect(n.random).toBe(copy);
  });

  it('copies 200,000 nodes quickly and leaves the original intact', () => {
    const rnd = mulberry32(99);
    const pairs = randomPairs(rnd, 200_000, 1_000_000_000);
    const head = fromPairs(pairs);
    const start = performance.now();
    const copy = copyRandomList(head);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(toPairs(copy)).toEqual(pairs);
    expect(toPairs(head)).toEqual(pairs);
  });
});

describe('L3 · deep copy a tree with random pointers', () => {
  it('copies a small tree exactly and shares no nodes', () => {
    //      1
    //     / \
    //    2   3      random: 1→3, 2→2, 3→null
    const n3 = new RandomTreeNode(3);
    const n2 = new RandomTreeNode(2);
    const n1 = new RandomTreeNode(1, n2, n3, n3);
    n2.random = n2;
    const copy = copyRandomTree(n1);
    expect(describeTree(copy)).toEqual(describeTree(n1));
    expect(describeTree(copy)).toEqual([[1, 1, 2, 2], [2, null, null, 1], [3, null, null, null]]);
    const originals = new Set([n1, n2, n3]);
    for (const n of treeNodes(copy)) expect(originals.has(n)).toBe(false);
  });

  it('handles an empty tree and a single node', () => {
    expect(copyRandomTree(null)).toBeNull();
    const only = new RandomTreeNode(9);
    only.random = only;
    const copy = copyRandomTree(only);
    expect(copy).not.toBe(only);
    expect(copy!.random).toBe(copy);
    expect(copy!.left).toBeNull();
    expect(copy!.right).toBeNull();
  });

  it('matches the original on 200 random trees, without touching it', () => {
    const rnd = mulberry32(454545);
    for (let t = 0; t < 200; t++) {
      const root = randomTree(rnd, Math.floor(rnd() * 30));
      const before = describeTree(root);
      const copy = copyRandomTree(root);
      expect(describeTree(copy)).toEqual(before);
      expect(describeTree(root)).toEqual(before);
      const originals = new Set(treeNodes(root));
      for (const n of treeNodes(copy)) expect(originals.has(n)).toBe(false);
    }
  });

  it('copies a 100,000-deep tree quickly (recursion would overflow the stack)', () => {
    const nodes = Array.from({ length: 100_000 }, (_, i) => new RandomTreeNode(i));
    for (let i = 0; i + 1 < nodes.length; i++) {
      if (i % 2 === 0) nodes[i]!.left = nodes[i + 1]!;
      else nodes[i]!.right = nodes[i + 1]!;
      nodes[i]!.random = nodes[nodes.length - 1 - i]!;
    }
    const root = nodes[0]!;
    const start = performance.now();
    const copy = copyRandomTree(root);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(describeTree(copy)).toEqual(describeTree(root));
  });
});
