export function locate(matrix: number[][], target: number): [number, number] | null {
  const m = matrix.length;
  const n = m === 0 ? 0 : matrix[0]!.length;
  // Treat the matrix as one sorted array of length m*n: index i is cell (i / n, i % n).
  let lo = 0;
  let hi = m * n - 1;
  while (lo <= hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    const r = Math.floor(mid / n);
    const c = mid % n;
    const v = matrix[r]![c]!;
    if (v === target) return [r, c];
    if (v < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return null;
}

export function searchMatrix(matrix: number[][], target: number): boolean {
  return locate(matrix, target) !== null;
}

export function searchMatrixII(matrix: number[][], target: number): boolean {
  const m = matrix.length;
  if (m === 0) return false;
  // Start at the top-right corner: everything to the left is smaller, everything below is larger.
  let r = 0;
  let c = matrix[0]!.length - 1;
  while (r < m && c >= 0) {
    const v = matrix[r]![c]!;
    if (v === target) return true;
    if (v > target) c--; // the whole column below is even larger
    else r++; // the whole row to the left is even smaller
  }
  return false;
}

/** How many cells are <= x. Staircase walk from the bottom-left corner, O(m + n). */
function countLessOrEqual(matrix: number[][], x: number): number {
  const m = matrix.length;
  const n = matrix[0]!.length;
  let r = m - 1;
  let c = 0;
  let count = 0;
  while (r >= 0 && c < n) {
    if (matrix[r]![c]! <= x) {
      count += r + 1; // this cell and everything above it in this column
      c++;
    } else {
      r--;
    }
  }
  return count;
}

export function kthSmallest(matrix: number[][], k: number): number {
  const m = matrix.length;
  const n = m === 0 ? 0 : matrix[0]!.length;
  if (!Number.isInteger(k) || k < 1 || k > m * n) throw new RangeError(`k must be in 1..${m * n}`);
  // Binary search on the VALUE: the smallest x with countLessOrEqual(x) >= k.
  let lo = matrix[0]![0]!;
  let hi = matrix[m - 1]![n - 1]!;
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (countLessOrEqual(matrix, mid) >= k) hi = mid;
    else lo = mid + 1;
  }
  return lo; // always a real cell value: the smallest x reaching count k is one
}
