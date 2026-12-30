# 149 · Spiral Matrix: Solution and analysis

## Why interviewers ask this

- **It's a pure "can you control loops and boundaries" question.** No clever data structure, just four moving boundaries and the discipline to stop at the right moment. Many candidates get 3 × 3 right and then duplicate cells on a 3 × 4 or a single column.
- **It shows how you test your own code.** A good candidate checks a single row, a single column, and a non-square shape before saying "done".
- **L2 checks whether you can switch from simulation to arithmetic**, which is the same skill as computing an index into a paged result or a ring buffer directly instead of iterating.
- **Real-world grounding:** spiral and ring traversals appear in image processing (scanning outward from a point), printing and plotting paths, game maps (searching outward from a player), and LED matrix or display animations.

**At SDE-2 level, they expect you to:** write L1 correctly the first time, including the single-row and single-column cases, explain the boundary-update method clearly, and handle a follow-up like "generate it" or "counter-clockwise" quickly.

## How to recognise this pattern

- "Spiral", "rings", "layers", "clockwise traversal", "peel the matrix like an onion".
- Visiting a grid in an order that isn't row by row, with rules about turning.
- "Find the k-th element of a traversal" on a structure too big to walk.

Other problems that use it: **Rotate Image** (148, also layer by layer), **Spiral Matrix II / III / IV**, **Cyclically Rotating a Grid**, **Diagonal Traverse**.

## The key idea

Keep four boundaries: `top`, `bottom`, `left`, `right`. Walk one side, then shrink that boundary:

```
top=0  →  1  2  3  4      walk top row, then top++
          5  6  7  8      walk right column (rows top..bottom), then right--
          9 10 11 12      walk bottom row backwards, then bottom--
                          walk left column upwards, then left++
                          repeat while top <= bottom and left <= right
```

The trap is the last ring when it's a single row or column. After walking the top row and right column, the bottom row may be the same as the top row (already walked), or the left column the same as the right one. So **check `top <= bottom` before walking the bottom row, and `left <= right` before walking the left column**.

### L2: arithmetic instead of walking

Ring L covers rows `L..rows−1−L` and columns `L..cols−1−L`: an `h × w` block with `h = rows − 2L`, `w = cols − 2L`. Everything outside it has already been visited:

```
cellsBefore(L) = rows · cols − (rows − 2L) · (cols − 2L)
```

This grows with L, so **binary search** for the largest ring with `cellsBefore(L) ≤ k`. The offset `o = k − cellsBefore(L)` is the position on that ring. Walk the four sides with arithmetic:

```
if h == 1: [L, L + o]                    single row
if w == 1: [L + o, L]                    single column
o <  w               → top row:      [L, L + o]
o <  w + (h−1)       → right column: [L + 1 + (o − w), L + w − 1]
o <  2w + h − 2      → bottom row:   [L + h − 1, L + w − 2 − (o − w − h + 1)]
otherwise            → left column:  going up from [L + h − 2, L]
```

A closed-form answer exists too (solve the quadratic for L), but binary search avoids floating-point square roots and is easier to get right.

## Approaches

**1. Visited grid and direction turns.** Walk, and turn right when the next cell is out of bounds or already visited. O(m · n) time, **O(m · n) extra space** for the visited grid. Easy to reason about; the tests use it as the reference.

**2. Optimal: four boundaries.** O(m · n) time, O(1) extra space besides the output. The standard answer.

**3. Recursive by layers.** Output the outer ring, then recurse on the inner matrix. Same complexity, but recursion depth is min(m, n)/2.

For L2, the brute force is walking to step k: O(k), up to 9 · 10^13 steps in the test. Binary search over rings is O(log min(m, n)).

**How to talk through it in an interview:** "I'll keep top, bottom, left and right boundaries and shrink one after each side. The edge case is the last ring being a single row or column, so I'll guard the bottom and left walks. Let me check it on a 3 × 4 and a single column before moving on."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Spiral order | Four boundaries, two guards. Validate rectangular input. |
| L2 | k-th cell on a huge grid | Binary search the ring with `cellsBefore(L)`; then index into the ring's four sides. Check that `rows · cols` is a safe integer. |
| L3 | Generate | Direction vectors and "turn right when blocked", using 0 as the "not yet filled" marker. The filled matrix itself serves as the visited grid, so no extra memory. |

### Why does L3 use the turn-when-blocked walk instead of boundaries?

Both work. When you're **writing** into a fresh matrix, the matrix already tells you which cells are filled, so turn-when-blocked needs no boundary bookkeeping. When you're **reading** someone else's matrix (L1), you'd need a separate visited grid, so boundaries are better there. Choosing per situation is a good thing to say out loud.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function spiralOrder<T>(matrix: T[][]): T[] {
  // ... validation ...
  let top = 0, bottom = rows - 1, left = 0, right = cols - 1;
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c++) out.push(matrix[top]![c]!);
    top++;
    for (let r = top; r <= bottom; r++) out.push(matrix[r]![right]!);
    right--;
    if (top <= bottom) { for (let c = right; c >= left; c--) out.push(matrix[bottom]![c]!); bottom--; }
    if (left <= right) { for (let r = bottom; r >= top; r--) out.push(matrix[r]![left]!); left++; }
  }
  return out;
}

