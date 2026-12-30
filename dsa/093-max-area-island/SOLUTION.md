# 093 · Max Area of Island: Solution and analysis

## Why interviewers ask this

- **It is Number of Islands (091) with one extra piece of state.** Instead of counting components, you measure them. Interviewers use it to see whether you can adapt a template, not just recite it.
- **The follow-up is where the real question is.** "Flip one water cell to make the biggest island" (LeetCode 827, rated Hard) needs a second idea: label each island once, store its size, then look up neighbours in O(1). Brute force is O((R·C)²). Getting to O(R·C) shows you can precompute instead of recompute.
- **It maps to real work.** Image tools measure the size of connected regions (blob detection, finding the biggest object in a mask). Game maps and geographic systems compute the size of connected land or territory. Medical imaging measures the area of a segmented region.

**At SDE-2 level, they expect you to:** finish L1 in about 10 minutes, explain the recursion-depth issue, and reach the labelling idea for L3 with at most a small hint, including the "same island touches from two sides" trap.

## The key idea

Flood fill each island once, and count the cells as you pop them.

```text
 1 1 0 0        flood from (0,0): pop (0,0) → 1, pop (1,0) → 2, pop (0,1) → 3   area A = 3
 1 0 0 1        flood from (1,3): ... area B = 3
 0 0 1 1        answer = max(3, 3) = 3
```

For L3, do the flood fill once and **write the island's id into every cell** (a label grid), and store `area[id]`. Then for each water cell, its result if flipped is `1 + the areas of the distinct islands around it`.

```text
 label grid      area            water cell (1,1) has neighbours with ids {1, 1, 1}
 1 1 1           area[1] = 5     distinct ids = {1}  →  1 + 5 = 6, not 1 + 5 + 5 + 5
 1 . 1
 . . .
```

## How to recognise this pattern

- A grid of cells and a question about the **size** of the biggest (or smallest) connected region.
- Follow-ups that say "if you changed one cell..." usually mean: precompute something per component, then evaluate each change in O(1).

Same pattern: Number of Islands (091), Count Sub Islands, Number of Distinct Islands, Making a Large Island (LeetCode 827, this L3), Largest Component Size by Common Factor (union-find version).

## Approaches

**1. Recursive DFS that returns the area.** O(R·C) time.

```ts
function area(r, c) {
  if (out of bounds || grid[r][c] !== 1 || seen) return 0;
  mark seen;
  return 1 + area(r+1,c) + area(r-1,c) + area(r,c+1) + area(r,c-1);
}
```

Correct and short, but it crashes on a big island because of recursion depth.

**2. Iterative flood fill with a typed-array stack.** O(R·C) time and space. Count cells as you pop them. This is L1 and L2.

**3. For L3, brute force first.** For each water cell, flip it, run approach 2 on the whole grid, flip it back. O((R·C)²): 240 billion steps for 700 × 700.

**4. For L3, label then look up.** One flood fill assigns ids and areas. Then one pass over the water cells sums the areas of up to four distinct neighbour ids. O(R·C).

**How to talk through it:** state the brute force and its cost, then say "the expensive part is recomputing island sizes that never change. If I label each island once and store its size, a flip only needs the four neighbours." Then point out the duplicate-id trap before you write code.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Largest area | Flood fill, count on pop, keep the max. A separate array marks visited cells, so the input isn't changed. |
| L2 | 1,000 × 1,000 grids | Explicit `Int32Array` stack, cells flattened to `r * cols + c`. |
| L3 | Flip one water cell | Label grid (`Int32Array` of island ids) plus an `area` list. Each water cell sums distinct neighbour ids. |

### Why does the label grid also replace the "seen" array?

A label of `0` means "water or not yet visited". Once a land cell has an id, it's visited. One array serves both jobs, so L1 and L3 share the same `labelIslands` helper.

### Why must flipping nothing be allowed?

An all-land grid has no water to flip. If your code only looks at water cells, it returns 0. Start `best` at the largest existing area.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
// labelIslands: one flood fill per island, writing ids into `label` and sizes into `area`.
const id = area.length;
let size = 0, top = 0;
stack[top++] = start; label[start] = id;
while (top > 0) {
  const cell = stack[--top];
  size++;
  // push each land neighbour whose label is still 0, labelling it first
}
area.push(size);

export function largestIslandWithOneFlip(grid: number[][]): number {
  const { rows, cols, label, area } = labelIslands(grid);
  let best = Math.max(0, ...area);              // flipping nothing is allowed
  for (each water cell (r, c)) {
    seenIds.length = 0;
    let total = 1;
    for (each in-bounds neighbour) {
      const id = label[neighbour];
      if (id !== 0 && !seenIds.includes(id)) { seenIds.push(id); total += area[id]; }
    }
    best = Math.max(best, total);
  }
  return best;
}
```

(The real file avoids `Math.max(...area)` because spreading a 500,000-element array as arguments can overflow the stack.)

## Complexity

| Part | Time | Space |
| --- | --- | --- |
| `maxAreaOfIsland` | O(R·C) | O(R·C) |
| `largestIslandWithOneFlip` | O(R·C): one labelling pass, one pass with 4 lookups per cell | O(R·C) |

## Common mistakes

1. **Recursive DFS on big grids**, which overflows the stack.
2. **Counting area when pushing *and* when popping**, so each cell counts twice. Pick one place.
3. **Changing the input grid** to mark visited cells when the caller needs it.
4. **In L3, adding the same island more than once** when it touches the water cell from two or more sides. Keep a small set of ids per water cell.
5. **In L3, forgetting the no-flip case**, so an all-land grid returns the wrong answer.
6. **`Math.max(...bigArray)`.** Spreading hundreds of thousands of values as arguments throws a RangeError in V8.
7. **Re-running a full flood fill for every water cell** (the brute force) and calling it done.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| example grid | The core behaviour (answer 6). |
| no land, empty grids | Edge cases return 0. |
| single cell, all land | Boundary sizes. |
| diagonals | Four-direction connectivity only. |
| input unchanged | Catches mistake 3. |
| 300 random grids vs brute force | Broad correctness. |
| 1000 × 1000 all land, snake | Recursion depth and linear time (mistake 1). |
| checkerboard | Many tiny islands. |
| L3 join two islands | The basic flip. |
| L3 all land, all water, empty | Mistake 5 and edge cases. |
| L3 same island from three sides | Catches mistake 4: the answer is 6, not 16. |
| L3 four islands | The maximum join. |
| L3 random vs try-every-flip | Broad correctness against brute force. |
| L3 700 × 700 | Brute force would take hours. |

## How to test

```bash
cd practice/dsa
npm test -- 093
npx vitest 093                  # watch mode
npx vitest run 093 -t "L2"      # one level
npm run test:solution -- 093
```

## Follow-up questions to expect

- **"What if you can flip k cells?"** It gets much harder in general. For small k, a BFS over states, or a 0-1 BFS where water costs 1, can find the cheapest way to connect islands. Say that the one-flip trick does not generalise directly.
- **"Return the perimeter of the largest island."** While flooding, add 4 for each cell and subtract 1 for each land neighbour (or count edges that touch water or the border). That's LeetCode 463 on top of this one.
- **"Cells change over time and you need the max area after each change."** Additions only: union-find with a size per root, and a running max. Removals: much harder; process offline in reverse, or recompute the affected island.
- **"The image is 50,000 × 50,000."** It doesn't fit as a `number[][]`. Store it as a bit array, process it in tiles or row by row with union-find, and merge components that cross tile borders.
- **"Why not union-find for L1?"** It works with the same complexity. Flood fill is simpler for a static grid; union-find wins when cells arrive over time.
