export function largestRectangleArea(heights: number[]): number {
  const n = heights.length;
  // Indices of bars with increasing heights. Each waits for the first shorter bar on its right.
  const stack: number[] = [];
  let best = 0;
  for (let i = 0; i <= n; i++) {
    const h = i === n ? 0 : heights[i]!; // a height-0 sentinel flushes the stack at the end
    while (stack.length > 0 && heights[stack[stack.length - 1]!]! >= h) {
      const height = heights[stack.pop()!]!;
      // The bar now on top (or -1) is the first shorter bar on the left.
      const left = stack.length === 0 ? -1 : stack[stack.length - 1]!;
      best = Math.max(best, height * (i - left - 1));
    }
    stack.push(i);
  }
  return best;
}

export function maximalRectangle(grid: number[][]): number {
  if (grid.length === 0) return 0;
  const cols = grid[0]!.length;
  // heights[c] = number of consecutive 1s ending at the current row in column c.
  const heights = new Array<number>(cols).fill(0);
  let best = 0;
  for (const row of grid) {
    if (row.length !== cols) throw new RangeError('grid rows must all have the same length');
    for (let c = 0; c < cols; c++) heights[c] = row[c] === 1 ? heights[c]! + 1 : 0;
    best = Math.max(best, largestRectangleArea(heights));
  }
  return best;
}
