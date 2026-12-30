import { describe, it, expect } from 'vitest';
import { INF, wallsAndGates, nearestGate } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomRooms(rand: () => number, rows: number, cols: number): number[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => {
      const x = rand();
      return x < 0.25 ? -1 : x < 0.35 ? 0 : INF;
    }),
  );
}

// Brute-force reference: a separate BFS from every gate; keep the smallest distance,
// and on ties the gate that comes first in row-major order (gates are tried in that order).
function bruteNearest(rooms: number[][]): { distance: number[][]; gate: ([number, number] | null)[][] } {
  const rows = rooms.length;
  const cols = rows === 0 ? 0 : rooms[0]!.length;
  const distance: number[][] = rooms.map((row) => row.map((v) => (v === -1 ? -1 : v === 0 ? 0 : INF)));
  const gate: ([number, number] | null)[][] = rooms.map((row, r) =>
    row.map((v, c): [number, number] | null => (v === 0 ? [r, c] : null)),
  );
  for (let gr = 0; gr < rows; gr++) {
    for (let gc = 0; gc < cols; gc++) {
      if (rooms[gr]![gc] !== 0) continue;
      const d = rooms.map((row) => row.map(() => -1));
      d[gr]![gc] = 0;
      const queue: [number, number][] = [[gr, gc]];
      for (let i = 0; i < queue.length; i++) {
        const [r, c] = queue[i]!;
        for (const [nr, nc] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]] as const) {
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
          if (rooms[nr]![nc] === -1 || d[nr]![nc] !== -1) continue;
          d[nr]![nc] = d[r]![c]! + 1;
          queue.push([nr, nc]);
          if (rooms[nr]![nc] !== 0 && d[nr]![nc]! < distance[nr]![nc]!) {
            distance[nr]![nc] = d[nr]![nc]!;
            gate[nr]![nc] = [gr, gc];
          }
        }
      }
    }
  }
  return { distance, gate };
}

const I = INF;

describe('L1 · distance to the nearest gate', () => {
  it('fills the example', () => {
    const rooms = [
      [I, -1, 0, I],
      [I, I, I, -1],
      [I, -1, I, -1],
      [0, -1, I, I],
    ];
    wallsAndGates(rooms);
    expect(rooms).toEqual([
      [3, -1, 0, 1],
      [2, 2, 1, -1],
      [1, -1, 2, -1],
      [0, -1, 3, 4],
    ]);
  });

  it('changes the rows in place and returns nothing', () => {
    const rooms = [[0, I, I]];
    const row = rooms[0];
    expect(wallsAndGates(rooms)).toBeUndefined();
    expect(rooms[0]).toBe(row);
    expect(rooms).toEqual([[0, 1, 2]]);
  });

  it('leaves rooms that no gate can reach as INF', () => {
    const rooms = [
      [0, -1, I],
      [-1, -1, I],
    ];
    wallsAndGates(rooms);
    expect(rooms).toEqual([
      [0, -1, I],
      [-1, -1, I],
    ]);
  });

  it('handles empty grids, a grid with no gates and a grid of only gates', () => {
    const empty: number[][] = [];
    wallsAndGates(empty);
    expect(empty).toEqual([]);
    const noGates = [[I, I], [-1, I]];
    wallsAndGates(noGates);
    expect(noGates).toEqual([[I, I], [-1, I]]);
    const gates = [[0, 0], [0, 0]];
    wallsAndGates(gates);
    expect(gates).toEqual([[0, 0], [0, 0]]);
  });

  it('uses the nearest of several gates', () => {
    const rooms = [[0, I, I, I, I, I, 0]];
    wallsAndGates(rooms);
    expect(rooms).toEqual([[0, 1, 2, 3, 2, 1, 0]]);
  });

  it('matches a BFS from every gate on 300 random grids', () => {
    const rand = mulberry32(97);
    for (let t = 0; t < 300; t++) {
      const rooms = randomRooms(rand, 1 + Math.floor(rand() * 10), 1 + Math.floor(rand() * 10));
      const expected = bruteNearest(rooms).distance;
      wallsAndGates(rooms);
      expect(rooms).toEqual(expected);
    }
  });
});

