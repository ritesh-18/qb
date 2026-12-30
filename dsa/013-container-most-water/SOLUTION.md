# 013 · Container With Most Water: Solution and analysis

## Why interviewers ask this

- **The code is five lines; the reasoning is the test.** Almost anyone can write "move the shorter side". Interviewers ask *why* it's safe to throw that line away, because that's what separates someone who memorised the answer from someone who can design a greedy algorithm (one that makes a locally best choice at each step and never revisits it).
- **It's the standard example of the "shrinking window from both ends" proof.** The same argument powers Two Sum II, 3Sum (question 012) and Trapping Rain Water (question 014).
- **Follow-ups test understanding, not memory.** "Return the indices" and "what if the lines aren't evenly spaced?" are easy if you understand the proof and confusing if you don't.

**At SDE-2 level, they expect you to:** state the O(n²) brute force, give the O(n) two-pointer solution, and explain in two or three sentences why moving the shorter line can't skip the best answer.

## The key idea

Start with the widest container: the first and last lines. Any other container is narrower. So the only way to beat the current one is to find a **taller** limiting height.

```text
 heights: [1, 8, 6, 2, 5, 4, 8, 3, 7]
           i                       j      min(1, 7) × 8 = 8
              i                    j      min(8, 7) × 7 = 49  ← best
              i                 j         min(8, 3) × 6 = 18
              i              j            min(8, 8) × 5 = 40
              ...
```

**Why move the shorter line?** Say `h[i] < h[j]`. Every container that uses line `i` with some partner `k` between them has a width smaller than `j - i`, and a height at most `h[i]` (the shorter side limits the water). So all of them hold less than the container we've just measured. Line `i` can't be part of anything better, so we discard it with `i++`. Each step discards one line for good, so there are at most n − 1 steps.

If the heights are equal, moving either side is safe by the same argument: both lines are "the shorter one".

## How to recognise this pattern

- You pick **two positions** in an array, and the score depends on the **distance** between them and some property of each end.
- The brute force is "check every pair", and you can argue that one end can be thrown away after each comparison.
- The question hints at O(n) or "one pass" on an unsorted array, which rules out sorting.

Other problems using the same idea: Two Sum II (sorted), Trapping Rain Water (question 014), Boats to Save People, and "max score of a pair" questions where the score is `min(a, b) × distance`.

## Approaches

**Brute force: every pair.** O(n²) time, O(1) space.

```text
best = 0
for i < j: best = max(best, min(h[i], h[j]) * (j - i))
```

**A tempting but wrong "better" approach: sort by height.** Sorting loses the positions you need for the width unless you carry indices along, and then you still need extra work (for example, the tallest-first sweep that tracks the leftmost and rightmost index seen so far). It's O(n log n) and harder to explain. It's worth knowing, but it isn't the expected answer.

**Optimal: two pointers from the ends.** O(n) time, O(1) space, with the discard argument above.

**How to talk through it in an interview:** "Brute force checks all pairs. To do better I start with the widest pair. Width only shrinks from here, so I need a taller limiting line. The shorter of the two current lines can't be in any better container, since every container it could make is narrower and no taller. So I drop it and continue. That's one pass."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct maximum area | Any correct approach. Brute force is acceptable as a first step. |
| L2 | O(n) time, O(1) space, 200,000 lines | Two pointers. Tests include increasing, flat and valley shapes, which break some "clever" shortcuts. |
| L3 | Return the pair; uneven x-coordinates | The pair is recorded whenever the best improves. For uneven spacing only the width formula changes: the argument needs width to shrink as the pointers move inwards, and strictly increasing `xs` guarantees that. |

### Why the proof survives uneven spacing

The discard argument used only two facts: the container's height is limited by the shorter line, and every container formed with a line strictly between `i` and `j` is narrower than `xs[j] - xs[i]`. Both remain true when `xs` is strictly increasing. If `xs` were unsorted, "inwards" would no longer mean "narrower", and the algorithm would be wrong. That's why the function validates `xs` instead of assuming.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important part:

