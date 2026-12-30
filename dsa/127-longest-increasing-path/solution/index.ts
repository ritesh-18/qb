export type Cell = [row: number, col: number];

const DR = [1, -1, 0, 0];
const DC = [0, 0, 1, -1];

// For every cell, the length of the longest strictly increasing path that STARTS there.
// Iterative topological order (Kahn's algorithm): no recursion, so no stack overflow.
function longestFrom(matrix: number[][]): { len: Int32Array; m: number; n: number } {
  const m = matrix.length;
  const n = m === 0 ? 0 : matrix[0]!.length;
  const size = m * n;
  const len = new Int32Array(size);
  if (size === 0) return { len, m, n };

  const val = new Float64Array(size);
  for (let r = 0; r < m; r++) for (let c = 0; c < n; c++) val[r * n + c] = matrix[r]![c]!;

  // out[i] = number of strictly larger neighbours. Cells with none are "peaks": length 1.
  const out = new Int32Array(size);
  const queue = new Int32Array(size);
  let tail = 0;
  for (let i = 0; i < size; i++) {
    const r = (i / n) | 0;
    const c = i - r * n;
    let k = 0;
    for (let d = 0; d < 4; d++) {
      const nr = r + DR[d]!;
      const nc = c + DC[d]!;
      if (nr >= 0 && nr < m && nc >= 0 && nc < n && val[nr * n + nc]! > val[i]!) k++;
    }
    out[i] = k;
    if (k === 0) {
      len[i] = 1;
      queue[tail++] = i;
    }
  }

  // Process cells from the peaks downwards. When all larger neighbours of a cell are done,
  // its length is final and it joins the queue.
  for (let head = 0; head < tail; head++) {
    const i = queue[head]!;
    const r = (i / n) | 0;
    const c = i - r * n;
    for (let d = 0; d < 4; d++) {
      const nr = r + DR[d]!;
      const nc = c + DC[d]!;
      if (nr < 0 || nr >= m || nc < 0 || nc >= n) continue;
      const j = nr * n + nc;
      if (val[j]! >= val[i]!) continue; // only smaller neighbours can step up into i
      if (len[i]! + 1 > len[j]!) len[j] = len[i]! + 1;
      out[j] = out[j]! - 1;
      if (out[j] === 0) queue[tail++] = j;
    }
  }
  return { len, m, n };
}

// L1 + L2
export function longestIncreasingPath(matrix: number[][]): number {
  const { len } = longestFrom(matrix);
  let best = 0;
  for (let i = 0; i < len.length; i++) if (len[i]! > best) best = len[i]!;
  return best;
}

// L3
export function longestIncreasingPathCells(matrix: number[][]): Cell[] {
  const { len, m, n } = longestFrom(matrix);
  if (len.length === 0) return [];
  let start = 0;
  for (let i = 1; i < len.length; i++) if (len[i]! > len[start]!) start = i;

  // Follow any larger neighbour whose length is exactly one less.
  const path: Cell[] = [];
  let i = start;
  for (;;) {
    const r = (i / n) | 0;
    const c = i - r * n;
    path.push([r, c]);
    if (len[i] === 1) break;
    for (let d = 0; d < 4; d++) {
      const nr = r + DR[d]!;
      const nc = c + DC[d]!;
      if (nr < 0 || nr >= m || nc < 0 || nc >= n) continue;
      const j = nr * n + nc;
      if (matrix[nr]![nc]! > matrix[r]![c]! && len[j] === len[i]! - 1) {
        i = j;
        break;
      }
    }
  }
  return path;
}
