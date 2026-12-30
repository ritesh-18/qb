export type Edge = [number, number, number];

/** A small binary min-heap of [distance, node] pairs, stored in two parallel arrays. */
class MinHeap {
  private keys: number[] = [];
  private vals: number[] = [];
  get size(): number {
    return this.keys.length;
  }
  push(key: number, val: number): void {
    const keys = this.keys, vals = this.vals;
    let i = keys.length;
    keys.push(key);
    vals.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p]! <= key) break;
      keys[i] = keys[p]!;
      vals[i] = vals[p]!;
      i = p;
    }
    keys[i] = key;
    vals[i] = val;
  }
  /** Removes the smallest pair and returns it as [key, val]. Call only when size > 0. */
  pop(): [number, number] {
    const keys = this.keys, vals = this.vals;
    const top: [number, number] = [keys[0]!, vals[0]!];
    const lastK = keys.pop()!, lastV = vals.pop()!;
    const n = keys.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && keys[c + 1]! < keys[c]!) c++;
        if (keys[c]! >= lastK) break;
        keys[i] = keys[c]!;
        vals[i] = vals[c]!;
        i = c;
      }
      keys[i] = lastK;
      vals[i] = lastV;
    }
    return top;
  }
}

function checkNode(x: number, n: number, what: string): void {
  if (!Number.isInteger(x) || x < 1 || x > n) throw new RangeError(`${what} ${x} is out of range [1, ${n}]`);
}

/** Dijkstra from k. Returns distances (Infinity = unreachable) and the predecessor of each node. */
function dijkstra(times: Edge[], n: number, k: number): { dist: Float64Array; prev: Int32Array } {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`n must be a positive integer, got ${n}`);
  checkNode(k, n, 'start node');
  // Compressed adjacency lists (CSR): fast and light for hundreds of thousands of edges.
  const head = new Int32Array(n + 2);
  for (const [u, v, w] of times) {
    checkNode(u, n, 'node');
    checkNode(v, n, 'node');
    if (!(w >= 0) || !Number.isFinite(w)) throw new RangeError(`edge weight must be a finite number >= 0, got ${w}`);
    head[u + 1]!++;
  }
  for (let i = 1; i <= n + 1; i++) head[i]! += head[i - 1]!;
  const to = new Int32Array(times.length);
  const wt = new Float64Array(times.length);
  const fill = head.slice();
  for (const [u, v, w] of times) {
    const at = fill[u]!++;
    to[at] = v;
    wt[at] = w;
  }

  const dist = new Float64Array(n + 1).fill(Infinity);
  const prev = new Int32Array(n + 1).fill(-1);
  dist[k] = 0;
  const heap = new MinHeap();
  heap.push(0, k);
  while (heap.size) {
    const [d, u] = heap.pop();
    if (d > dist[u]!) continue; // stale entry: u was already settled with a shorter distance
    for (let e = head[u]!; e < head[u + 1]!; e++) {
      const v = to[e]!;
      const nd = d + wt[e]!;
      if (nd < dist[v]!) {
        dist[v] = nd;
        prev[v] = u;
        heap.push(nd, v);
      }
    }
  }
  return { dist, prev };
}

export function networkDelayTime(times: Edge[], n: number, k: number): number {
  const { dist } = dijkstra(times, n, k);
  let worst = 0;
  for (let i = 1; i <= n; i++) {
    if (dist[i] === Infinity) return -1;
    if (dist[i]! > worst) worst = dist[i]!;
  }
  return worst;
}

export function shortestPath(
  times: Edge[],
  n: number,
  k: number,
  target: number,
): { time: number; path: number[] } | null {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`n must be a positive integer, got ${n}`);
  checkNode(target, n, 'target');
  const { dist, prev } = dijkstra(times, n, k);
  if (dist[target] === Infinity) return null;
  const path: number[] = [];
  for (let v = target; v !== -1; v = prev[v]!) path.push(v);
  return { time: dist[target]!, path: path.reverse() };
}
