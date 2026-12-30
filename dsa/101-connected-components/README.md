# 101 · Number of Connected Components

**Topic:** union-find (disjoint set union), graphs · **Asked at:** Google, Amazon, Meta, LinkedIn, and many backend loops as a warm-up graph question

You get `n` nodes labelled `0` to `n - 1` and a list of undirected edges. Count how many separate groups (connected components) the nodes form. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 101                 # your code
npm run test:solution -- 101    # the reference solution
```

---

## L1 · Count the components

```ts
countComponents(5, [[0, 1], [1, 2], [3, 4]]); // 2   ({0,1,2} and {3,4})
countComponents(4, []);                       // 4   (every node alone)
countComponents(4, [[0, 1], [1, 0], [2, 2]]); // 3   (duplicates and self-loops change nothing)
```

```ts
export type Edge = [number, number];
export function countComponents(n: number, edges: Edge[]): number;
```

- **Input:** `n` is a non-negative integer. Each edge `[a, b]` joins `a` and `b`. Edges may repeat, appear in both directions, or be self-loops (`[2, 2]`).
- **Output:** the number of components. An isolated node is a component of its own. `n = 0` gives `0`.
- **Errors:** throw a `RangeError` if `n` is negative or not an integer, or if an edge mentions a node outside `[0, n)`.
- **Constraints:** up to 200,000 nodes and 300,000 edges.

## L2 · Union-find, with no recursion

Your `countComponents` must handle a path graph of **200,000 nodes** (`0-1-2-...`). A recursive DFS overflows the JavaScript call stack long before that, so either use an explicit stack or union-find.

Also export a reusable union-find class:

```ts
export class UnionFind {
  constructor(n: number);              // RangeError if n is negative or not an integer
  find(x: number): number;             // the representative (root) of x's set
  union(a: number, b: number): boolean;// true if a and b were in different sets and are now joined
  connected(a: number, b: number): boolean;
  get count(): number;                 // the current number of sets
}
```

- `find`, `union` and `connected` throw a `RangeError` for a node outside `[0, n)` or a non-integer.
- Every operation must be **near O(1) amortised**. The tests run 200,000 `union(0, i)` calls followed by 200,000 `connected` calls, which takes O(n²) with a naive union-find. Use **union by size (or rank)** and **path compression**.

## L3 · The count after each edge (a stream)

Edges now arrive one at a time, like friend requests in a social network. After each one, report how many components there are.

```ts
export function componentsAfterEach(n: number, edges: Edge[]): number[];

componentsAfterEach(5, [[0, 1], [2, 3], [1, 0], [1, 2], [4, 4], [3, 4]]);
// [4, 3, 3, 2, 2, 1]
```

- The result has one entry per edge, in order. An empty edge list returns `[]`.
- The same `RangeError` rules apply.
- Total time must stay near O(n + m), not O(m · (n + m)), so don't recount from scratch after each edge.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
