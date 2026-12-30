# 032 · Search a 2D Matrix: Solution and analysis

## Why interviewers ask this

- **It checks whether you can see through the shape of the data.** The matrix looks two-dimensional, but in L1 it's really one sorted list folded into rows. Candidates who spot that write a single binary search. Candidates who don't write two nested searches with more edge cases.
- **Index arithmetic is a real skill.** Converting between a flat index and `(row, col)` with `/` and `%` is the same arithmetic used for images (pixel buffers), row-major arrays in NumPy, and paged storage.
- **L3 is a different problem wearing the same clothes.** When only rows and columns are sorted, binary search on positions stops working, and the elegant answer is the "staircase" walk. Recognising when a technique *doesn't* apply is what separates SDE-2 from SDE-1.

**At SDE-2 level, they expect you to:** solve L1 with one binary search in under 10 minutes, explain the index mapping clearly, and solve L3's search with the staircase without hints. `kthSmallest` is a strong bonus.

## The key idea

In L1, reading the matrix row by row gives one sorted array of length `m·n`. Flat index `i` lives at row `i / n` (rounded down), column `i % n`.

```
 matrix (n = 4)                flat index
 [ 1,  3,  5,  7]              0  1  2  3
 [10, 11, 16, 20]   ───►       4  5  6  7
 [23, 30, 34, 60]              8  9 10 11

 flat 6  →  row 6 / 4 = 1, col 6 % 4 = 2  →  16
```

So you do a normal binary search over `0 .. m·n − 1`, converting `mid` to a cell each time. You never build the flat array.

For L3, stand in the **top-right corner**. Everything to your left is smaller and everything below you is larger. If the value is too big, the whole column below is too big as well, so move left. If it's too small, the whole row to the left is too small too, so move down. Each step removes a row or a column.

```
 target 5:  start at 11 (too big) → 7 (too big) → 4 (too small) → 5 found
 [ 1,  4,  7, 11]
 [ 2,  5,  8, 12]
 [ 3,  6,  9, 16]
```

## How to recognise this pattern

- "Sorted" plus a structure you can **flatten**: a matrix read row by row, a list of sorted pages, a rotated array (question 035).
- "Each row and each column is sorted" points to the staircase, or to binary search on the *value* with a counting function.
- "k-th smallest" in something sorted: binary search on the answer, counting how many values are `<= x`.

Other problems that use it: 031 (plain binary search), 033 (binary search on the answer), and "Kth Smallest Number in Multiplication Table", which uses the same count-then-binary-search trick as `kthSmallest`.

## Approaches

**1. Scan every cell: O(m·n).** Always correct, ignores the sorting.

**2. Find the row, then search it: O(log m + log n).** Binary search the first column for the last row that starts `<= target`, then binary search that row. Correct and equally fast, but two searches mean twice the boundary bugs.

**3. One binary search on the flattened index: O(log(m·n)).** Note that log(m·n) = log m + log n, so approaches 2 and 3 are the same complexity. Approach 3 has less code. In an interview: "Read row by row it's a single sorted list, so I'll binary search the virtual flat array and map indices with divide and mod."

**For L3:**

- Binary search each row: O(m log n). Fine, but not the best.
- Staircase from the top-right (or bottom-left) corner: O(m + n). The expected answer.
- `kthSmallest`: putting all cells in a heap is O(k log m). The binary search on the value is O((m + n) · log(range)), with no extra memory.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Does the target exist? | Treat as one sorted array, map `mid` to `(mid / n, mid % n)`. |
| L2 | O(log(m·n)) proven by a performance test, plus `locate` | Same search, return the cell. `searchMatrix` just calls `locate`. |
| L3 | Only rows and columns sorted | Staircase walk from a corner. For the k-th smallest, binary search on the **value** and count cells `<= x` with a staircase walk. |

### Why the corner matters in L3

From the top-left corner both directions (right and down) make values bigger, so one comparison doesn't tell you which way to go. From the top-right or bottom-left, the two directions disagree, so each comparison rules out a whole row or column. That's the insight to say out loud.

### Why binary search on the value always lands on a real cell

`kthSmallest` finds the smallest `x` such that at least `k` cells are `<= x`. If `x` weren't a cell value, then `x − 1` would have the same count, so `x` wouldn't be the smallest. That's why the answer is always a real value, even though we searched integers that may not be in the matrix.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function locate(matrix: number[][], target: number): [number, number] | null {
  const m = matrix.length;
  const n = m === 0 ? 0 : matrix[0]!.length;
  let lo = 0, hi = m * n - 1;
  while (lo <= hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    const r = Math.floor(mid / n), c = mid % n;
    const v = matrix[r]![c]!;
    if (v === target) return [r, c];
    if (v < target) lo = mid + 1; else hi = mid - 1;
  }
  return null;
}

