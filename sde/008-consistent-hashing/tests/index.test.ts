import { describe, it, expect } from 'vitest';
import { HashRing, hash32, movedKeys } from '../src/index';

const keys = Array.from({ length: 30_000 }, (_, i) => `user:${i}`);

function ringWith(nodes: string[], virtualNodes?: number) {
  const r = new HashRing({ virtualNodes });
  for (const n of nodes) r.addNode(n);
  return r;
}

function spread(dist: Record<string, number>): number {
  const counts = Object.values(dist);
  return Math.max(...counts) / Math.min(...counts);
}

describe('L1 · the ring', () => {
  it('hash32 is a stable unsigned 32-bit hash', () => {
    expect(hash32('hello')).toBe(hash32('hello'));
    expect(hash32('hello')).not.toBe(hash32('hellp'));
    for (const s of ['', 'a', 'user:1', 'x'.repeat(1000)]) {
      const h = hash32(s);
      expect(Number.isInteger(h)).toBe(true);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(2 ** 32);
    }
  });

  it('an empty ring returns undefined, a single node owns everything', () => {
    const r = new HashRing();
    expect(r.getNode('k')).toBeUndefined();
    r.addNode('only');
    expect(keys.slice(0, 100).every((k) => r.getNode(k) === 'only')).toBe(true);
  });

  it('the same key always maps to the same node', () => {
    const r = ringWith(['a', 'b', 'c']);
    const first = keys.slice(0, 200).map((k) => r.getNode(k));
    const second = keys.slice(0, 200).map((k) => r.getNode(k));
    expect(second).toEqual(first);
    expect(new Set(first).size).toBeGreaterThan(1);
  });

  it('uses the first point clockwise, wrapping around past the end', () => {
    // A hash we control: node points sit at 100 and 200.
    const hash = (s: string) => ({ 'A#0': 100, 'B#0': 200, k50: 50, k100: 100, k150: 150, k250: 250 })[s] ?? 0;
    const r = new HashRing({ hash });
    r.addNode('A');
    r.addNode('B');
    expect(r.getNode('k50')).toBe('A');
    expect(r.getNode('k100')).toBe('A'); // exactly on a point
    expect(r.getNode('k150')).toBe('B');
    expect(r.getNode('k250')).toBe('A'); // wraps around
  });

  it('add and remove report whether anything changed', () => {
    const r = new HashRing();
    expect(r.addNode('a')).toBe(true);
    expect(r.addNode('a')).toBe(false);
    expect(r.nodes()).toEqual(['a']);
    expect(r.removeNode('a')).toBe(true);
    expect(r.removeNode('a')).toBe(false);
    expect(r.getNode('k')).toBeUndefined();
    expect(() => r.addNode('')).toThrow(RangeError);
  });

  it('removing a node only moves the keys that node owned', () => {
    const r = ringWith(['a', 'b', 'c', 'd'], 50);
    const before = keys.map((k) => r.getNode(k));
    r.removeNode('c');
    keys.forEach((k, i) => {
      if (before[i] !== 'c') expect(r.getNode(k)).toBe(before[i]);
      else expect(r.getNode(k)).not.toBe('c');
    });
  });
});

describe('L2 · virtual nodes and evenness', () => {
  it('distribution counts every key and lists every node', () => {
    const r = ringWith(['a', 'b', 'c'], 10);
    const d = r.distribution(keys);
    expect(Object.keys(d).sort()).toEqual(['a', 'b', 'c']);
    expect(Object.values(d).reduce((x, y) => x + y, 0)).toBe(keys.length);
  });

  it('many virtual nodes give a much more even spread than one', () => {
    const nodes = ['node-a', 'node-b', 'node-c', 'node-d'];
    expect(spread(ringWith(nodes, 1).distribution(keys))).toBeGreaterThan(spread(ringWith(nodes, 200).distribution(keys)));
  });

  it('with 200 virtual nodes, every node is within 25% of the average', () => {
    const r = ringWith(['node-a', 'node-b', 'node-c', 'node-d'], 200);
    const mean = keys.length / 4;
    for (const count of Object.values(r.distribution(keys))) {
      expect(count / mean).toBeGreaterThan(0.75);
      expect(count / mean).toBeLessThan(1.25);
    }
  });

  it('removing a node removes all of its virtual nodes', () => {
    const r = ringWith(['a', 'b'], 100);
    r.removeNode('a');
    expect(r.distribution(keys)).toEqual({ b: keys.length });
  });

  it('rejects invalid virtualNodes', () => {
    expect(() => new HashRing({ virtualNodes: 0 })).toThrow(RangeError);
  });
});

describe('L3 · replication and rebalancing', () => {
  it('getNodes returns n distinct physical nodes, starting with the owner', () => {
    const r = ringWith(['a', 'b', 'c', 'd'], 50);
    for (const k of keys.slice(0, 500)) {
      const replicas = r.getNodes(k, 3);
      expect(replicas.length).toBe(3);
      expect(new Set(replicas).size).toBe(3);
      expect(replicas[0]).toBe(r.getNode(k));
    }
  });

  it('getNodes follows the ring clockwise and skips repeated physical nodes', () => {
    const points: Record<string, number> = { 'A#0': 100, 'A#1': 150, 'B#0': 200, 'C#0': 300, k: 90 };
    const r = new HashRing({ virtualNodes: 2, hash: (s) => points[s] ?? 400 + s.length });
    r.addNode('A');
    r.addNode('B');
    r.addNode('C');
    // From 90: A#0 (100), A#1 (150, skipped), B#0 (200), then B#1 / C#1 / C#0 further on
    expect(r.getNodes('k', 2)).toEqual(['A', 'B']);
  });

  it('getNodes caps n at the number of nodes and validates n', () => {
    const r = ringWith(['a', 'b'], 10);
    expect(r.getNodes('k', 5).sort()).toEqual(['a', 'b']);
    expect(new HashRing().getNodes('k', 2)).toEqual([]);
    expect(() => r.getNodes('k', 0)).toThrow(RangeError);
  });

  it('adding a node moves only about 1/N of the keys, all of them to the new node', () => {
    const r = ringWith(['node-a', 'node-b', 'node-c', 'node-d'], 100);
    const before = r.assign(keys);
    r.addNode('node-e');
    const after = r.assign(keys);
    const moved = movedKeys(before, after);
    expect(moved.length / keys.length).toBeGreaterThan(0.1);
    expect(moved.length / keys.length).toBeLessThan(0.3);
    expect(moved.every((k) => after.get(k) === 'node-e')).toBe(true);
  });

  it('movedKeys reports keys whose owner changed, in the original order', () => {
    const before = new Map<string, string | undefined>([['x', 'a'], ['y', 'b'], ['z', 'a']]);
    const after = new Map<string, string | undefined>([['x', 'c'], ['y', 'b'], ['z', 'c']]);
    expect(movedKeys(before, after)).toEqual(['x', 'z']);
  });
});
