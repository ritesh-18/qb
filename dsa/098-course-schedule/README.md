# 098 · Course Schedule

**Topic:** graphs (cycle detection in a directed graph) · **Asked at:** Amazon, Google, Meta, Microsoft, Uber, Atlassian

There are `numCourses` courses, numbered `0` to `numCourses - 1`. Some courses have prerequisites. Decide whether it's possible to finish all of them. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 098                  # your code
npm run test:solution -- 098     # the reference solution
```

---

## L1 · Can every course be finished?

```ts
export function canFinish(numCourses: number, prerequisites: [number, number][]): boolean;
```

- A pair `[a, b]` means you must take course `b` **before** course `a`.
- Return `true` if there is an order in which you can take every course, and `false` otherwise. It's impossible exactly when the prerequisites contain a cycle.
- A course that lists itself (`[2, 2]`) can never be taken.
- Duplicate pairs are allowed and change nothing.
- `numCourses` can be `0` (return `true`).
- Throw a `RangeError` if any course id is not an integer from `0` to `numCourses - 1`.

```ts
canFinish(2, [[1, 0]]);          // true: take 0, then 1
canFinish(2, [[1, 0], [0, 1]]);  // false: each needs the other
```

## L2 · Large inputs without recursion

Same function, but it must handle:

- **100,000 courses in one long chain** (0 before 1 before 2 ...). A recursive depth-first search goes 100,000 calls deep and crashes.
- 100,000 courses with 300,000 prerequisites in well under 1.5 seconds: O(V + E), where V is the number of courses and E the number of prerequisites.

## L3 · Show the cycle

```ts
export function findCycle(numCourses: number, prerequisites: [number, number][]): number[] | null;
```

- If every course can be finished, return `null`.
- Otherwise return **one** cycle as a list of distinct courses `[c0, c1, ..., ck]` where each course is a prerequisite of the next one, and `ck` is a prerequisite of `c0`. In other words, for every consecutive pair `(x, y)`, including `(ck, c0)`, the input contains `[y, x]`.
- Any valid cycle is accepted. A self-loop `[2, 2]` is the cycle `[2]`.
- Same `RangeError` rules as L1, and it must handle a 100,000-course cycle without recursion.

```ts
findCycle(6, [[1, 0], [2, 1], [3, 2], [1, 3], [4, 3], [5, 0]]);
// [1, 2, 3] (or [2, 3, 1], or [3, 1, 2]): 1 before 2, 2 before 3, 3 before 1
```

This is what a build tool or package manager prints when it says "circular dependency detected: a → b → c → a".

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
