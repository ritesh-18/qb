// L1 + L2: two pointers. Process the side whose running max is lower:
// its water level is already decided, whatever lies in the middle.
export function trap(heights: number[]): number {
  let i = 0;
  let j = heights.length - 1;
  let leftMax = 0;
  let rightMax = 0;
  let water = 0;
  while (i < j) {
    const hi = heights[i]!;
    const hj = heights[j]!;
    if (hi < hj) {
      if (hi >= leftMax) leftMax = hi;
      else water += leftMax - hi;
      i++;
    } else {
      if (hj >= rightMax) rightMax = hj;
      else water += rightMax - hj;
      j--;
    }
  }
  return water;
}

// L3: a min-heap of (level, cell), seeded with the border. Always expand the
// lowest point of the current "wall": a neighbour fills up to that level.
export function trapRainWater2D(grid: number[][]): number {
  const rows = grid.length;
  if (rows === 0) return 0;
  const cols = grid[0]!.length;
  for (const row of grid) {
    if (row.length !== cols) throw new RangeError('all rows must have the same length');
  }
  if (rows < 3 || cols < 3) return 0;

  const heap = new MinHeap();
  const visited = new Uint8Array(rows * cols);
  const push = (r: number, c: number, level: number) => {
    visited[r * cols + c] = 1;
    heap.push(level, r * cols + c);
  };
  for (let r = 0; r < rows; r++) {
    push(r, 0, grid[r]![0]!);
    push(r, cols - 1, grid[r]![cols - 1]!);
  }
  for (let c = 1; c < cols - 1; c++) {
    push(0, c, grid[0]![c]!);
    push(rows - 1, c, grid[rows - 1]![c]!);
  }

  const dr = [1, -1, 0, 0];
  const dc = [0, 0, 1, -1];
  let water = 0;
  while (heap.size > 0) {
    const [level, cell] = heap.pop();
    const r = Math.floor(cell / cols);
    const c = cell % cols;
    for (let d = 0; d < 4; d++) {
      const nr = r + dr[d]!;
      const nc = c + dc[d]!;
      if (nr < 0 || nc < 0 || nr >= rows || nc >= cols || visited[nr * cols + nc]) continue;
      const h = grid[nr]![nc]!;
      if (h < level) water += level - h;
      push(nr, nc, Math.max(h, level));
    }
  }
  return water;
}

// A small binary min-heap of (key, value) pairs stored in two parallel arrays.
class MinHeap {
  private keys: number[] = [];
  private vals: number[] = [];

  get size(): number {
    return this.keys.length;
  }

  push(key: number, val: number): void {
    const k = this.keys;
    const v = this.vals;
    let i = k.length;
    k.push(key);
    v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p]! <= key) break;
      k[i] = k[p]!;
      v[i] = v[p]!;
      i = p;
    }
    k[i] = key;
    v[i] = val;
  }

  pop(): [number, number] {
    const k = this.keys;
    const v = this.vals;
    const topKey = k[0]!;
    const topVal = v[0]!;
    const lastKey = k.pop()!;
    const lastVal = v.pop()!;
    const n = k.length;
    if (n > 0) {
      let i = 0;
      while (true) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        const m = r < n && k[r]! < k[l]! ? r : l;
        if (k[m]! >= lastKey) break;
        k[i] = k[m]!;
        v[i] = v[m]!;
        i = m;
      }
      k[i] = lastKey;
      v[i] = lastVal;
    }
    return [topKey, topVal];
  }
}
