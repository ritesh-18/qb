import { describe, it, expect } from 'vitest';
import { UnionFind, processOffline, type OfflineOp } from '../src/index';

describe('L1 · union, find, connected', () => {
  it('connects nodes through unions, transitively', () => {
    const uf = new UnionFind(5);
    uf.union(0, 1);
    uf.union(1, 2);
    expect(uf.connected(0, 2)).toBe(true);
    expect(uf.connected(0, 3)).toBe(false);
    expect(uf.find(0)).toBe(uf.find(2));
  });

  it('union returns false when the nodes are already connected', () => {
    const uf = new UnionFind(3);
    expect(uf.union(0, 1)).toBe(true);
    expect(uf.union(1, 0)).toBe(false);
    expect(uf.union(2, 2)).toBe(false);
  });

  it('every node starts in its own set', () => {
    const uf = new UnionFind(4);
    for (let i = 0; i < 4; i++) expect(uf.find(i)).toBe(i);
  });

  it('throws RangeError for invalid n and out-of-range nodes', () => {
    expect(() => new UnionFind(-1)).toThrow(RangeError);
    expect(() => new UnionFind(2.5)).toThrow(RangeError);
    const uf = new UnionFind(3);
    expect(() => uf.find(3)).toThrow(RangeError);
    expect(() => uf.union(-1, 0)).toThrow(RangeError);
  });

  it('handles a 200k-node chain quickly without stack overflow', () => {
    const n = 200_000;
    const uf = new UnionFind(n);
    const start = performance.now();
    for (let i = 1; i < n; i++) uf.union(i - 1, i);
    for (let i = 0; i < n; i += 7) expect(uf.connected(0, i)).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L2 · counting components and sizes', () => {
  it('count starts at n and drops only on real merges', () => {
    const uf = new UnionFind(5);
    expect(uf.count).toBe(5);
    uf.union(0, 1);
    uf.union(1, 0);
    uf.union(3, 4);
    expect(uf.count).toBe(3);
  });

  it('sizeOf returns the size of the component containing a node', () => {
    const uf = new UnionFind(6);
    uf.union(0, 1);
    uf.union(2, 1);
    uf.union(4, 5);
    expect(uf.sizeOf(0)).toBe(3);
    expect(uf.sizeOf(2)).toBe(3);
    expect(uf.sizeOf(5)).toBe(2);
    expect(uf.sizeOf(3)).toBe(1);
  });

  it('largest returns the biggest component size', () => {
    const uf = new UnionFind(7);
    uf.union(0, 1);
    uf.union(2, 3);
    uf.union(3, 4);
    uf.union(4, 5);
    expect(uf.largest()).toBe(4);
  });

  it('an empty network has no components', () => {
    const uf = new UnionFind(0);
    expect(uf.count).toBe(0);
    expect(uf.largest()).toBe(0);
  });

  it('merging two big components gives the combined size', () => {
    const uf = new UnionFind(10);
    for (let i = 1; i < 5; i++) uf.union(0, i);
    for (let i = 6; i < 10; i++) uf.union(5, i);
    uf.union(9, 4);
    expect(uf.sizeOf(0)).toBe(10);
    expect(uf.count).toBe(1);
  });
});

describe('L3 · offline edge removals', () => {
  it('answers connectivity before and after a cut', () => {
    const ops: OfflineOp[] = [
      { kind: 'connected', a: 0, b: 2 },
      { kind: 'cut', a: 1, b: 2 },
      { kind: 'connected', a: 0, b: 2 },
      { kind: 'connected', a: 0, b: 1 },
    ];
    expect(processOffline(3, [[0, 1], [1, 2]], ops)).toEqual([true, false, true]);
  });

  it('answers count queries as edges are cut', () => {
    const ops: OfflineOp[] = [
      { kind: 'count' },
      { kind: 'cut', a: 0, b: 1 },
      { kind: 'count' },
      { kind: 'cut', a: 2, b: 3 },
      { kind: 'count' },
    ];
    expect(processOffline(4, [[0, 1], [1, 2], [2, 3]], ops)).toEqual([1, 2, 3]);
  });

  it('a cycle survives one cut', () => {
    const ops: OfflineOp[] = [
      { kind: 'cut', a: 0, b: 1 },
      { kind: 'connected', a: 0, b: 1 },
      { kind: 'cut', a: 2, b: 0 },
      { kind: 'connected', a: 0, b: 1 },
    ];
    expect(processOffline(3, [[0, 1], [1, 2], [2, 0]], ops)).toEqual([true, false]);
  });

  it('parallel edges: cutting one copy keeps the link up', () => {
    const ops: OfflineOp[] = [
      { kind: 'cut', a: 1, b: 0 },
      { kind: 'connected', a: 0, b: 1 },
      { kind: 'cut', a: 0, b: 1 },
      { kind: 'connected', a: 0, b: 1 },
    ];
    expect(processOffline(2, [[0, 1], [0, 1]], ops)).toEqual([true, false]);
  });

  it('throws when cutting an edge that does not exist', () => {
    expect(() => processOffline(3, [[0, 1]], [{ kind: 'cut', a: 1, b: 2 }])).toThrow(/edge/);
    expect(() =>
      processOffline(2, [[0, 1]], [
        { kind: 'cut', a: 0, b: 1 },
        { kind: 'cut', a: 0, b: 1 },
      ]),
    ).toThrow(/edge/);
  });

  it('matches a brute-force BFS on a random network', () => {
    let seed = 42;
    const rand = (m: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % m;
    };
    const n = 30;
    const edges: Array<[number, number]> = [];
    for (let i = 0; i < 60; i++) edges.push([rand(n), rand(n)]);
    const live = edges.map((e) => [...e] as [number, number]);
    const ops: OfflineOp[] = [];
    const expected: boolean[] = [];
    const bfs = (a: number, b: number) => {
      const seen = new Set([a]);
      const q = [a];
      while (q.length) {
        const x = q.shift()!;
        for (const [u, v] of live) {
          const y = u === x ? v : v === x ? u : -1;
          if (y >= 0 && !seen.has(y)) { seen.add(y); q.push(y); }
        }
      }
      return seen.has(b);
    };
    for (let step = 0; step < 50; step++) {
      if (step % 2 === 0 && live.length) {
        const [a, b] = live.splice(rand(live.length), 1)[0]!;
        ops.push({ kind: 'cut', a, b });
      } else {
        const a = rand(n), b = rand(n);
        ops.push({ kind: 'connected', a, b });
        expected.push(bfs(a, b));
      }
    }
    expect(processOffline(n, edges, ops)).toEqual(expected);
  });
});
