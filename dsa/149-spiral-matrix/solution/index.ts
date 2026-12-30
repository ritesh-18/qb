export type Cell = [row: number, col: number];

export function spiralOrder<T>(matrix: T[][]): T[] {
  const rows = matrix.length;
  if (rows === 0) return [];
  const cols = matrix[0]!.length;
  for (const row of matrix) if (row.length !== cols) throw new RangeError('rows must all have the same length');
  const out: T[] = [];
  let top = 0;
  let bottom = rows - 1;
  let left = 0;
  let right = cols - 1;
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c++) out.push(matrix[top]![c]!);
    top++;
    for (let r = top; r <= bottom; r++) out.push(matrix[r]![right]!);
    right--;
    if (top <= bottom) {
      // Only walk the bottom row if it is not the row we just walked.
      for (let c = right; c >= left; c--) out.push(matrix[bottom]![c]!);
      bottom--;
    }
    if (left <= right) {
      for (let r = bottom; r >= top; r--) out.push(matrix[r]![left]!);
      left++;
    }
  }
  return out;
}

// L2
/** Cells visited before reaching ring `layer`: everything outside the inner (rows-2L) x (cols-2L) block. */
function cellsBefore(rows: number, cols: number, layer: number): number {
  return rows * cols - (rows - 2 * layer) * (cols - 2 * layer);
}

export function spiralCellAt(rows: number, cols: number, k: number): Cell {
  for (const [name, v] of [['rows', rows], ['cols', cols]] as const) {
    if (!Number.isSafeInteger(v) || v < 1) throw new RangeError(`${name} must be a positive integer`);
  }
  if (!Number.isSafeInteger(rows * cols)) throw new RangeError('grid too large');
  if (!Number.isInteger(k) || k < 0 || k >= rows * cols) throw new RangeError('k out of range');

  // Largest ring L with cellsBefore(L) <= k. Rings exist for L = 0 .. ceil(min/2) - 1.
  let lo = 0;
  let hi = Math.ceil(Math.min(rows, cols) / 2) - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cellsBefore(rows, cols, mid) <= k) lo = mid;
    else hi = mid - 1;
  }
  const L = lo;
  let o = k - cellsBefore(rows, cols, L);
  const h = rows - 2 * L;
  const w = cols - 2 * L;
  if (h === 1) return [L, L + o];
  if (w === 1) return [L + o, L];
  if (o < w) return [L, L + o]; // top row, left to right
  o -= w;
  if (o < h - 1) return [L + 1 + o, L + w - 1]; // right column, downwards
  o -= h - 1;
  if (o < w - 1) return [L + h - 1, L + w - 2 - o]; // bottom row, right to left
  o -= w - 1;
  return [L + h - 2 - o, L]; // left column, upwards
}

// L3
export function generateSpiral(rows: number, cols: number): number[][] {
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 0 || cols < 0) {
    throw new RangeError('rows and cols must be non-negative integers');
  }
  if (rows === 0 || cols === 0) return [];
  const out = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  const DR = [0, 1, 0, -1];
  const DC = [1, 0, -1, 0];
  let r = 0;
  let c = 0;
  let d = 0;
  for (let v = 1; v <= rows * cols; v++) {
    out[r]![c] = v;
    const nr = r + DR[d]!;
    const nc = c + DC[d]!;
    // Turn right when the next cell is outside the grid or already filled.
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || out[nr]![nc] !== 0) d = (d + 1) % 4;
    r += DR[d]!;
    c += DC[d]!;
  }
  return out;
}
