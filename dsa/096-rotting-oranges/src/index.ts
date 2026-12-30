// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// Cells: 0 = empty, 1 = fresh orange, 2 = rotten orange.

// L1 and L2: minutes until no fresh orange is left, or -1 if some never rot.
// Don't change the grid. L2 adds 1000 x 1000 grids that rot for ~2000 minutes.
export function orangesRotting(grid: number[][]): number {
  throw new Error('TODO');
}

export interface RotOptions {
  /** When true, rot also spreads to the 4 diagonal neighbours. Default false. */
  diagonal?: boolean;
}

// L3: the minute each cell becomes rotten (0 for oranges that start rotten),
// or -1 for empty cells and oranges that never rot.
export function rotTimeline(grid: number[][], options?: RotOptions): number[][] {
  throw new Error('TODO');
}
