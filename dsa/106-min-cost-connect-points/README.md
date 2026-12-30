# 106 · Min Cost to Connect All Points

**Topic:** minimum spanning tree (Prim's and Kruskal's algorithms) · **Asked at:** Amazon, Google, Microsoft, Directi

You have points on a grid. Connecting two points with a cable costs their Manhattan distance, `|x1 - x2| + |y1 - y2|`. Find the cheapest way to connect every point, directly or through other points. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 106                 # your code
npm run test:solution -- 106    # the reference solution
```

---

## L1 · Minimum total cost

```ts
export type Point = [number, number];
export function minCostConnectPoints(points: Point[]): number;

minCostConnectPoints([[0, 0], [2, 2], [3, 10], [5, 2], [7, 0]]); // 20
minCostConnectPoints([[-3, -4], [3, 4]]);                        // 14
minCostConnectPoints([]);                                        // 0
```

- Any point can be cabled to any other. The result is the total length of a **minimum spanning tree** (MST): the cheapest set of cables that connects all points.
- Zero or one point costs `0`. Duplicate points are allowed and connect for free.
- Coordinates can be negative and as large as ±1,000,000. Results stay exact.
- **Errors:** throw a `RangeError` if any coordinate is `NaN` or infinite.

## L2 · The dense-graph version of Prim

- Handle **4,000 points** well within the time limit.
- Every pair of points is a possible edge, so there are n(n − 1)/2 edges: about 8 million here. Building and sorting them all (Kruskal) is O(n² log n) time and O(n²) memory, which is too slow and too big.
- Use **Prim's algorithm with a plain array** instead of a heap: keep, for each point outside the tree, the cheapest cable to any point inside it. Each step picks the cheapest outside point with a linear scan, then updates the others. That's O(n²) time and O(n) memory, with no edge list at all.

## L3 · Some cables already exist

Part of the network is already built. Those cables cost nothing.

```ts
export function minCostWithExisting(points: Point[], existing: [number, number][]): number;

const pts: Point[] = [[0, 0], [2, 2], [3, 10], [5, 2], [7, 0]];
minCostWithExisting(pts, [[0, 2]]);                         // 11  (point 0 to point 2 is free)
minCostWithExisting(pts, [[0, 1], [1, 2], [2, 3], [3, 4]]); // 0   (everything is already connected)
```

- Each entry of `existing` is a pair of **point indices** joined by a free cable. Pairs may repeat, form cycles or join a point to itself.
- Return the minimum **extra** cost to connect everything.
- Throw a `RangeError` for an index that isn't an integer in `[0, points.length)`, plus the L1 rules.
- Keep it O(n² + e) time, where e is the number of existing cables.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
