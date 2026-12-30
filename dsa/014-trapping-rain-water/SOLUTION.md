# 014 · Trapping Rain Water: Solution and analysis

## Why interviewers ask this

- **It has a clear ladder of solutions.** O(n²) brute force, O(n) with two helper arrays, O(n) with O(1) space using two pointers, and a monotonic-stack version. Interviewers can see how far up the ladder you climb, and how well you explain each step.
- **The two-pointer version needs a real argument.** You process one side without knowing what's on the other side. Explaining why that's safe is the difference between a pass and a strong pass.
- **The 2D follow-up is a famous "hard".** It checks whether you can move from a two-pointer idea to a heap-based, Dijkstra-like flood fill. That shift is a good test of an SDE-2 candidate's range.
- **Real-world echo:** the 2D version is the same computation as "depression filling" in terrain analysis (GIS software uses priority-flood algorithms for exactly this) and close to how image-processing tools fill holes in height maps.

**At SDE-2 level, they expect you to:** get to the O(n) prefix-max solution quickly, then reach the O(1)-space two-pointer version with a clear explanation. For 2D, describing the heap approach and its complexity is usually enough; writing it fully is a strong signal.

## The key idea

Water above bar i rises to the **lower** of the two tallest walls around it:

```text
 water[i] = min(maxLeft[i], maxRight[i]) - h[i]

 h:        0 1 0 2 1 0 1 3 2 1 2 1
 maxLeft:  0 1 1 2 2 2 2 3 3 3 3 3
 maxRight: 3 3 3 3 3 3 3 3 2 2 2 1
 water:    0 0 1 0 1 2 1 0 0 1 0 0   → 6
```

**Two pointers remove the arrays.** Keep `leftMax` (tallest seen from the left) and `rightMax` (tallest seen from the right). If `h[i] < h[j]`, then somewhere on the right there is a wall of at least `h[j] > h[i]`. So bar i's level is decided by the left side alone: `leftMax`. The right side can only be taller, and taller doesn't matter, because the lower wall decides. Process i, move it right. Otherwise, do the mirror image for j.

```text
   leftMax = 2                 rightMax ≥ h[j] = 3
   ┌─┐                               ┌─┐
   │ │   ? ? ? ? ? (unknown)         │ │
   │ │ i                           j │ │
 h[i] = 1 < h[j] = 3  → water at i = leftMax − h[i] = 1, whatever the middle holds
```

## How to recognise this pattern

- Each position's answer depends on the **maximum (or minimum) to its left and to its right**. That's a prefix and suffix scan, which two pointers can often compress.
- The question involves "water", "levels", "walls" or "the lower of two boundaries".
- In 2D, the answer for a cell depends on the **lowest path to the boundary**. That's a priority-flood (Dijkstra-like) problem: expand from the lowest boundary point first.

Other problems using the same idea: Container With Most Water (question 013), Product of Array Except Self (prefix and suffix, question 006), Candy (two-pass prefix/suffix), and Swim in Rising Water (question 107) for the 2D heap version.

## Approaches

**Brute force: scan both ways from every bar.** O(n²) time, O(1) space.

```text
for i: water += min(max(h[0..i]), max(h[i..n-1])) - h[i]
```

**Better: precompute `maxLeft` and `maxRight`.** Two passes build the arrays, a third sums the water. O(n) time, O(n) space. This is the solution most people reach first, and it's a fine stepping stone.

**Also O(n): monotonic stack.** Keep a stack of indices with decreasing heights. When a taller bar arrives, pop the "floor", and add the water between the new bar and the bar below the floor, layer by layer. It computes water horizontally (by layers) rather than vertically (by columns). Worth mentioning; it's the same pattern as Largest Rectangle in Histogram (question 026).

**Optimal: two pointers.** O(n) time, O(1) space, with the argument above.

**How to talk through it in an interview:** "Each bar holds `min(tallest left, tallest right) - height`. Computing those maxima per bar is O(n²); precomputing them is O(n) with two arrays. To drop the arrays, I notice that I only need the *smaller* of the two maxima. If the current left bar is shorter than the current right bar, the right side has a wall at least that tall, so the left max decides. I process whichever side is lower and move inwards."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Total water | `min(maxLeft, maxRight) - h` per bar. Prefix arrays are fine here. |
| L2 | O(n) time, O(1) space, 200,000 bars, values up to 10⁹ | Two pointers with running maxima. The valley test checks large totals (2 × 10¹⁴ fits exactly in a double). |
| L3 | 2D height map | Priority flood: a min-heap seeded with the border. Pop the lowest cell; each unvisited neighbour fills up to `max(its height, popped level)` and is pushed with that level. |

### Why the 2D version needs a heap

In 1D, water can only escape left or right, so two maxima decide everything. In 2D, water escapes along any path to the edge, and the level of a cell is the **lowest possible "highest wall" on any path to the border** (a minimax path). Processing cells from the lowest point of the current boundary inwards guarantees that when you reach a cell, you already know the lowest wall that can hold it. That's the same reasoning as Dijkstra's algorithm, with "max along the path" instead of "sum along the path".