```ts
export function maxArea(heights: number[]): number {
  let i = 0;
  let j = heights.length - 1;
  let best = 0;
  while (i < j) {
    const hi = heights[i]!;
    const hj = heights[j]!;
    best = Math.max(best, Math.min(hi, hj) * (j - i));
    if (hi < hj) i++;
    else j--;
  }
  return best;
}
```

`maxAreaPair` is the same loop with `pair = [i, j]` saved whenever `best` improves. `maxAreaPositioned` replaces `(j - i)` with `(xs[j] - xs[i])` after validating the inputs.

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `maxArea` | O(n) | O(1) |
| `maxAreaPair` | O(n) | O(1) |
| `maxAreaPositioned` | O(n), including validation | O(1) |

## Common mistakes

1. **Moving the taller line.** It can never help: the height stays limited by the shorter line while the width shrinks. The random brute-force test catches this quickly.
2. **Computing `(j - i + 1)` as the width.** Lines are at positions, not cells. Two adjacent lines are 1 apart.
3. **Treating it like Trapping Rain Water** and subtracting the lines in between. Here the lines in between don't occupy space.
4. **Not being able to justify the greedy step.** "It just works" is a weak answer. Practise the two-sentence argument.
5. **Assuming the max is at the widest pair or at the tallest line.** `[2, 100, 100, 2]` has its best container in the middle.
6. **In L3, forgetting to validate `xs`.** Unsorted coordinates silently give wrong answers.
7. **Overflow worries in the wrong place.** In JavaScript, `1e6 × 2e5` fits easily in a double. In Java or C++, heights up to 10⁴ times widths up to 10⁵ still fit in a 32-bit int, but bigger inputs need a 64-bit type. Mention it.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | The core behaviour. |
| fewer than 2 lines, 2 lines, a zero-height line | Edge cases and the loop's boundary. |
| all equal and monotonic | Ties and one-sided shapes. |
| tall lines in the middle | The best container isn't always the widest (mistake 5). |
| L1 brute-force comparison | 500 seeded random arrays against checking every pair. |
| 200,000 lines: random, increasing, all equal, valley | O(n) passes; O(n²) can't finish. Known answers for the structured shapes. |
| `maxAreaPair` examples and brute-force area | Any optimal pair is accepted, so the test checks the pair's area, not the exact indices. |
| `maxAreaPositioned` examples and validation | Widths come from `xs`; bad input gives `RangeError` (mistake 6). |
| `maxAreaPositioned` brute-force comparison | Random strictly increasing coordinates, including negative ones. |

## How to test

```bash
cd practice/dsa
npm test -- 013
npx vitest 013                  # watch mode
npx vitest run 013 -t "L2"      # one level
npm run test:solution -- 013
```

## Follow-up questions to expect

- **"Prove it more formally."** Invariant: the best container either has already been measured, or lies entirely within `[i, j]`. Initially true. When `h[i] <= h[j]`, every container `(i, k)` with `k < j` is narrower than `(i, j)` and no taller, so none of them beats what we measured: the invariant holds for `[i+1, j]`. When `i == j` nothing remains, so the best has been measured.
- **"What if you can pick three lines and use the middle one as a divider?"** Each side becomes its own container, and the problem changes. Ask what is being maximised (the sum of the two?). It's a good sign to clarify rather than guess.
- **"Return all pairs that achieve the maximum."** The two-pointer scan can skip some tied pairs, because when heights are equal it discards one side. To get them all, record the maximum first, then handle ties carefully, or fall back to O(n²) if ties are rare and n is small. Saying "the greedy argument only guarantees *one* optimal pair" is the key insight.
- **"The heights arrive as a stream and you need the answer after each new line."** For the new line j, the best partner among taller-or-equal lines is the leftmost one with height ≥ h[j], which you can find with a monotonic list of "record heights" and binary search. Partners shorter than h[j] need a different structure. Explaining that split is what interviewers want here.
- **"How is this different from Largest Rectangle in Histogram?"** There, the bars in between must all be at least the rectangle's height, which needs a monotonic stack (question 026). Here, the lines in between don't matter at all.
