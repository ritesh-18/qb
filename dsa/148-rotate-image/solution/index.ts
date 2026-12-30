function assertSquare(matrix: unknown[][]): void {
  const n = matrix.length;
  for (const row of matrix) {
    if (row.length !== n) throw new RangeError('matrix must be n x n');
  }
}

/** Transpose in place: swap across the main diagonal. */
function transpose<T>(m: T[][]): void {
  const n = m.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const t = m[i]![j]!;
      m[i]![j] = m[j]![i]!;
      m[j]![i] = t;
    }
  }
}

function reverseRows<T>(m: T[][]): void {
  for (const row of m) row.reverse();
}

/** Rotate 90 degrees clockwise, in place: transpose, then mirror each row. */
export function rotate<T>(matrix: T[][]): void {
  assertSquare(matrix);
  transpose(matrix);
  reverseRows(matrix);
}

// L2
/** Rotate by k quarter turns clockwise (negative k = counter-clockwise), in place, O(1) extra space. */
export function rotateTimes<T>(matrix: T[][], k: number): void {
  if (!Number.isInteger(k)) throw new RangeError('k must be an integer');
  assertSquare(matrix);
  const turns = ((k % 4) + 4) % 4;
  if (turns === 0) return;
  if (turns === 2) {
    // 180 degrees: reverse the order of rows (by swapping contents) and each row.
    const n = matrix.length;
    for (let i = 0; i < n; i++) matrix[i]!.reverse();
    for (let top = 0, bottom = n - 1; top < bottom; top++, bottom--) {
      const a = matrix[top]!;
      const b = matrix[bottom]!;
      for (let j = 0; j < n; j++) {
        const t = a[j]!;
        a[j] = b[j]!;
        b[j] = t;
      }
    }
    return;
  }
  if (turns === 1) {
    rotate(matrix);
    return;
  }
  // 270 clockwise = 90 counter-clockwise: mirror each row, then transpose.
  reverseRows(matrix);
  transpose(matrix);
}

// L3
/** Rotate an m x n matrix 90 degrees clockwise into a new n x m matrix. The input is not modified. */
export function rotateRect<T>(matrix: T[][]): T[][] {
  const m = matrix.length;
  if (m === 0) return [];
  const n = matrix[0]!.length;
  for (const row of matrix) if (row.length !== n) throw new RangeError('rows must all have the same length');
  const out: T[][] = [];
  for (let c = 0; c < n; c++) {
    const row: T[] = new Array<T>(m);
    for (let r = 0; r < m; r++) row[r] = matrix[m - 1 - r]![c]!;
    out.push(row);
  }
  return out;
}
