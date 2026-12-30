// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** Given. An empty room that no gate can reach keeps this value. */
export const INF = 2147483647;
export const WALL = -1;
export const GATE = 0;

// L1 and L2: fill every empty room (INF) with the number of steps to its nearest gate.
// Change `rooms` in place. L2 adds grids with hundreds of gates.
export function wallsAndGates(rooms: number[][]): void {
  throw new Error('TODO');
}

export interface NearestGate {
  /** Same values wallsAndGates would write: -1 wall, 0 gate, steps, or INF. */
  distance: number[][];
  /** [row, col] of the nearest gate (ties: smallest row, then smallest column), or null for walls and unreachable rooms. */
  gate: ([number, number] | null)[][];
}

// L3: distances AND which gate is nearest. Don't change `rooms`.
export function nearestGate(rooms: number[][]): NearestGate {
  throw new Error('TODO');
}
