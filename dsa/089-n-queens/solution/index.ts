// Reference solution for 089 · N-Queens.

function assertSize(n: number): void {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be an integer >= 1');
}

/** Turns a column-per-row array into the '.'/'Q' board format. */
function render(cols: number[]): string[] {
  const n = cols.length;
  return cols.map((c) => '.'.repeat(c) + 'Q' + '.'.repeat(n - c - 1));
}

export function solveNQueens(n: number): string[][] {
  assertSize(n);
  const out: string[][] = [];
  const cols: number[] = [];
  const usedCol = new Array<boolean>(n).fill(false);
  const usedDiag = new Array<boolean>(2 * n).fill(false); // r + c is constant on a "/" diagonal
  const usedAnti = new Array<boolean>(2 * n).fill(false); // r - c + n is constant on a "\" diagonal

  const place = (r: number): void => {
    if (r === n) {
      out.push(render(cols));
      return;
    }
    for (let c = 0; c < n; c++) {
      if (usedCol[c] || usedDiag[r + c] || usedAnti[r - c + n]) continue;
      usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = true;
      cols.push(c);
      place(r + 1);
      cols.pop();
      usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = false;
    }
  };
  place(0);
  return out;
}

export function totalNQueens(n: number): number {
  assertSize(n);
  if (n > 30) throw new RangeError('n must be at most 30 for the bitmask version');
  const full = (1 << n) - 1; // n <= 30, so this fits in a positive 32-bit int
  let count = 0;
  // cols, left, right: bitmasks of columns attacked in the current row.
  const go = (cols: number, left: number, right: number): void => {
    if (cols === full) {
      count++;
      return;
    }
    let free = full & ~(cols | left | right);
    while (free !== 0) {
      const bit = free & -free; // lowest free column
      free ^= bit;
      go(cols | bit, ((left | bit) << 1) & full, (right | bit) >>> 1);
    }
  };
  go(0, 0, 0);
  return count;
}

export function completeQueens(n: number, placed: number[]): number[] | null {
  assertSize(n);
  if (placed.length !== n) throw new RangeError(`placed must have length ${n}`);
  for (const c of placed) {
    if (!Number.isInteger(c) || c < -1 || c >= n) throw new RangeError(`invalid column ${c}`);
  }

  const usedCol = new Array<boolean>(n).fill(false);
  const usedDiag = new Array<boolean>(2 * n).fill(false);
  const usedAnti = new Array<boolean>(2 * n).fill(false);
  // Fixed queens claim their lines up front, so a conflict among them is found immediately.
  for (let r = 0; r < n; r++) {
    const c = placed[r]!;
    if (c === -1) continue;
    if (usedCol[c] || usedDiag[r + c] || usedAnti[r - c + n]) return null;
    usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = true;
  }

  const cols = [...placed];
  // Rows are filled top to bottom and columns tried in increasing order,
  // so the first complete board found is the lexicographically smallest.
  const fill = (r: number): boolean => {
    if (r === n) return true;
    if (placed[r] !== -1) return fill(r + 1);
    for (let c = 0; c < n; c++) {
      if (usedCol[c] || usedDiag[r + c] || usedAnti[r - c + n]) continue;
      usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = true;
      cols[r] = c;
      if (fill(r + 1)) return true;
      usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = false;
    }
    cols[r] = -1;
    return false;
  };
  return fill(0) ? cols : null;
}
