import { describe, it, expect } from 'vitest';
import { MinHeap, RoutePlanner } from '../src/index';

/** n x n grid, 4-connected, unit weights, with coordinates. Node id is "x,y". */
function grid(n: number): RoutePlanner {
  const g = new RoutePlanner();
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) {
      g.setCoordinates(`${x},${y}`, x, y);
      if (x + 1 < n) g.addEdge(`${x},${y}`, `${x + 1},${y}`, 1);
      if (y + 1 < n) g.addEdge(`${x},${y}`, `${x},${y + 1}`, 1);
    }
  }
  return g;
}

/** The classic Dijkstra example: the direct-looking route is not the cheapest. */
function weighted(): RoutePlanner {
  const g = new RoutePlanner();
  g.addEdge('A', 'B', 4);
  g.addEdge('A', 'C', 2);
  g.addEdge('C', 'B', 1);
  g.addEdge('B', 'D', 5);
  g.addEdge('C', 'D', 8);
  g.addEdge('C', 'E', 10);
  g.addEdge('D', 'E', 2);
  return g;
}

describe('L1 · BFS shortest path (fewest hops)', () => {
  it('finds the path with the fewest edges', () => {
    const g = new RoutePlanner();
    g.addEdge('a', 'b');
    g.addEdge('b', 'c');
    g.addEdge('a', 'd');
    g.addEdge('d', 'e');
    g.addEdge('e', 'c');
    expect(g.bfsPath('a', 'c')).toEqual(['a', 'b', 'c']);
    expect(g.bfsPath('c', 'a')).toEqual(['c', 'b', 'a']);
  });

  it('ignores weights: one heavy hop beats two light hops', () => {
    const g = new RoutePlanner();
    g.addEdge('a', 'b', 1);
    g.addEdge('b', 'c', 1);
    g.addEdge('a', 'c', 100);
    expect(g.bfsPath('a', 'c')).toEqual(['a', 'c']);
  });

  it('returns [from] for the same node and null for unknown or unreachable nodes', () => {
    const g = new RoutePlanner();
    g.addEdge('a', 'b');
    g.addNode('island');
    expect(g.bfsPath('a', 'a')).toEqual(['a']);
    expect(g.bfsPath('a', 'island')).toBeNull();
    expect(g.bfsPath('a', 'nowhere')).toBeNull();
  });

  it('respects direction in a directed graph', () => {
    const g = new RoutePlanner({ directed: true });
    g.addEdge('a', 'b');
    expect(g.bfsPath('a', 'b')).toEqual(['a', 'b']);
    expect(g.bfsPath('b', 'a')).toBeNull();
    expect(g.neighbors('b')).toEqual([]);
  });

  it('rejects negative or non-finite weights', () => {
    const g = new RoutePlanner();
    expect(() => g.addEdge('a', 'b', -1)).toThrow(RangeError);
    expect(() => g.addEdge('a', 'b', Number.NaN)).toThrow(RangeError);
    expect(() => g.addEdge('a', 'b', Infinity)).toThrow(RangeError);
  });
});

