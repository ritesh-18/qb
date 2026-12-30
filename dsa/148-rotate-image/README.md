# 148 · Rotate Image

**Topic:** matrix · **Asked at:** Amazon, Microsoft, Apple, Adobe, Google

Rotate a square matrix (an "image" of pixels) 90 degrees clockwise, **in place**: change the matrix you were given instead of building a new one. Then support any number of quarter turns, and rectangular matrices. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 148                  # your code
npm run test:solution -- 148     # the reference solution
```

**Input:** a matrix as an array of rows, `matrix[row][col]`. Cells can be any type (numbers in most tests, strings in one).

**Constraints:** n up to 1,500 (2.25 million cells).

---

## L1 · Rotate 90 degrees clockwise, in place

```ts
const m = [
  [1, 2, 3],
  [4, 5, 6],
  [7, 8, 9],
];
rotate(m);
// m is now
// [7, 4, 1],
// [8, 5, 2],
// [9, 6, 3]
```

```ts
export function rotate<T>(matrix: T[][]): void;
```

- The first row becomes the last column, the second row the second-to-last column, and so on. In formula form: the cell at `[r][c]` moves to `[c][n − 1 − r]`.
- `[]` and `[[x]]` stay as they are.
- If the matrix isn't square (any row whose length differs from the number of rows), throw a `RangeError`.

## L2 · Truly in place, any number of turns

- **O(1) extra space.** The tests check that after `rotate`, `matrix[i]` is still the **same array object** it was before, for every i. So you can't build new rows and assign them, or copy the matrix. Move values between existing cells.
- Add:

```ts
export function rotateTimes<T>(matrix: T[][], k: number): void;
```

- Rotates by `k` quarter turns clockwise. Negative `k` turns counter-clockwise. Any integer is allowed, including huge ones (`k = 1_000_002` is two turns). Non-integer `k` throws a `RangeError`.
- Same in-place rules as `rotate`: row arrays keep their identity.
- A 1,500 × 1,500 matrix must rotate well within 1.5 seconds. Doing three separate 90-degree turns for `k = 3` works but is wasteful; a 180-degree turn and a counter-clockwise turn each have a direct one-pass form.

## L3 · Rectangular matrices

```ts
export function rotateRect<T>(matrix: T[][]): T[][];

rotateRect([[1, 2, 3],
            [4, 5, 6]]);   // [[4, 1], [5, 2], [6, 3]]   2 x 3 becomes 3 x 2
```

- An m × n matrix rotated clockwise is n × m, so it can't be done in place. Return a **new** matrix and leave the input unchanged.
- `rotateRect([])` returns `[]`. Rows of different lengths throw a `RangeError`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
