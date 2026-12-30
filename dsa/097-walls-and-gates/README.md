# 097 · Walls and Gates

**Topic:** graphs (multi-source BFS) · **Asked at:** Meta, Google, Amazon, Uber, Zillow

A floor plan is a grid of walls, gates and empty rooms. Fill each empty room with the number of steps to its **nearest** gate. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 097                  # your code
npm run test:solution -- 097     # the reference solution
```

---

## Given (in the starter)

```ts
export const INF = 2147483647; // an empty room
export const WALL = -1;
export const GATE = 0;
```

## L1 · Distance to the nearest gate

```ts
export function wallsAndGates(rooms: number[][]): void;
```

- Each cell is `-1` (wall), `0` (gate) or `INF` (empty room).
- You can move up, down, left or right, one step at a time, through rooms and gates but not walls.
- Replace each `INF` with the number of steps to the nearest gate. A room that no gate can reach stays `INF`. Walls and gates keep their values.
- Change `rooms` **in place** (keep the same row arrays) and return nothing.
- An empty grid stays empty.

```ts
const I = INF;
const rooms = [
  [I, -1, 0, I],
  [I, I, I, -1],
  [I, -1, I, -1],
  [0, -1, I, I],
];
wallsAndGates(rooms);
// [[3, -1, 0, 1],
//  [2,  2, 1, -1],
//  [1, -1, 2, -1],
//  [0, -1, 3, 4]]
```

## L2 · Many gates, one pass

Same function, but it must handle an **800 × 800** grid with 800 gates, and a 700 × 700 grid with a gate in every fourth cell, in well under 1.5 seconds. Running a separate search from each gate costs O(gates × rows × cols), which is far too slow. You need O(rows × cols) no matter how many gates there are.

## L3 · Which gate is nearest?

```ts
export interface NearestGate {
  distance: number[][];
  gate: ([number, number] | null)[][];
}
export function nearestGate(rooms: number[][]): NearestGate;
```

- `distance` holds exactly what `wallsAndGates` would write.
- `gate[r][c]` is the `[row, col]` of the nearest gate to cell `(r, c)`:
  - a gate points to itself,
  - walls and unreachable rooms get `null`,
  - **ties**: if several gates are equally near, pick the one with the smallest row, then the smallest column.
- **Don't change `rooms`.** An empty grid returns `{ distance: [], gate: [] }`.

```ts
nearestGate([
  [I, 0, I],
  [0, I, 0],
  [I, 0, I],
]).gate[1][1]; // [0, 1]  (four gates are 1 step away; (0, 1) comes first)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