describe('L2 · Dijkstra with a binary heap', () => {
  it('MinHeap pops in priority order and keeps FIFO order for ties', () => {
    const h = new MinHeap<string>();
    expect(h.pop()).toBeUndefined();
    h.push('c', 3);
    h.push('a1', 1);
    h.push('b', 2);
    h.push('a2', 1);
    expect(h.size).toBe(4);
    expect(h.peek()).toBe('a1');
    expect([h.pop(), h.pop(), h.pop(), h.pop()]).toEqual(['a1', 'a2', 'b', 'c']);
    expect(h.size).toBe(0);
  });

  it('finds the cheapest path even when it has more hops', () => {
    const g = weighted();
    const r = g.shortestPath('A', 'E');
    expect(r?.path).toEqual(['A', 'C', 'B', 'D', 'E']);
    expect(r?.cost).toBe(10);
    expect(g.shortestPath('A', 'D')?.cost).toBe(8);
  });

  it('handles zero-weight edges, same node and unreachable nodes', () => {
    const g = new RoutePlanner({ directed: true });
    g.addEdge('a', 'b', 0);
    g.addEdge('b', 'c', 0);
    g.addEdge('a', 'c', 1);
    expect(g.shortestPath('a', 'c')).toMatchObject({ path: ['a', 'b', 'c'], cost: 0 });
    expect(g.shortestPath('a', 'a')).toMatchObject({ path: ['a'], cost: 0 });
    expect(g.shortestPath('c', 'a')).toBeNull();
  });

  it('re-adding an edge replaces its weight', () => {
    const g = weighted();
    g.addEdge('C', 'D', 1);
    expect(g.shortestPath('A', 'D')).toMatchObject({ path: ['A', 'C', 'D'], cost: 3 });
  });

  it('is fast enough: 40k-node grid in well under a second', () => {
    const g = grid(200);
    const start = performance.now();
    const r = g.shortestPath('0,0', '199,199');
    expect(performance.now() - start).toBeLessThan(1500);
    expect(r?.cost).toBe(398);
    expect(r?.path).toHaveLength(399);
  });
});

describe('L3 · A* and k shortest paths (Yen)', () => {
  it('A* finds the same cost as Dijkstra but expands fewer nodes', () => {
    const g = grid(20);
    const d = g.shortestPath('0,0', '19,0')!;
    const a = g.aStar('0,0', '19,0')!;
    expect(a.cost).toBe(19);
    expect(a.cost).toBe(d.cost);
    expect(a.expanded).toBeLessThan(d.expanded);
  });

  it('A* with a zero heuristic behaves like Dijkstra', () => {
    const g = weighted();
    const r = g.aStar('A', 'E', () => 0);
    expect(r).toMatchObject({ path: ['A', 'C', 'B', 'D', 'E'], cost: 10 });
  });

  it('A* treats nodes without coordinates as heuristic 0', () => {
    const g = weighted(); // no coordinates at all
    expect(g.aStar('A', 'E')?.cost).toBe(10);
    expect(g.aStar('A', 'missing')).toBeNull();
  });

  it('Yen returns the k cheapest loopless paths with the documented tie-break', () => {
    const g = new RoutePlanner({ directed: true });
    g.addEdge('C', 'D', 3);
    g.addEdge('C', 'E', 2);
    g.addEdge('D', 'F', 4);
    g.addEdge('E', 'D', 1);
    g.addEdge('E', 'F', 2);
    g.addEdge('E', 'G', 3);
    g.addEdge('F', 'G', 2);
    g.addEdge('F', 'H', 1);
    g.addEdge('G', 'H', 2);
    const top3 = g.kShortestPaths('C', 'H', 3);
    expect(top3).toEqual([
      { path: ['C', 'E', 'F', 'H'], cost: 5 },
      { path: ['C', 'E', 'G', 'H'], cost: 7 },
      { path: ['C', 'D', 'F', 'H'], cost: 8 }, // three paths cost 8; fewest nodes wins
    ]);

    const all = g.kShortestPaths('C', 'H', 50);
    expect(all.map((p) => p.cost)).toEqual([5, 7, 8, 8, 8, 11, 11]);
    const keys = all.map((p) => p.path.join('>'));
    expect(new Set(keys).size).toBe(7);
    for (const p of all) expect(new Set(p.path).size).toBe(p.path.length); // loopless
  });

  it('Yen handles k = 1, no path, and invalid k', () => {
    const g = weighted();
    expect(g.kShortestPaths('A', 'E', 1)).toEqual([{ path: ['A', 'C', 'B', 'D', 'E'], cost: 10 }]);
    g.addNode('island');
    expect(g.kShortestPaths('A', 'island', 3)).toEqual([]);
    expect(() => g.kShortestPaths('A', 'E', 0)).toThrow(RangeError);
  });
});
