// Reference solution for 097 · Walls and Gates.

/** Given. An empty room that no gate can reach keeps this value. */
export const INF = 2147483647;
export const WALL = -1;
export const GATE = 0;

export interface NearestGate {
  /** Same values wallsAndGates would write: -1 wall, 0 gate, steps, or INF. */
  distance: number[][];
  /** [row, col] of the nearest gate (ties: smallest row, then smallest column), or null for walls and unreachable rooms. */
  gate: ([number, number] | null)[][];
}

/**
 * Multi-source BFS from every gate. `dist` gets the steps to the nearest gate; `src` gets
 * the flat index of the nearest gate, choosing the smallest index (row-major order) on ties.
 */
function bfs(rooms: number[][]): { rows: number; cols: number; dist: Int32Array; src: Int32Array } {
  const rows = rooms.length;
  const cols = rows === 0 ? 0 : rooms[0]!.length;
  const dist = new Int32Array(rows * cols);
  const src = new Int32Array(rows * cols).fill(-1);
  const queue = new Int32Array(rows * cols);
  let head = 0;
  let tail = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const v = rooms[r]![c]!;
      if (v === GATE) {
        dist[idx] = 0;
        src[idx] = idx; // gates are seeded in row-major order
        queue[tail++] = idx;
      } else {
        dist[idx] = v === WALL ? WALL : INF;
      }
    }
  }

  while (head < tail) {
    const u = queue[head++]!;
    const r = (u / cols) | 0;
    const c = u - r * cols;
    const next = dist[u]! + 1;
    const relax = (v: number): void => {
      const dv = dist[v]!;
      // Only rooms still at INF are new. Because gates are seeded in row-major order,
      // each BFS level leaves the queue sorted by gate index, so the FIRST parent to
      // reach v is the one with the earliest gate: ties are broken correctly for free.
      if (dv === INF) {
        dist[v] = next;
        src[v] = src[u]!;
        queue[tail++] = v;
      }
    };
    if (r > 0) relax(u - cols);
    if (r + 1 < rows) relax(u + cols);
    if (c > 0) relax(u - 1);
    if (c + 1 < cols) relax(u + 1);
  }
  return { rows, cols, dist, src };
}

export function wallsAndGates(rooms: number[][]): void {
  const { rows, cols, dist } = bfs(rooms);
  for (let r = 0; r < rows; r++) {
    const row = rooms[r]!;
    for (let c = 0; c < cols; c++) row[c] = dist[r * cols + c]!;
  }
}

export function nearestGate(rooms: number[][]): NearestGate {
  const { rows, cols, dist, src } = bfs(rooms);
  const distance: number[][] = [];
  const gate: ([number, number] | null)[][] = [];
  for (let r = 0; r < rows; r++) {
    const dRow: number[] = [];
    const gRow: ([number, number] | null)[] = [];
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      dRow.push(dist[idx]!);
      const s = src[idx]!;
      gRow.push(s === -1 ? null : [(s / cols) | 0, s % cols]);
    }
    distance.push(dRow);
    gate.push(gRow);
  }
  return { distance, gate };
}
