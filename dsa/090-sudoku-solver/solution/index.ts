// Reference solution for 090 · Sudoku Solver.

const ALL = 0x1ff; // nine bits: bit d-1 means digit d

// POPCOUNT[m] = number of set bits in a 9-bit mask.
const POPCOUNT = new Uint8Array(512);
for (let m = 1; m < 512; m++) POPCOUNT[m] = POPCOUNT[m >> 1]! + (m & 1);

const boxOf = (r: number, c: number) => Math.floor(r / 3) * 3 + Math.floor(c / 3);

interface State {
  grid: Uint8Array; // 0 = empty, otherwise 1..9
  rows: Uint16Array; // used-digit masks
  cols: Uint16Array;
  boxes: Uint16Array;
}

function checkShape(board: string[][]): void {
  if (board.length !== 9 || board.some((row) => row.length !== 9)) {
    throw new RangeError('board must be 9 x 9');
  }
  for (const row of board) {
    for (const ch of row) {
      if (ch !== '.' && !(ch.length === 1 && ch >= '1' && ch <= '9')) {
        throw new RangeError(`invalid cell ${JSON.stringify(ch)}`);
      }
    }
  }
}

/** Parses the board. Returns null if two givens clash in a row, column or box. */
function parse(board: string[][]): State | null {
  checkShape(board);
  const s: State = {
    grid: new Uint8Array(81),
    rows: new Uint16Array(9),
    cols: new Uint16Array(9),
    boxes: new Uint16Array(9),
  };
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const ch = board[r]![c]!;
      if (ch === '.') continue;
      const d = ch.charCodeAt(0) - 48;
      const bit = 1 << (d - 1);
      const b = boxOf(r, c);
      if ((s.rows[r]! | s.cols[c]! | s.boxes[b]!) & bit) return null;
      s.rows[r]! |= bit;
      s.cols[c]! |= bit;
      s.boxes[b]! |= bit;
      s.grid[r * 9 + c] = d;
    }
  }
  return s;
}

/**
 * Depth-first search that always branches on the empty cell with the fewest candidates (MRV).
 * Calls onSolution for each full grid; stops as soon as onSolution returns true.
 */
function search(s: State, onSolution: () => boolean): boolean {
  let best = -1;
  let bestMask = 0;
  let bestCount = 10;
  for (let i = 0; i < 81; i++) {
    if (s.grid[i] !== 0) continue;
    const r = (i / 9) | 0;
    const c = i % 9;
    const mask = ALL & ~(s.rows[r]! | s.cols[c]! | s.boxes[boxOf(r, c)]!);
    const count = POPCOUNT[mask]!;
    if (count < bestCount) {
      best = i;
      bestMask = mask;
      bestCount = count;
      if (count <= 1) break; // can't do better than a forced (or dead) cell
    }
  }
  if (best === -1) return onSolution(); // no empty cells left
  if (bestCount === 0) return false; // dead end

  const r = (best / 9) | 0;
  const c = best % 9;
  const b = boxOf(r, c);
  let mask = bestMask;
  while (mask !== 0) {
    const bit = mask & -mask;
    mask ^= bit;
    s.rows[r]! |= bit;
    s.cols[c]! |= bit;
    s.boxes[b]! |= bit;
    s.grid[best] = 32 - Math.clz32(bit); // bit index + 1 = digit
    if (search(s, onSolution)) return true;
    s.rows[r]! &= ~bit;
    s.cols[c]! &= ~bit;
    s.boxes[b]! &= ~bit;
    s.grid[best] = 0;
  }
  return false;
}

export function solveSudoku(board: string[][]): boolean {
  const s = parse(board);
  if (!s) return false;
  const solved = search(s, () => true);
  if (!solved) return false; // the search undid every guess, and the caller's board was never touched
  for (let i = 0; i < 81; i++) board[(i / 9) | 0]![i % 9] = String(s.grid[i]);
  return true;
}

export function countSolutions(board: string[][], limit = 2): number {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError('limit must be an integer >= 1');
  const s = parse(board);
  if (!s) return 0;
  let count = 0;
  search(s, () => ++count >= limit);
  return count;
}
