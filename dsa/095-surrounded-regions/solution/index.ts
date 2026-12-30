// Reference solution for 095 · Surrounded Regions.

export function solve(board: string[][]): void {
  const rows = board.length;
  const cols = rows === 0 ? 0 : board[0]!.length;
  if (rows === 0 || cols === 0) return;

  // 1. Every 'O' connected to the border is safe. Find them with a BFS that starts
  //    from all border 'O' cells at once, and record them in `safe`.
  const safe = new Uint8Array(rows * cols);
  const queue = new Int32Array(rows * cols);
  let head = 0;
  let tail = 0;
  const seed = (r: number, c: number): void => {
    const idx = r * cols + c;
    if (board[r]![c] === 'O' && !safe[idx]) {
      safe[idx] = 1;
      queue[tail++] = idx;
    }
  };
  for (let c = 0; c < cols; c++) {
    seed(0, c);
    seed(rows - 1, c);
  }
  for (let r = 0; r < rows; r++) {
    seed(r, 0);
    seed(r, cols - 1);
  }
  while (head < tail) {
    const cell = queue[head++]!;
    const r = (cell / cols) | 0;
    const c = cell - r * cols;
    if (r > 0) seed(r - 1, c);
    if (r + 1 < rows) seed(r + 1, c);
    if (c > 0) seed(r, c - 1);
    if (c + 1 < cols) seed(r, c + 1);
  }

  // 2. Every other 'O' is surrounded: capture it.
  for (let r = 0; r < rows; r++) {
    const row = board[r]!;
    for (let c = 0; c < cols; c++) {
      if (row[c] === 'O' && !safe[r * cols + c]) row[c] = 'X';
    }
  }
}

export function countClosedRegions(board: readonly (readonly string[])[]): number {
  const rows = board.length;
  const cols = rows === 0 ? 0 : board[0]!.length;
  const seen = new Uint8Array(rows * cols);
  const stack = new Int32Array(rows * cols);
  let closed = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const start = r * cols + c;
      if (board[r]![c] !== 'O' || seen[start]) continue;
      // Flood the whole region (never stop early, or its cells get counted again later)
      // and remember whether any cell sits on the border.
      let touchesBorder = false;
      let top = 0;
      stack[top++] = start;
      seen[start] = 1;
      while (top > 0) {
        const cell = stack[--top]!;
        const cr = (cell / cols) | 0;
        const cc = cell - cr * cols;
        if (cr === 0 || cc === 0 || cr === rows - 1 || cc === cols - 1) touchesBorder = true;
        const push = (nr: number, nc: number): void => {
          const n = nr * cols + nc;
          if (board[nr]![nc] === 'O' && !seen[n]) {
            seen[n] = 1;
            stack[top++] = n;
          }
        };
        if (cr > 0) push(cr - 1, cc);
        if (cr + 1 < rows) push(cr + 1, cc);
        if (cc > 0) push(cr, cc - 1);
        if (cc + 1 < cols) push(cr, cc + 1);
      }
      if (!touchesBorder) closed++;
    }
  }
  return closed;
}
