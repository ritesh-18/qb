// Reference solution for 091 · Number of Islands.

export function numIslands(grid: number[][]): number {
  const rows = grid.length;
  const cols = rows === 0 ? 0 : grid[0]!.length;
  if (rows === 0 || cols === 0) return 0;

  // A separate "seen" array, so the caller's grid is left untouched.
  const seen = new Uint8Array(rows * cols);
  // Each cell is pushed at most once, so a fixed-size stack is enough.
  const stack = new Int32Array(rows * cols);
  let islands = 0;

  for (let r = 0; r < rows; r++) {
    const row = grid[r]!;
    for (let c = 0; c < cols; c++) {
      const start = r * cols + c;
      if (row[c] !== 1 || seen[start]) continue;
      islands++;
      let top = 0;
      stack[top++] = start;
      seen[start] = 1; // mark when pushed, not when popped, so nothing is pushed twice
      while (top > 0) {
        const cell = stack[--top]!;
        const cr = (cell / cols) | 0;
        const cc = cell - cr * cols;
        if (cr > 0) top = visit(grid, seen, stack, top, cr - 1, cc, cols);
        if (cr + 1 < rows) top = visit(grid, seen, stack, top, cr + 1, cc, cols);
        if (cc > 0) top = visit(grid, seen, stack, top, cr, cc - 1, cols);
        if (cc + 1 < cols) top = visit(grid, seen, stack, top, cr, cc + 1, cols);
      }
    }
  }
  return islands;
}

function visit(
  grid: number[][],
  seen: Uint8Array,
  stack: Int32Array,
  top: number,
  r: number,
  c: number,
  cols: number,
): number {
  const idx = r * cols + c;
  if (grid[r]![c] === 1 && !seen[idx]) {
    seen[idx] = 1;
    stack[top++] = idx;
  }
  return top;
}

export function numIslandsII(rows: number, cols: number, positions: [number, number][]): number[] {
  const parent = new Int32Array(rows * cols).fill(-1); // -1 means water
  const size = new Int32Array(rows * cols);
  const find = (x: number): number => {
    let root = x;
    while (parent[root] !== root) root = parent[root]!;
    while (parent[x] !== root) {
      const next = parent[x]!;
      parent[x] = root; // path compression
      x = next;
    }
    return root;
  };

  let islands = 0;
  const result: number[] = [];
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;

  for (const [r, c] of positions) {
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= rows || c < 0 || c >= cols) {
      throw new RangeError(`position [${r}, ${c}] is outside a ${rows} x ${cols} grid`);
    }
    const idx = r * cols + c;
    if (parent[idx] !== -1) {
      result.push(islands); // already land
      continue;
    }
    parent[idx] = idx;
    size[idx] = 1;
    islands++;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const n = nr * cols + nc;
      if (parent[n] === -1) continue;
      let a = find(idx);
      let b = find(n);
      if (a === b) continue;
      if (size[a]! < size[b]!) [a, b] = [b, a]; // union by size
      parent[b] = a;
      size[a] = size[a]! + size[b]!;
      islands--; // two islands became one
    }
    result.push(islands);
  }
  return result;
}
