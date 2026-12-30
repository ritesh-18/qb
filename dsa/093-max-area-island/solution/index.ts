// Reference solution for 093 · Max Area of Island.

interface Labels {
  rows: number;
  cols: number;
  /** label[cell] = island id (1, 2, ...) or 0 for water. */
  label: Int32Array;
  /** area[id] = number of cells in island `id`. area[0] is unused. */
  area: number[];
}

// Flood-fill every island once with an explicit stack, giving each one an id and an area.
function labelIslands(grid: number[][]): Labels {
  const rows = grid.length;
  const cols = rows === 0 ? 0 : grid[0]!.length;
  const label = new Int32Array(rows * cols);
  const area: number[] = [0];
  const stack = new Int32Array(rows * cols);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const start = r * cols + c;
      if (grid[r]![c] !== 1 || label[start] !== 0) continue;
      const id = area.length;
      let size = 0;
      let top = 0;
      stack[top++] = start;
      label[start] = id;
      while (top > 0) {
        const cell = stack[--top]!;
        size++;
        const cr = (cell / cols) | 0;
        const cc = cell - cr * cols;
        const push = (nr: number, nc: number): void => {
          const n = nr * cols + nc;
          if (grid[nr]![nc] === 1 && label[n] === 0) {
            label[n] = id;
            stack[top++] = n;
          }
        };
        if (cr > 0) push(cr - 1, cc);
        if (cr + 1 < rows) push(cr + 1, cc);
        if (cc > 0) push(cr, cc - 1);
        if (cc + 1 < cols) push(cr, cc + 1);
      }
      area.push(size);
    }
  }
  return { rows, cols, label, area };
}

export function maxAreaOfIsland(grid: number[][]): number {
  const { area } = labelIslands(grid);
  let best = 0;
  for (const a of area) best = Math.max(best, a);
  return best;
}

export function largestIslandWithOneFlip(grid: number[][]): number {
  const { rows, cols, label, area } = labelIslands(grid);
  let best = 0;
  for (const a of area) best = Math.max(best, a); // flipping nothing is allowed
  const seenIds: number[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r]![c] === 1) continue;
      // Join the distinct islands around this water cell. An island can touch it
      // from two sides, so de-duplicate the (at most four) ids.
      seenIds.length = 0;
      let total = 1;
      const consider = (nr: number, nc: number): void => {
        const id = label[nr * cols + nc]!;
        if (id !== 0 && !seenIds.includes(id)) {
          seenIds.push(id);
          total += area[id]!;
        }
      };
      if (r > 0) consider(r - 1, c);
      if (r + 1 < rows) consider(r + 1, c);
      if (c > 0) consider(r, c - 1);
      if (c + 1 < cols) consider(r, c + 1);
      best = Math.max(best, total);
    }
  }
  return best;
}
