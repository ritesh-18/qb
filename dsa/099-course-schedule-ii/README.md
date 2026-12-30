# 099 · Course Schedule II

**Topic:** graphs (topological sort) · **Asked at:** Amazon, Google, Meta, Microsoft, Airbnb, Uber

There are `numCourses` courses, numbered `0` to `numCourses - 1`, with prerequisites. Return an order in which you can take all of them, or `[]` if that's impossible. This is called a **topological sort**. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 099                  # your code
npm run test:solution -- 099     # the reference solution
```

---

## L1 · A valid course order

```ts
export function findOrder(numCourses: number, prerequisites: [number, number][]): number[];
```

- A pair `[a, b]` means you must take course `b` **before** course `a`.
- Return an array containing every course exactly once, where every course comes after all of its prerequisites. **Any** valid order is accepted; the tests check the rules, not one specific answer.
- If there's no valid order (the prerequisites contain a cycle, including a course that requires itself), return `[]`.
- `numCourses` can be `0` (return `[]`).
- Duplicate pairs are allowed.
- Throw a `RangeError` if any course id is not an integer from `0` to `numCourses - 1`.

```ts
findOrder(2, [[1, 0]]);                          // [0, 1]
findOrder(4, [[1, 0], [2, 0], [3, 1], [3, 2]]);  // [0, 1, 2, 3] or [0, 2, 1, 3]
findOrder(2, [[1, 0], [0, 1]]);                  // []
```

## L2 · Large inputs in linear time

Same function, but it must handle 100,000 courses with 300,000 prerequisites, and a 100,000-course chain, in well under 1.5 seconds: O(V + E). A recursive depth-first search crashes on the chain. Use Kahn's algorithm or an iterative DFS.

## L3 · Semesters

```ts
export function scheduleBySemester(numCourses: number, prerequisites: [number, number][]): number[][];
```

- You can take any number of courses in a semester, but a course can only be taken in a **later** semester than all of its prerequisites.
- Put each course in the **earliest** semester it can go in. Return the list of semesters; each semester lists its courses in **ascending** order.
- The number of semesters you return is the minimum possible (this is the "Parallel Courses" problem).
- If there's a cycle, return `[]`. `numCourses = 0` returns `[]`.
- Same `RangeError` rules as L1, and 100,000 courses must be fast.

```ts
scheduleBySemester(4, [[1, 0], [2, 0], [3, 1], [3, 2]]); // [[0], [1, 2], [3]]
scheduleBySemester(5, [[0, 4]]);                         // [[1, 2, 3, 4], [0]]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