export function searchMatrixII(matrix: number[][], target: number): boolean {
  let r = 0, c = (matrix[0]?.length ?? 0) - 1;
  while (r < matrix.length && c >= 0) {
    const v = matrix[r]![c]!;
    if (v === target) return true;
    if (v > target) c--; else r++;
  }
  return false;
}

function countLessOrEqual(matrix: number[][], x: number): number {
  let r = matrix.length - 1, c = 0, count = 0;     // start bottom-left
  while (r >= 0 && c < matrix[0]!.length) {
    if (matrix[r]![c]! <= x) { count += r + 1; c++; } else r--;
  }
  return count;
}
// kthSmallest: smallest x in [min, max] with countLessOrEqual(x) >= k (lower-bound template)
```

Note the empty cases: `[]` gives `n = 0` and `hi = -1`; `[[]]` gives `m·n = 0`. Both skip the loop, and we never divide by zero because `mid / n` is only computed inside the loop.

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `searchMatrix`, `locate` | O(log(m·n)) | O(1) |
| `searchMatrixII` | O(m + n) | O(1) |
| `kthSmallest` | O((m + n) · log(max − min)) | O(1) |

## Common mistakes

1. **Using `mid / m` instead of `mid / n`.** You divide by the number of **columns**. This bug hides on square matrices, which is why the tests use 3 × 4, single rows and single columns.
2. **Forgetting empty input.** `matrix[0].length` crashes on `[]`.
3. **Using the L1 search on an L3 matrix.** Flattening only works when each row starts after the previous one ends. On `[[1, 4], [2, 5]]` the flat list `1 4 2 5` isn't sorted.
4. **Starting the staircase at the top-left corner.** Both moves increase the value, so you can't decide.
5. **Binary searching only the row whose first element is closest** in L3. In a row- and column-sorted matrix the target can be in any row whose range covers it.
6. **Returning `mid` instead of `lo` in `kthSmallest`,** or using `hi = mid - 1` with the lower-bound template, which skips the answer.
7. **Building the flattened array** with `matrix.flat()`. That's O(m·n) time and memory, which defeats the purpose.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| finds values in the example | The basic behaviour, including both corners. |
| outside the range and gaps between rows | `8` sits between rows 0 and 1, so it catches "found the right row but searched wrong". |
| empty, `[[]]`, single cell | The edge cases that crash naive code. |
| one row, one column, negatives | Catches dividing by `m` instead of `n`. |
| matches brute force on 400 random matrices | Random shapes, compared with a full scan. |
| `locate` cases and random comparison | Checks the row and column arithmetic, not just true or false. |
| 100,000 searches on 1000 × 1000 | Proves the search is logarithmic. A full scan would take about 10^11 steps. |
| `searchMatrixII` example grid | The staircase on the classic example. |
| random row/column-sorted grids with duplicates | Compares the staircase and `kthSmallest` with brute force. |
| `kthSmallest` example, duplicates, single cell, bad k | Duplicates count separately, and k is validated with `RangeError`. |
| fast on 1000 × 1000 | 5,000 full staircase walks and 50 k-th queries. Sorting a million values 50 times would take several seconds. |

## How to test

```bash
cd practice/dsa
npm test -- 032
npx vitest 032                  # watch mode
npx vitest run 032 -t "L2"      # one level
npm run test:solution -- 032
```

## Follow-up questions to expect

- **"Count how many times the target appears in the L3 grid."** Walk the staircase but don't stop at the first match: count `<= target` minus count `<= target − 1`, both O(m + n).
- **"What if the matrix is huge and stored on disk by rows?"** For L1, binary search over row *first values* (one read per probe) to find the row, then read that one row. Each probe that touches a new row is a disk read, so you want few of them. This is how a sparse index works in a log-structured store: an in-memory list of first keys per block.
- **"Can the staircase be beaten for L3?"** For search, O(m + n) is optimal in the worst case when m and n are similar. When one side is much smaller, binary searching each of the m short rows (O(m log n)) can be faster.
- **"k-th smallest using a heap instead?"** Push the first cell of each row into a min-heap, pop k times, pushing the next cell in the popped row. O(k log m). Better when k is small; the value-binary-search wins when k is large or memory is tight.
- **"What if values are floats?"** The value binary search can't step by 1. Either search over the sorted set of candidate values, or stop when `hi − lo` is below a tolerance and then snap to the nearest real cell.
