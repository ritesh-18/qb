function assertRectangular(matrix: number[][]): number {
  const cols = matrix.length === 0 ? 0 : matrix[0]!.length;
  for (const row of matrix) if (row.length !== cols) throw new RangeError('rows must all have the same length');
  return cols;
}

/**
 * O(1) extra space: row 0 and column 0 record which rows and columns must be zeroed.
 * Two booleans remember whether row 0 and column 0 themselves held a zero, because their
 * cells are about to be overwritten with markers.
 */
export function setZeroes(matrix: number[][]): void {
  const rows = matrix.length;
  const cols = assertRectangular(matrix);
  if (rows === 0 || cols === 0) return;

  let firstRowZero = false;
  let firstColZero = false;
  for (let c = 0; c < cols; c++) if (matrix[0]![c] === 0) firstRowZero = true;
  for (let r = 0; r < rows; r++) if (matrix[r]![0] === 0) firstColZero = true;

  // 1. Record markers for the inner cells.
  for (let r = 1; r < rows; r++) {
    const row = matrix[r]!;
    for (let c = 1; c < cols; c++) {
      if (row[c] === 0) {
        matrix[0]![c] = 0;
        row[0] = 0;
      }
    }
  }
  // 2. Zero inner cells using the markers (row 0 and column 0 are still markers here).
  for (let r = 1; r < rows; r++) {
    const row = matrix[r]!;
    const rowMarked = row[0] === 0;
    for (let c = 1; c < cols; c++) if (rowMarked || matrix[0]![c] === 0) row[c] = 0;
  }
  // 3. Finally the marker row and column themselves.
  if (firstRowZero) matrix[0]!.fill(0);
  if (firstColZero) for (let r = 0; r < rows; r++) matrix[r]![0] = 0;
}

// L3
/**
 * One step of Conway's Game of Life, in place.
 * Bit 0 holds the current state and bit 1 the next state, so neighbours still read the old value.
 */
export function gameOfLife(board: number[][]): void {
  const rows = board.length;
  const cols = assertRectangular(board);
  for (const row of board) {
    for (const v of row) if (v !== 0 && v !== 1) throw new RangeError('cells must be 0 or 1');
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let live = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) live += board[nr]![nc]! & 1;
        }
      }
      const alive = board[r]![c]! & 1;
      if ((alive && (live === 2 || live === 3)) || (!alive && live === 3)) board[r]![c]! |= 2;
    }
  }
  for (const row of board) for (let c = 0; c < cols; c++) row[c] = row[c]! >> 1;
}
