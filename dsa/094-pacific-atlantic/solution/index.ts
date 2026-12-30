// Reference solution for 094 · Pacific Atlantic Water Flow.

export type Edge = 'top' | 'bottom' | 'left' | 'right';

const EDGES: readonly Edge[] = ['top', 'bottom', 'left', 'right'];

export function pacificAtlantic(heights: number[][]): [number, number][] {
  return drainsToAll(heights, [
    ['top', 'left'],
    ['bottom', 'right'],
  ]);
}

export function drainsToAll(heights: number[][], oceans: Edge[][]): [number, number][] {
  if (oceans.length === 0) throw new RangeError('at least one ocean is required');
  for (const ocean of oceans) {
    if (ocean.length === 0) throw new RangeError('an ocean needs at least one edge');
    for (const e of ocean) if (!EDGES.includes(e)) throw new RangeError(`unknown edge: ${String(e)}`);
  }
  const rows = heights.length;
  const cols = rows === 0 ? 0 : heights[0]!.length;
  if (rows === 0 || cols === 0) return [];

  // Flatten heights once so the BFS loops index a typed array.
  const h = new Float64Array(rows * cols);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) h[r * cols + c] = heights[r]![c]!;

  const reachedBy = new Int32Array(rows * cols); // how many oceans each cell drains into
  const seen = new Uint8Array(rows * cols);
  const queue = new Int32Array(rows * cols);

  for (const ocean of oceans) {
    seen.fill(0);
    let head = 0;
    let tail = 0;
    const seed = (idx: number): void => {
      if (!seen[idx]) {
        seen[idx] = 1;
        queue[tail++] = idx;
      }
    };
    // Multi-source: every cell on this ocean's edges starts in the queue.
    for (const e of ocean) {
      if (e === 'top') for (let c = 0; c < cols; c++) seed(c);
      if (e === 'bottom') for (let c = 0; c < cols; c++) seed((rows - 1) * cols + c);
      if (e === 'left') for (let r = 0; r < rows; r++) seed(r * cols);
      if (e === 'right') for (let r = 0; r < rows; r++) seed(r * cols + cols - 1);
    }
    // Walk UPHILL from the ocean: a neighbour at least as high can flow down to us.
    while (head < tail) {
      const cell = queue[head++]!;
      const r = (cell / cols) | 0;
      const c = cell - r * cols;
      const here = h[cell]!;
      const tryCell = (n: number): void => {
        if (!seen[n] && h[n]! >= here) {
          seen[n] = 1;
          queue[tail++] = n;
        }
      };
      if (r > 0) tryCell(cell - cols);
      if (r + 1 < rows) tryCell(cell + cols);
      if (c > 0) tryCell(cell - 1);
      if (c + 1 < cols) tryCell(cell + 1);
    }
    for (let i = 0; i < rows * cols; i++) if (seen[i]) reachedBy[i]!++;
  }

  const result: [number, number][] = [];
  for (let i = 0; i < rows * cols; i++) {
    if (reachedBy[i] === oceans.length) result.push([(i / cols) | 0, i % cols]);
  }
  return result;
}
