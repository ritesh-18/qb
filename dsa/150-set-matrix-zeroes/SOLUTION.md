# 150 · Set Matrix Zeroes: Solution and analysis

## Why interviewers ask this

- **L1 is easy and L2 is the real question.** Almost everyone writes the two-sets solution. The interviewer then says "can you do it in O(1) space?", and the conversation is about how you store information inside the input without destroying what you still need to read.
- **It tests order of operations.** The O(1) solution has four phases, and doing them in the wrong order gives subtly wrong answers, usually only when a zero is in the first row or column.
- **The "encode extra state in the input" trick is general.** The same idea solves Game of Life in place (L3), finding duplicates by negating array entries, and the first-missing-positive problem.
- **Real-world grounding:** in-place updates matter when the data is huge (images, scientific grids, game boards) or when memory is tight (embedded systems). Spreadsheets propagate "this row or column is invalid" in a similar way, and Game of Life-style simultaneous updates are how cellular automata and many grid simulations (fire spread, heat diffusion) are computed.

**At SDE-2 level, they expect you to:** give the O(m + n) space solution quickly, reach the O(1) solution with a hint or on your own, and handle the first-row and first-column edge cases correctly. Explaining why the order of the phases matters is a strong signal.

## How to recognise this pattern

- "In place" plus "O(1) extra space" on an array or matrix.
- Updates that must be based on the **original** values, not on values you've already changed ("simultaneously", "at the same time", "only original zeros").
- Spare room inside the data: an unused bit, the sign of a number, or a row or column you can reuse as scratch space.

Other problems that use it: **Game of Life** (L3), **Find All Duplicates in an Array** (mark by negating), **First Missing Positive** (use indexes as markers), **Rotate Image** (148).

## The key idea

You need to remember **which rows** and **which columns** had a zero. That's m + n booleans. Row 0 already has a slot for every column, and column 0 has a slot for every row, so use them as the marker arrays:

```
original          after marking (phase 2)      after zeroing inner cells (phase 3)
1 1 1 1           1 0 1 1   ← column 1 marked   1 0 1 1
1 0 1 1    →      0 0 1 1   ← row 1 marked  →   0 0 0 0
1 1 1 1           1 1 1 1                       1 0 1 1
                  ↑ column 0 holds row markers
```

But row 0 and column 0 are also real data. If row 0 had its own zero, it must be cleared too, and that fact gets lost once markers are written into it. So:

1. **Remember** whether row 0 has a zero and whether column 0 has a zero (two booleans).
2. **Mark:** for every inner cell `(r ≥ 1, c ≥ 1)` that's 0, set `matrix[r][0] = 0` and `matrix[0][c] = 0`.
3. **Zero inner cells** using the markers. Row 0 and column 0 must still be intact markers here, so don't clear them yet.
4. **Clear row 0 and column 0** last, according to the two booleans.

Clearing row 0 before step 3 would make every column look marked, and the whole matrix would become zero.

### L3: two bits per cell

Game of Life needs the old state of every neighbour while you write new states. Cells are 0 or 1, which uses one bit. Store the **next** state in bit 1:

```
value  old  new
  0     0    0
  1     1    0
  2     0    1
  3     1    1
```

While counting neighbours, read `cell & 1` (the old state). After the full pass, shift every cell right by one (`cell >> 1`) to keep only the new state.

## Approaches

**1. Brute force: copy the matrix.** Read zeros from the copy, write to the original. O(m · n) time, **O(m · n)** extra space.

**2. Better: two sets (or boolean arrays) of zero rows and zero columns.** First pass records them, second pass clears. O(m · n) time, **O(m + n)** space. This is the answer to give first.

**3. Optimal: first row and column as markers.** O(m · n) time, **O(1)** space.

**A trap to avoid: a sentinel value.** Some solutions mark "to be zeroed" cells with a special value like `-1` or `NaN`, then convert them at the end. That breaks as soon as the matrix can contain that value. The marker approach doesn't depend on the value range.

**How to talk through it in an interview:** "I need to remember m + n facts: which rows and which columns had a zero. Two sets work in O(m + n) space. To get O(1), I'll store those facts in row 0 and column 0, which have exactly the right shape. The catch is that row 0 and column 0 are data too, so I'll save whether they had a zero first, and clear them last."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct result in place | Any of the approaches. Validate rectangular input. |
| L2 | O(1) extra space, row identity | Four phases: remember, mark, zero inner cells, clear row 0 and column 0. Only write numbers into existing rows. |
| L3 | Game of Life in place | Two bits per cell: bit 0 = old state, bit 1 = new state. Count neighbours with `& 1`, finalise with `>> 1`. |

### Why check `matrix[0][c] === 0` instead of keeping a separate marker?