export function spiralCellAt(rows: number, cols: number, k: number): Cell {
  // ... validation ...
  let lo = 0, hi = Math.ceil(Math.min(rows, cols) / 2) - 1;
  while (lo < hi) {                                   // largest ring L with cellsBefore(L) <= k
    const mid = (lo + hi + 1) >> 1;
    if (cellsBefore(rows, cols, mid) <= k) lo = mid; else hi = mid - 1;
  }
  const L = lo, h = rows - 2 * L, w = cols - 2 * L;
  let o = k - cellsBefore(rows, cols, L);
  if (h === 1) return [L, L + o];
  if (w === 1) return [L + o, L];
  if (o < w) return [L, L + o];
  o -= w;
  if (o < h - 1) return [L + 1 + o, L + w - 1];
  o -= h - 1;
  if (o < w - 1) return [L + h - 1, L + w - 2 - o];
  o -= w - 1;
  return [L + h - 2 - o, L];
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `spiralOrder` | O(m · n) | O(1) besides the output |
| `spiralCellAt` | O(log min(m, n)) | O(1) |
| `generateSpiral` | O(m · n) | O(1) besides the output |

## Common mistakes

1. **Walking the last single row or column twice**, because the bottom-row or left-column loop runs after `top > bottom` or `left > right`. Shows up on 2 × 3 or 3 × 2.
2. **Only testing square matrices.** Most spiral bugs only appear when rows ≠ cols.
3. **Shrinking a boundary before walking it**, or walking it with the wrong start, so a corner is skipped or repeated.
4. **Using `matrix[0].length` on an empty matrix**, which throws on `[]`.
5. **L2: overflow of `rows · cols`.** With rows and cols up to 10^8, the product passes 2^53 and loses precision. The solution rejects grids that aren't safe integers.
6. **L2: off-by-one on ring sides.** The right column has `h − 1` cells (the top-right corner is already counted), the bottom row `w − 1`, the left column `h − 2`.
7. **L3: forgetting that a 1 × n or n × 1 shape turns immediately** and runs off the grid. Turning when blocked handles it, if the bounds check comes before reading the cell.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| 3 × 3 and 3 × 4 | The standard examples, square and not. |
| single row, column, cell, empty | Edge cases (mistakes 1 and 4). |
| no repeated middle row or column | 2 × 3 and 3 × 2 are exactly where mistake 1 appears. |
| ragged rows | `RangeError`. |
| every shape up to 9 × 9 vs a visited-grid walk | 81 shapes against a simple reference (mistake 2). |
| every k on shapes up to 8 × 8 | `spiralCellAt` agrees with the walk everywhere (mistake 6). |
| known positions on 3 × 4 | Readable spot checks. |
| bad k and dimensions | `RangeError` cases. |
| 100,000 queries on a 9 · 10^13-cell grid | Walking is impossible; binary search answers instantly. Ring boundaries and the centre cell are checked exactly. |
| consecutive k are neighbours | A property check on 2,000 random grids up to 1,000 × 1,000. |
| generate 3 × 3 | The standard example. |
| rectangles and thin shapes | Mistake 7. |
| zero and invalid sizes | `[]` and `RangeError`. |
| generated matrices read back as 1, 2, 3, ... | 100 shapes. |

## How to test

```bash
cd practice/dsa
npm test -- 149
npx vitest 149                  # watch mode
npx vitest run 149 -t "L2"      # one level
npm run test:solution -- 149
```

## Follow-up questions to expect

- **"Counter-clockwise, or starting from a different corner?"** Change the order of the four side walks (left column down first for counter-clockwise from the top-left). With the direction-vector approach, change the direction list and the turn.
- **"Spiral outward from a given cell, even outside the grid (Spiral Matrix III)?"** Walk with step lengths 1, 1, 2, 2, 3, 3, ... turning right after each leg, and only record cells that are inside the grid. That's how you search outward from a point on a map.
- **"Give me the cell at step k in O(1)."** Solve `rows · cols − (rows − 2L)(cols − 2L) ≤ k` as a quadratic in L and take the floor of the root. It's constant time but needs care with floating-point rounding; you usually check L and L ± 1 afterwards.
- **"Print the matrix in spiral order when it's stored on disk and too large for memory."** Each ring is four contiguous or strided reads. Reading a row side is sequential, but a column side jumps by a whole row each step, so you'd read in blocks and cache, or store a transposed copy.
- **"Rotate each ring of the matrix by k positions (Cyclically Rotating a Grid)?"** Extract each ring into a list with the same side-walk order, rotate the list by `k mod length`, and write it back.
