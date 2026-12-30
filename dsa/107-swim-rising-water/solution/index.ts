function validate(grid: number[][]): { rows: number; cols: number } {
  const rows = grid.length;
  if (rows === 0 || grid[0]!.length === 0) throw new RangeError('grid must have at least one cell');
  const cols = grid[0]!.length;
  for (const row of grid) {
    if (row.length !== cols) throw new RangeError('grid rows must all have the same length');
    for (const x of row) if (!Number.isFinite(x)) throw new RangeError(`cell values must be finite numbers, got ${x}`);
  }
  return { rows, cols };
}

/** Binary min-heap of (key, cell index) pairs in two parallel arrays. */
class MinHeap {
  private keys: number[] = [];
  private vals: number[] = [];
  get size(): number {
    return this.keys.length;
  }
  push(key: number, val: number): void {
    const { keys, vals } = this;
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
  pop(): [number, number] {
    const { keys, vals } = this;
    const top: [number, number] = [keys[0]!, vals[0]!];
    const lk = keys.pop()!, lv = vals.pop()!;
    const n = keys.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && keys[c + 1]! < keys[c]!) c++;
        if (keys[c]! >= lk) break;
        keys[i] = keys[c]!;
        vals[i] = vals[c]!;
        i = c;
      }
      keys[i] = lk;
      vals[i] = lv;
    }
    return top;
  }
}

/**
 * "Minimax" Dijkstra: the cost of a path is the highest cell on it, not the sum.
 * best[cell] = lowest possible "highest cell so far" on any path from the start.
 */
export function swimInWater(grid: number[][]): number {
  const { rows, cols } = validate(grid);
  const total = rows * cols;
  const target = total - 1;
  const best = new Float64Array(total).fill(Infinity);
  const heap = new MinHeap();
  best[0] = grid[0]![0]!;
  heap.push(best[0]!, 0);
  const dr = [1, -1, 0, 0], dc = [0, 0, 1, -1];
  while (heap.size) {
    const [t, cell] = heap.pop();
    if (t > best[cell]!) continue; // stale entry
    if (cell === target) return t;
    const r = Math.floor(cell / cols), c = cell % cols;
    for (let d = 0; d < 4; d++) {
      const nr = r + dr[d]!, nc = c + dc[d]!;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const next = nr * cols + nc;
      const nt = Math.max(t, grid[nr]![nc]!);
      if (nt < best[next]!) {
        best[next] = nt;
        heap.push(nt, next);
      }
    }
  }
  return best[target]!; // unreachable for a valid grid: every cell is connected
}

/**
 * Kruskal-style union-find: sort all neighbour steps by effort and add them cheapest first.
 * The answer is the effort of the step that first connects the start to the end.
 */
export function minimumEffortPath(heights: number[][]): number {
  const { rows, cols } = validate(heights);
  const total = rows * cols;
  if (total === 1) return 0;
  const edges: [number, number, number][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const id = r * cols + c, h = heights[r]![c]!;
      if (c + 1 < cols) edges.push([Math.abs(h - heights[r]![c + 1]!), id, id + 1]);
      if (r + 1 < rows) edges.push([Math.abs(h - heights[r + 1]![c]!), id, id + cols]);
    }
  }
  edges.sort((a, b) => a[0] - b[0]);
  const parent = new Int32Array(total);
  for (let i = 0; i < total; i++) parent[i] = i;
  const find = (x: number): number => {
    while (parent[x]! !== x) {
      parent[x] = parent[parent[x]!]!; // path halving
      x = parent[x]!;
    }
    return x;
  };
  for (const [effort, a, b] of edges) {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[ra] = rb;
    if (find(0) === find(total - 1)) return effort;
  }
  return 0;
}