Because the markers are the zeros. After phase 2, `matrix[0][c] === 0` means "column c had a zero somewhere" (either an inner cell, or the original `matrix[0][c]` itself, which is fine since that column must be cleared anyway).

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function setZeroes(matrix: number[][]): void {
  const rows = matrix.length;
  const cols = assertRectangular(matrix);
  if (rows === 0 || cols === 0) return;

  let firstRowZero = false, firstColZero = false;
  for (let c = 0; c < cols; c++) if (matrix[0]![c] === 0) firstRowZero = true;
  for (let r = 0; r < rows; r++) if (matrix[r]![0] === 0) firstColZero = true;

  for (let r = 1; r < rows; r++)                         // mark
    for (let c = 1; c < cols; c++)
      if (matrix[r]![c] === 0) { matrix[0]![c] = 0; matrix[r]![0] = 0; }

  for (let r = 1; r < rows; r++)                         // zero inner cells from the markers
    for (let c = 1; c < cols; c++)
      if (matrix[r]![0] === 0 || matrix[0]![c] === 0) matrix[r]![c] = 0;

  if (firstRowZero) matrix[0]!.fill(0);                  // markers last
  if (firstColZero) for (let r = 0; r < rows; r++) matrix[r]![0] = 0;
}
```

Game of Life:

```ts
for (let r = 0; r < rows; r++)
  for (let c = 0; c < cols; c++) {
    let live = 0;
    // ... for each of the 8 neighbours inside the board: live += board[nr][nc] & 1
    const alive = board[r]![c]! & 1;
    if ((alive && (live === 2 || live === 3)) || (!alive && live === 3)) board[r]![c]! |= 2;
  }
for (const row of board) for (let c = 0; c < cols; c++) row[c] = row[c]! >> 1;
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `setZeroes` | O(m · n) | O(1) |
| `gameOfLife` | O(m · n) (8 neighbours per cell) | O(1) |

## Common mistakes

1. **Clearing rows and columns as soon as you find a zero.** The new zeros then trigger more clearing, and the whole matrix often ends up zero.
2. **Forgetting the two booleans**, so a zero that was originally in row 0 or column 0 isn't handled, or row 0 is cleared because of an inner zero's marker.
3. **Clearing row 0 or column 0 before phase 3**, which destroys the markers and makes every row or column look marked.
4. **Starting the marking or zeroing loops at index 0** instead of 1, which writes markers over markers and mixes data with notes.
5. **Using a sentinel value** like `-1` that can legitimately appear in the matrix.
6. **Game of Life: updating cells in place without encoding**, so later cells see neighbours' new states instead of their old ones.
7. **Game of Life: counting the cell itself** as a neighbour, or reading `board[r][c]` instead of `board[r][c] & 1` after encoding.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | Basic correctness, including zeros on the border. |
| no chain reaction | Only original zeros spread (mistake 1). |
| empty, single cell, row, column | Edge cases where row 0 and column 0 are the whole matrix. |
| no zeros, negatives, ragged rows | Values untouched; `RangeError` for bad shapes (mistake 5). |
| random vs brute force (L1) | 100 random matrices against a sets-based reference. |
| zero only in the first row | The `firstRowZero` flag (mistake 2). |
| zero only in the first column | The `firstColZero` flag (mistake 2). |
| zero at `[0][0]` | Both flags at once. |
| same row arrays | In place, no new rows. |
| random with border-heavy zeros | 200 matrices designed to hit mistakes 2 to 4. |
| 2,000 × 2,000 with 200,000 zeros | O(m · n) total work. |
| blinker | Simultaneous update over two steps (mistake 6). |
| classic example and a still life | Birth, death and survival rules. |
| empty, single cell, identity, bad cells | Edge cases and `RangeError`. |
| random boards over four steps | Encoding stays consistent step after step (mistake 7). |

## How to test

```bash
cd practice/dsa
npm test -- 150
npx vitest 150                  # watch mode
npx vitest run 150 -t "L2"      # one level
npm run test:solution -- 150
```

## Follow-up questions to expect

- **"The matrix is too big for memory and lives on disk."** Do two passes. Pass 1 streams the file and records zero rows and columns: O(m + n) memory, which is small compared with m · n. Pass 2 streams again and writes the output. The O(1) marker trick isn't worth it here, because it needs random access to row 0 and column 0 while streaming.
- **"Do it in parallel."** Pass 1 is a parallel scan: each worker handles a band of rows and produces its own row and column flags, then you OR them together. Pass 2 is independent per cell. The two-sets version parallelises naturally; the in-place marker version has write conflicts on row 0.
- **"Game of Life on an infinite board."** Store only live cells in a hash set of coordinates. Each step, count neighbours for every live cell and its neighbours using a hash map, then apply the rules. Memory follows the number of live cells, not the board size. Hashlife goes further by caching repeated patterns.
- **"Game of Life on a 10^6 × 10^6 board with few changes per step."** Track only cells that changed last step and their neighbours; nothing else can change. That's the active-set approach many simulations use.
- **"What if cells can hold any number, and you can't spare a bit?"** Then the O(1) trick isn't available for Game of Life, and you keep two rows of the old state (O(n) memory) while sweeping down: you only ever need the previous row's old values.
