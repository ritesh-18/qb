// Reference solution for 096 · Rotting Oranges.

export interface RotOptions {
  /** When true, rot also spreads to the 4 diagonal neighbours. Default false. */
  diagonal?: boolean;
}

const STRAIGHT: readonly (readonly [number, number])[] = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const WITH_DIAGONALS: readonly (readonly [number, number])[] = [
  ...STRAIGHT,
  [-1, -1], [-1, 1], [1, -1], [1, 1],
];

/** Multi-source BFS from every rotten orange. Returns the minute each cell rots (-1 = never/empty). */
function bfsTimes(grid: number[][], diagonal: boolean): { rows: number; cols: number; time: Int32Array } {
  const rows = grid.length;
  const cols = rows === 0 ? 0 : grid[0]!.length;
  const time = new Int32Array(rows * cols).fill(-1);
  const queue = new Int32Array(rows * cols);
  let head = 0;
  let tail = 0;

  // All rotten oranges start at minute 0, together. That's what makes it multi-source.
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r]![c] === 2) {
        time[r * cols + c] = 0;
        queue[tail++] = r * cols + c;
      }
    }
  }

  const dirs = diagonal ? WITH_DIAGONALS : STRAIGHT;
  // FIFO order means cells come out in order of their minute, so the first
  // time we reach a fresh orange is the earliest it can rot.
  while (head < tail) {
    const cell = queue[head++]!;
    const r = (cell / cols) | 0;
    const c = cell - r * cols;
    const next = time[cell]! + 1;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const n = nr * cols + nc;
      if (grid[nr]![nc] === 1 && time[n] === -1) {
        time[n] = next;
        queue[tail++] = n;
      }
    }
  }
  return { rows, cols, time };
}

export function orangesRotting(grid: number[][]): number {
  const { rows, cols, time } = bfsTimes(grid, false);
  let minutes = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r]![c] !== 1) continue;
      const t = time[r * cols + c]!;
      if (t === -1) return -1; // a fresh orange no rotten one can reach
      if (t > minutes) minutes = t;
    }
  }
  return minutes;
}

export function rotTimeline(grid: number[][], options: RotOptions = {}): number[][] {
  const { rows, cols, time } = bfsTimes(grid, options.diagonal ?? false);
  return Array.from({ length: rows }, (_, r) => Array.from(time.subarray(r * cols, r * cols + cols)));
}
