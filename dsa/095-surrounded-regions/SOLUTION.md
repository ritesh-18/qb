# 095 · Surrounded Regions: Solution and analysis

## Why interviewers ask this

- **It rewards thinking about the complement.** "Which regions are surrounded?" is hard to answer directly, because you only know a region is surrounded after exploring all of it. "Which regions touch the border?" is easy: start from the border and flood inwards. Everything you didn't reach is surrounded. Interviewers want to see that flip.
- **It checks in-place editing discipline.** You must not capture cells while you are still deciding about the region they belong to.
- **It is a real image and game operation.** Paint programs fill enclosed areas, the game of Go captures groups of stones with no liberties (open neighbouring points), and image processing has a "fill holes" operation (for example `imfill` in MATLAB or `binary_fill_holes` in SciPy) that does exactly this: fill regions not connected to the border.

**At SDE-2 level, they expect you to:** propose "flood from the border" quickly, implement it iteratively, and explain why marking safe cells first and capturing in a second pass is simpler than capturing region by region.

## The key idea

1. Start from every `'O'` on the border, and flood inwards through `'O'` cells. Mark all of them **safe**.
2. Scan the board. Any `'O'` that is not safe is surrounded: turn it into `'X'`.

```text
 X X X X        border O's: only (3,1)          safe          result
 X O O X        flood from (3,1): neighbours     . . . .       X X X X
 X X O X        are X, so only (3,1) is safe     . . . .       X X X X
 X O X X                                          . . . .       X X X X
                                                  . S . .       X O X X
```

Because the flood starts from the border, it's one multi-source search, and every cell is visited at most once.

## How to recognise this pattern

- A condition like "not connected to the edge", "enclosed", "can't escape", "no liberties".
- When checking a condition on each region is awkward, check the **opposite** condition from the place where it's easy to test (the border, the exits, the sources).

Same pattern: Number of Enclaves (count land cells that can't walk off the grid), Number of Closed Islands (this L3), Pacific Atlantic Water Flow (094), "fill holes" in image processing.

## Approaches

**1. Flood each region and decide afterwards.** For each unvisited `'O'`, flood its region and record whether any cell is on the border. If not, capture all of them. O(R·C), but you must keep the region's cell list until you decide, and you must never stop a flood early. This is how L3 counts regions.

**2. Capture as you go (wrong).** Flooding a region and turning cells into `'X'` while you don't yet know whether it reaches the border leaves half-captured regions. A common bug.

**3. Flood from the border (optimal and simplest).** O(R·C) time, O(R·C) space for the `safe` array and queue. Two passes, no per-region lists.

A version with O(1) extra space exists if recursion is allowed: mark safe cells with a temporary letter like `'#'` in the board itself, then sweep: `'O' → 'X'`, `'#' → 'O'`. The iterative version still needs a queue, which can hold O(R·C) cells.

**How to talk through it:** "Deciding whether a region is surrounded means exploring all of it. It's easier to find the regions that are *not* surrounded: they touch the border. So I'll BFS from every border 'O', mark those safe, and then capture everything else in one pass."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Capture in place | Multi-source BFS from border `'O'` cells into a `safe` array, then one capture pass. |
| L2 | 1,000 × 1,000 boards | Iterative BFS with an `Int32Array` queue. No recursion. |
| L3 | Count closed regions, read-only | Flood every region fully (approach 1) with a `seen` array and a `touchesBorder` flag. |

### Why a separate `safe` array instead of writing `'#'` into the board?

Both work. A separate array means the board is only written once, at the very end, and only with the final values. If an exception happens halfway, the board is never left with `'#'` cells in it. The cost is R·C bytes.

### Why must the L3 flood finish the whole region?

If you stop as soon as you see a border cell, the rest of that region stays unvisited, and the outer scan later finds it and counts it as a new region. Always finish the flood, and only then look at the flag.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
const safe = new Uint8Array(rows * cols);
const queue = new Int32Array(rows * cols);
let head = 0, tail = 0;
const seed = (r: number, c: number) => {
  const idx = r * cols + c;
  if (board[r][c] === 'O' && !safe[idx]) { safe[idx] = 1; queue[tail++] = idx; }
};
// seed every border cell, then BFS: pop a cell and seed its four neighbours
while (head < tail) { /* seed up, down, left, right */ }

for (let r = 0; r < rows; r++)
  for (let c = 0; c < cols; c++)
    if (board[r][c] === 'O' && !safe[r * cols + c]) board[r][c] = 'X';
```

## Complexity

| Part | Time | Space |
| --- | --- | --- |
| `solve` | O(R·C) | O(R·C) for `safe` and the queue (O(1) extra with in-board marking plus recursion, which is not safe on big boards) |
| `countClosedRegions` | O(R·C) | O(R·C) |

## Common mistakes

1. **Recursive DFS from border cells**, which overflows the stack on a large, winding region.
2. **Capturing cells before you know the whole region is surrounded**, leaving partially captured regions.
3. **Forgetting one of the four borders**, or the corners, when seeding.
4. **Stopping a flood early when you find a border cell** (in L3), then counting the rest of the region again later.
5. **Treating diagonal `'O'` cells as connected.**
6. **Replacing row arrays** (`board[r] = newRow`) when the caller expects the same arrays to be changed in place.
7. **Assuming the board has at least 3 rows and 3 columns.** With 1 or 2 rows, every cell is on the border.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| example | The standard case. |
| in place, returns nothing | Same row arrays, `undefined` return (mistake 6). |
| winding path to the border | The safe check must follow long paths. |
| empty, single cell, thin boards | Edge cases (mistake 7). |
| diagonal link | Catches mistake 5. |
| 300 random boards vs brute force | Broad correctness. |
| 1000 × 1000 surrounded region | Linear time and a big capture. |
| 1000 × 1000 snake to the border | Recursion depth (mistake 1). |
| all-O board | Everything is connected to the border. |
| L3 counts, separate regions, L-shape | Counting is per region, not per cell (mistake 4). |
| L3 board unchanged | Read-only. |
| L3 random vs brute force | Broad correctness. |

## How to test

```bash
cd practice/dsa
npm test -- 095
npx vitest 095                  # watch mode
npx vitest run 095 -t "L2"      # one level
npm run test:solution -- 095
```

## Follow-up questions to expect

- **"Do it with O(1) extra memory."** Mark border-connected cells with `'#'` in the board itself, then sweep. With recursion the call stack is still O(R·C) in the worst case, so be honest about it. Union-find with a virtual "border" node is another option that avoids recursion but uses O(R·C) memory.
- **"Use union-find."** Create one extra node for "the border". Union every border `'O'` with it, and every `'O'` with its `'O'` neighbours. At the end, an `'O'` is captured if it's not in the border's set. Same complexity; useful if cells arrive over time.
- **"What about the game of Go?"** A group is captured when it has no empty neighbouring point (no liberties). The flood is the same; the "safe" condition is "touches an empty point" instead of "touches the border".
- **"The board is a 50,000 × 50,000 image."** Process it in tiles, label regions in each tile, and merge regions across tile borders with union-find. A region is safe if any of its merged pieces touched the outer border.
- **"Return the captured regions' sizes."** In the L3 flood, count cells per region and return the sizes of those that don't touch the border.