describe('L2 · many gates, one pass', () => {
  it('800 gates along the top of an 800 x 800 grid', () => {
    const n = 800;
    const rooms = Array.from({ length: n }, (_, r) => new Array<number>(n).fill(r === 0 ? 0 : I));
    const start = performance.now();
    wallsAndGates(rooms);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(rooms[n - 1]![0]).toBe(n - 1);
    expect(rooms[400]![123]).toBe(400);
  });

  it('a gate in every 4th cell of a 700 x 700 grid', () => {
    const n = 700;
    const rooms = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => (r % 2 === 0 && c % 2 === 0 ? 0 : I)));
    const start = performance.now();
    wallsAndGates(rooms);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(rooms[1]![1]).toBe(2);
    expect(rooms[n - 1]![n - 1]).toBe(2);
    expect(rooms[0]![1]).toBe(1);
  });

  it('one gate and a long winding corridor', () => {
    const n = 400;
    const rooms = Array.from({ length: n }, (_, r) => {
      if (r % 2 === 0) return new Array<number>(n).fill(I);
      const row = new Array<number>(n).fill(-1);
      row[r % 4 === 1 ? n - 1 : 0] = I;
      return row;
    });
    rooms[0]![0] = 0;
    wallsAndGates(rooms);
    // The corridor ends at (n - 1, 0), after 200 full rows and 200 connecting cells.
    expect(rooms[n - 1]![0]).toBe(200 * n + 200 - 1);
  });

  it('matches the brute force on medium random grids', () => {
    const rand = mulberry32(2097);
    for (let t = 0; t < 5; t++) {
      const rooms = randomRooms(rand, 40, 40);
      const expected = bruteNearest(rooms).distance;
      wallsAndGates(rooms);
      expect(rooms).toEqual(expected);
    }
  });
});

describe('L3 · which gate is nearest?', () => {
  it('reports the nearest gate for each room in the example', () => {
    const rooms = [
      [I, -1, 0, I],
      [I, I, I, -1],
      [I, -1, I, -1],
      [0, -1, I, I],
    ];
    const { gate, distance } = nearestGate(rooms);
    expect(distance[1]![0]).toBe(2);
    expect(gate[1]![0]).toEqual([3, 0]);
    expect(gate[0]![3]).toEqual([0, 2]);
    expect(gate[0]![2]).toEqual([0, 2]); // a gate points to itself
    expect(gate[0]![1]).toBeNull(); // a wall
  });

  it('breaks ties by the smallest row, then the smallest column', () => {
    const rooms = [
      [I, 0, I],
      [0, I, 0],
      [I, 0, I],
    ];
    const { gate } = nearestGate(rooms);
    expect(gate[1]![1]).toEqual([0, 1]);
    expect(gate[2]![2]).toEqual([1, 2]);
    expect(gate[2]![0]).toEqual([1, 0]);
  });

  it('keeps the earliest gate even when it arrives through a later path', () => {
    // Room (1,3) is 2 steps from gate (0,2) and 2 steps from gate (1,5). The BFS can reach it
    // first from either side, but the answer must be the earlier gate in row-major order, (0,2).
    const rooms = [
      [I, I, 0, I, I, I],
      [I, I, I, I, I, 0],
      [I, I, I, I, I, I],
    ];
    const { gate, distance } = nearestGate(rooms);
    expect(distance[1]![3]).toBe(2);
    expect(gate[1]![3]).toEqual([0, 2]);
    expect(gate[2]![4]).toEqual([1, 5]);
  });

  it('returns null for unreachable rooms and does not change the input', () => {
    const rooms = [[0, -1, I]];
    const { gate, distance } = nearestGate(rooms);
    expect(gate).toEqual([[[0, 0], null, null]]);
    expect(distance).toEqual([[0, -1, I]]);
    expect(rooms).toEqual([[0, -1, I]]);
    expect(nearestGate([])).toEqual({ distance: [], gate: [] });
  });

  it('matches a BFS from every gate, including tie-breaks, on random grids', () => {
    const rand = mulberry32(3097);
    for (let t = 0; t < 200; t++) {
      const rooms = randomRooms(rand, 1 + Math.floor(rand() * 9), 1 + Math.floor(rand() * 9));
      expect(nearestGate(rooms)).toEqual(bruteNearest(rooms));
    }
  });
});
