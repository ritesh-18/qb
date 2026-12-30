export interface PathResult {
  path: string[];
  cost: number;
  /** How many nodes were settled (popped from the heap for the first time). */
  expanded: number;
}

export interface RankedPath {
  path: string[];
  cost: number;
}

export type Heuristic = (node: string, goal: string) => number;

/** Binary min-heap. Equal priorities come out in insertion order (FIFO). */
export class MinHeap<T> {
  private items: { value: T; priority: number; seq: number }[] = [];
  private seq = 0;

  get size(): number {
    return this.items.length;
  }

  push(value: T, priority: number): void {
    this.items.push({ value, priority, seq: this.seq++ });
    this.up(this.items.length - 1);
  }

  peek(): T | undefined {
    return this.items[0]?.value;
  }

  pop(): T | undefined {
    const top = this.items[0];
    if (!top) return undefined;
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      this.down(0);
    }
    return top.value;
  }

  private less(i: number, j: number): boolean {
    const a = this.items[i]!;
    const b = this.items[j]!;
    return a.priority < b.priority || (a.priority === b.priority && a.seq < b.seq);
  }

  private swap(i: number, j: number): void {
    const t = this.items[i]!;
    this.items[i] = this.items[j]!;
    this.items[j] = t;
  }

  private up(i: number): void {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(i, p)) break;
      this.swap(i, p);
      i = p;
    }
  }

  private down(i: number): void {
    const n = this.items.length;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < n && this.less(l, m)) m = l;
      if (r < n && this.less(r, m)) m = r;
      if (m === i) return;
      this.swap(i, m);
      i = m;
    }
  }
}

const edgeKey = (a: string, b: string) => `${a}\u0000${b}`;

function comparePaths(a: RankedPath, b: RankedPath): number {
  if (a.cost !== b.cost) return a.cost - b.cost;
  if (a.path.length !== b.path.length) return a.path.length - b.path.length;
  const ka = a.path.join(',');
  const kb = b.path.join(',');
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}

export class RoutePlanner {
  private readonly adj = new Map<string, Map<string, number>>();
  private readonly coords = new Map<string, { x: number; y: number }>();
  private readonly directed: boolean;

  constructor(options: { directed?: boolean } = {}) {
    this.directed = options.directed ?? false;
  }

  addNode(node: string): void {
    if (!this.adj.has(node)) this.adj.set(node, new Map());
  }

  addEdge(from: string, to: string, weight = 1): void {
    if (!Number.isFinite(weight) || weight < 0) {
      throw new RangeError('weight must be a finite number >= 0');
    }
    this.addNode(from);
    this.addNode(to);
    this.adj.get(from)!.set(to, weight); // re-adding replaces the weight
    if (!this.directed) this.adj.get(to)!.set(from, weight);
  }

  neighbors(node: string): string[] {
    return [...(this.adj.get(node)?.keys() ?? [])];
  }

  // ---- L1 ----

  bfsPath(from: string, to: string): string[] | null {
    if (!this.adj.has(from) || !this.adj.has(to)) return null;
    const parent = new Map<string, string | null>([[from, null]]);
    const queue = [from];
    let head = 0; // index pointer: Array.shift() would be O(n)
    while (head < queue.length) {
      const cur = queue[head++]!;
      if (cur === to) return this.rebuild(parent, to);
      for (const next of this.adj.get(cur)!.keys()) {
        if (!parent.has(next)) {
          parent.set(next, cur); // mark when enqueued, not when dequeued
          queue.push(next);
        }
      }
    }
    return null;
  }

  // ---- L2 ----

  shortestPath(from: string, to: string): PathResult | null {
    return this.search(from, to, () => 0);
  }

  // ---- L3 ----

  setCoordinates(node: string, x: number, y: number): void {
    this.addNode(node);
    this.coords.set(node, { x, y });
  }

  aStar(from: string, to: string, heuristic?: Heuristic): PathResult | null {
    const h: Heuristic =
      heuristic ??
      ((a, b) => {
        const p = this.coords.get(a);
        const q = this.coords.get(b);
        return p && q ? Math.hypot(p.x - q.x, p.y - q.y) : 0;
      });
    return this.search(from, to, (n) => h(n, to));
  }

  /** Yen's algorithm: up to k loopless paths, cheapest first. */
  kShortestPaths(from: string, to: string, k: number): RankedPath[] {
    if (!Number.isInteger(k) || k < 1) throw new RangeError('k must be an integer >= 1');
    const first = this.search(from, to, () => 0);
    if (!first) return [];
    const found: RankedPath[] = [{ path: first.path, cost: first.cost }];
    const candidates: RankedPath[] = [];
    const seen = new Set([first.path.join('\u0001')]);

    while (found.length < k) {
      const prev = found[found.length - 1]!.path;
      for (let i = 0; i < prev.length - 1; i++) {
        const spur = prev[i]!;
        const root = prev.slice(0, i + 1);
        // Block the next edge of every accepted path that shares this root,
        // so the spur search is forced to find something new.
        const bannedEdges = new Set<string>();
        for (const p of found) {
          if (p.path.length > i + 1 && root.every((n, j) => p.path[j] === n)) {
            bannedEdges.add(edgeKey(p.path[i]!, p.path[i + 1]!));
          }
        }
        const bannedNodes = new Set(root.slice(0, -1)); // keeps paths loopless
        const spurPath = this.search(spur, to, () => 0, bannedNodes, bannedEdges);
        if (!spurPath) continue;
        const path = [...root.slice(0, -1), ...spurPath.path];
        const key = path.join('\u0001');
        if (seen.has(key)) continue;
        seen.add(key);
        candidates.push({ path, cost: this.pathCost(root) + spurPath.cost });
      }
      if (candidates.length === 0) break;
      candidates.sort(comparePaths);
      found.push(candidates.shift()!);
    }
    return found;
  }

  // ---- internals ----

  /** Dijkstra when h is 0, A* otherwise. */
  private search(
    from: string,
    to: string,
    h: (node: string) => number,
    bannedNodes: Set<string> = new Set(),
    bannedEdges: Set<string> = new Set(),
  ): PathResult | null {
    if (!this.adj.has(from) || !this.adj.has(to)) return null;
    const dist = new Map<string, number>([[from, 0]]);
    const parent = new Map<string, string | null>([[from, null]]);
    const done = new Set<string>();
    const heap = new MinHeap<string>();
    heap.push(from, h(from));
    let expanded = 0;

    while (heap.size > 0) {
      const cur = heap.pop()!;
      if (done.has(cur)) continue; // stale heap entry (lazy decrease-key)
      done.add(cur);
      expanded++;
      if (cur === to) return { path: this.rebuild(parent, to), cost: dist.get(to)!, expanded };
      const d = dist.get(cur)!;
      for (const [next, w] of this.adj.get(cur)!) {
        if (done.has(next) || bannedNodes.has(next) || bannedEdges.has(edgeKey(cur, next))) continue;
        const nd = d + w;
        const old = dist.get(next);
        if (old === undefined || nd < old) {
          dist.set(next, nd);
          parent.set(next, cur);
          heap.push(next, nd + h(next));
        }
      }
    }
    return null;
  }

  private rebuild(parent: Map<string, string | null>, to: string): string[] {
    const path: string[] = [];
    for (let n: string | null = to; n !== null; n = parent.get(n) ?? null) path.push(n);
    return path.reverse();
  }

  private pathCost(path: string[]): number {
    let cost = 0;
    for (let i = 0; i + 1 < path.length; i++) cost += this.adj.get(path[i]!)!.get(path[i + 1]!)!;
    return cost;
  }
}
