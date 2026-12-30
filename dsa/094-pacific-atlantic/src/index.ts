// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Edge = 'top' | 'bottom' | 'left' | 'right';

// L1 and L2: cells whose water can reach both the Pacific (top or left edge)
// and the Atlantic (bottom or right edge), as [row, col] pairs in row-major order.
// L2 adds 500 x 500 grids, so it must be O(rows x cols).
export function pacificAtlantic(heights: number[][]): [number, number][] {
  throw new Error('TODO');
}

// L3: any number of oceans, each made of one or more edges. Return the cells that
// can drain into every ocean, in row-major order.
export function drainsToAll(heights: number[][], oceans: Edge[][]): [number, number][] {
  throw new Error('TODO');
}