Two-pointer tricks don't work in 2D: there's no single "left" and "right". A common wrong answer applies the 1D algorithm to each row and each column and takes the minimum. It fails when water escapes diagonally around obstacles (through a winding path).

### Writing a heap in an interview

JavaScript has no built-in priority queue. Say so, and either write a short binary heap (about 30 lines: `push` sifts up, `pop` moves the last item to the root and sifts down), or ask if you can assume one exists. The solution stores keys and values in two parallel arrays, which avoids allocating an object per cell.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function trap(heights: number[]): number {
  let i = 0, j = heights.length - 1;
  let leftMax = 0, rightMax = 0, water = 0;
  while (i < j) {
    if (heights[i]! < heights[j]!) {
      if (heights[i]! >= leftMax) leftMax = heights[i]!;
      else water += leftMax - heights[i]!;
      i++;
    } else {
      if (heights[j]! >= rightMax) rightMax = heights[j]!;
      else water += rightMax - heights[j]!;
      j--;
    }
  }
  return water;
}

// 2D: seed the heap with every border cell, then flood inwards from the lowest.
while (heap.size > 0) {
  const [level, cell] = heap.pop();
  for (const neighbour of fourNeighbours(cell)) {
    if (visited(neighbour)) continue;
    const h = height(neighbour);
    if (h < level) water += level - h;
    push(neighbour, Math.max(h, level));   // marks it visited
  }
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `trap` (two pointers) | O(n) | O(1) |
| `trap` (prefix arrays, for comparison) | O(n) | O(n) |
| `trapRainWater2D` | O(R·C·log(R·C)) | O(R·C) for the heap and the visited flags |

## Common mistakes

1. **Moving the pointer on the taller side.** The side to process is the one whose level is already decided: the lower one.
2. **Comparing `leftMax < rightMax` instead of `h[i] < h[j]`.** Both versions can be made correct, but mixing them (comparing maxima, then updating from heights inconsistently) produces subtle off-by-one-bar bugs. Pick one and reason it through.
3. **Assuming walls outside the array.** Water spills off the ends. `[3, 2, 1]` holds nothing.
4. **Adding negative water.** If you compute `min(...) - h[i]` with maxima that exclude bar i itself, you can get negative values. Include the bar in its own maxima.
5. **In 2D, marking a cell visited when it's popped instead of when it's pushed.** The same cell gets pushed several times, and water can be counted twice.
6. **In 2D, pushing the neighbour with its own height instead of `max(height, level)`.** A filled cell acts as a wall at the water level, not at the floor level. Pushing the floor height lets water "leak" through filled cells.
7. **In 2D, running the 1D algorithm on rows and columns.** It ignores winding escape paths. The random brute-force test catches this.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | The two well-known answers, 6 and 9. |
| fewer than 3 bars, monotonic | Nothing to hold; water spills off the ends (mistake 3). |
| flat tops, plateaus, equal heights | Ties between `h[i]` and `h[j]`, which exercise the `else` branch. |
| L1 brute-force comparison | 500 seeded random arrays against the per-bar scan. |
| 200,000 bars: random, valley, mountain, sawtooth | O(n) passes; O(n²) can't. The valley checks large totals, the sawtooth has an exact known answer. |
| 2D classic examples | The standard 3 × 6 example and a nested bowl. |
| empty, thin and leaky grids | A grid with a gap in its border holds nothing. |
| ragged rows | `RangeError`. |
| 2D brute-force comparison | A slow "lower until stable" reference on 200 random grids (mistakes 5 to 7). |
| 300 × 300 grid | The heap version is fast; the answer is exact thanks to a tall rim. |

## How to test

```bash
cd practice/dsa
npm test -- 014
npx vitest 014                  # watch mode
npx vitest run 014 -t "L2"      # one level
npm run test:solution -- 014
```

## Follow-up questions to expect

- **"Return the water above each bar, not the total."** Same algorithm, write `water[i]` into an output array instead of adding to a sum. The output is O(n), but the extra working space stays O(1).
- **"Bars arrive as a stream, left to right. Report the water so far."** You can't know the right walls in advance. Use the monotonic stack version: it settles water layer by layer as soon as a taller bar arrives on the right, so the running total is always correct for the bars seen so far, assuming the stream ends there.
- **"The array is huge and split across machines."** Each machine computes its local answer plus its local max. A second pass shares the prefix max from the left and the suffix max from the right with each machine, which then recomputes its water using `min(globalLeftMax, globalRightMax)` at its edges. It's a classic two-pass parallel prefix (scan).
- **"In 2D, what if some cells are holes (drains) in the middle of the map?"** Seed the heap with those cells too, at their own height. Water drains to them exactly like to the border.
- **"Why is the 2D algorithm correct?"** When a cell is popped, its level is the lowest boundary level that can hold water around it. Any escape path from a neighbour must cross the current boundary, and every point on that boundary is at least `level` high (the heap pops in increasing order). So the neighbour fills to at least `level`, and exactly `level` because the popped cell itself is an escape route at that height.
