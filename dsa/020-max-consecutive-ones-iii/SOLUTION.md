# 020 · Max Consecutive Ones III: Solution and analysis

## Why interviewers ask this

- **It checks whether you can rephrase a problem.** "Flip at most k zeros to maximise consecutive ones" sounds like you need to choose which zeros to flip. It's really "find the longest window with at most k zeros". Once you say that sentence, the problem is a standard sliding window.
- **It's the smallest version of the "at most k exceptions" template.** Longest Repeating Character Replacement (question 016) is this problem with 26 letters instead of two values. Interviewers often ask one and then the other to see if you notice.
- **The stream follow-up is a classic.** "What if the input is an endless stream and you can't store it?" tests whether you understand what state the window actually needs: only the positions of the last k + 1 zeros.
- **Real-world echo:** "longest period of uptime allowing at most k failed health checks", "longest streak of days a user was active, allowing k missed days" (streak features in fitness and learning apps work like this), and "longest stretch of a signal above a threshold, tolerating k dropouts".

**At SDE-2 level, they expect you to:** state the rephrasing, write the O(n) window in a few minutes, and handle the stream follow-up with O(k) memory.

## The key idea

A window is "fixable" if it contains at most `k` zeros: flip them all and the window is all ones. So find the longest window with `zeros <= k`.

```text
 nums = [1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0], k = 2
         L                                     zeros=0
         L        R                            zeros=1 ... R=4: zeros=2, len 5
         L              R                      R=5: zeros=3 > 2 → move L past the first zero
                  L     R                      L=4, zeros=2
                  L                 R          R=9: len 6  ← best
                     L                 R       R=10: zeros=3 → L=5 ... len 6
```

Moving `left` forward never hurts: if `[left, right]` has too many zeros, every window starting at or before `left` and ending at `right` does too.

## How to recognise this pattern

- "Longest subarray/substring where **at most k** elements break the rule" (k flips, k replacements, k deletions, k mismatches).
- The array is binary or has a small alphabet, and the count of "bad" elements in a window is easy to maintain.
- The rule is monotonic: shrinking a window can only reduce the number of bad elements.

Other problems using the same idea: Longest Repeating Character Replacement (question 016), Max Consecutive Ones II (k = 1), Longest Subarray of 1s After Deleting One Element, Maximize the Confusion of an Exam.

## Approaches

**Brute force: every start.** For each `i`, extend right while the zero count is at most k. O(n²) time.

```text
for i: zeros = 0; for j from i: zeros += (nums[j] == 0); if zeros > k: break; best = max(best, j-i+1)
```

**Better: prefix sums plus binary search.** Count zeros with a prefix array; for each `right`, binary search the smallest `left` with `zeros(left..right) <= k`. O(n log n) time and O(n) space. Correct, but uses memory the window doesn't need.

**Optimal: sliding window.** O(n) time, O(1) space. Grow `right`; while there are more than k zeros, move `left`.

**A neat variant: the non-shrinking window.** Instead of `while (zeros > k)`, use `if`: the window never shrinks, it slides, and its final size is the answer (`n - left`). It's the same trick as question 016. It's slightly shorter but harder to explain, so lead with the `while` version.

**How to talk through it in an interview:** "Flipping at most k zeros means I'm looking for the longest window with at most k zeros. I'll grow the window to the right and, whenever it has more than k zeros, move the left edge forward until it doesn't. Each index enters and leaves once, so it's O(n) with O(1) extra space."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Longest run, `k` validated | The rephrasing to "at most k zeros". |
| L2 | One pass, O(1) extra space, 200,000 elements | Sliding window with a zero counter. No prefix arrays. |
| L3 | Report which zeros to flip; endless stream | For the flips, record the leftmost best window (update only on strictly longer) and collect its zeros. For the stream, store only the last k + 1 zero positions in a ring buffer: the window's left edge is always "just after the (k + 1)-th most recent zero". |

### Why only k + 1 zero positions for the stream?

In a stream you can't go back and read `nums[left]` to see whether it was a zero. But you don't need to: the left edge only ever jumps to "one past the oldest zero in the window", and the window holds at most k zeros. So when a new zero arrives and there are now k + 1, set `left = oldestZero + 1` and forget that zero. A ring buffer (a fixed-size array with a moving head, wrapping around with `%`) holds them in O(k) memory.

```text
 k = 2, stream: 1 0 1 0 1 1 0 1 ...
 zeros seen at positions 1, 3        → window starts at 0
 zero at 6 arrives: zeros 1, 3, 6    → too many, left = 1 + 1 = 2, keep 3, 6
```

Positions are stored in a `Float64Array` because a long-running stream can pass 2³¹ bits, which would overflow an `Int32Array`.

### Leftmost tie-break

For each `right`, the loop finds the smallest valid `left`. The first `right` that reaches the maximum length therefore gives the smallest possible start among windows of that length. Updating only on `>` keeps it.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function bestWindow(nums: number[], k: number): [number, number] {
  let left = 0, zeros = 0, bestStart = 0, bestLen = 0;
  for (let right = 0; right < nums.length; right++) {
    if (nums[right] === 0) zeros++;
    while (zeros > k) {
      if (nums[left] === 0) zeros--;
      left++;
    }
    if (right - left + 1 > bestLen) { bestLen = right - left + 1; bestStart = left; }
  }
  return [bestStart, bestLen];
}

// OnesStream.push
const pos = this.count++;
if (bit === 0) {
  this.zeros[(this.zHead + this.zCount) % cap] = pos;
  this.zCount++;
  if (this.zCount > this.k) {
    this.left = this.zeros[this.zHead]! + 1;
    this.zHead = (this.zHead + 1) % cap;
    this.zCount--;
  }
}
this.best = Math.max(this.best, pos - this.left + 1);
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `longestOnes` | O(n) | O(1) |
| `bestFlips` | O(n) | O(1), plus the output |
| `OnesStream.push` | O(1) | O(k) in total |

## Common mistakes

1. **Trying to choose which zeros to flip** (greedy or backtracking) instead of rephrasing as a window problem.
2. **Moving `left` before checking if `nums[left]` is a zero**, which decrements the counter for the wrong element.
3. **Using `if` where `while` is needed** without understanding the non-shrinking trick. Mixing the two styles gives windows that are reported as valid but aren't.
4. **Forgetting `k = 0`.** The answer is then the longest run of ones, and the window must shrink past every zero.
5. **Returning `k` or `n` as a shortcut** when `k` is large. The answer can't exceed `n`.
6. **In the stream, storing all bits or all zero positions.** Memory grows without limit. Only the last k + 1 zeros matter.
7. **In `bestFlips`, returning the zeros of the last best window instead of the first.** Use strict `>` for the update.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | The two standard answers, 6 and 10. |
| empty, all zeros, all ones | Boundaries, including `k = 0` (mistake 4). |
| large k | The answer is capped at n (mistake 5). |
| invalid k | `RangeError`. |
| L1 brute-force comparison | 600 seeded random arrays. |
| 200,000 random bits | O(n) passes; O(n²) can't. |
| alternating bits | An exact known answer, `2k + 1`. |
| a single zero in the middle | `k = 0` and `k = 1` on a large input. |
| mostly-zero arrays vs brute force | Many shrink steps (mistakes 2 and 3). |
| `bestFlips` examples and brute force | Leftmost tie-break and the zero indices (mistake 7). |
| `OnesStream` example and validation | Bits other than 0 and 1, negative k, `k = 0`. |
| `OnesStream` on every prefix | After each push, the answer equals the brute force on the prefix. |
| 2,000,000 pushes | O(1) per push. |

## How to test

```bash
cd practice/dsa
npm test -- 020
npx vitest 020                  # watch mode
npx vitest run 020 -t "L2"      # one level
npm run test:solution -- 020
```

## Follow-up questions to expect

- **"Answer many queries with different k."** Store the positions of all zeros. For a given k, the best window spans from just after zero `i` to just before zero `i + k + 1`, so the answer is the max over `i` of `zeroPos[i + k + 1] - zeroPos[i] - 1` (with sentinels at -1 and n). That's O(number of zeros) per query after O(n) preprocessing.
- **"The array is split across machines."** Each machine reports, for its chunk: the length, the number of zeros, the positions of the first k + 1 and last k + 1 zeros, and its internal best. A window crossing a boundary only depends on those edge positions, so you can merge chunks pairwise. It's the same "summarise each chunk" idea as parallel prefix computations.
- **"Each flip has a cost and you have a budget."** The window condition becomes "sum of flip costs inside ≤ budget". Costs are non-negative, so shrinking still only reduces the sum, and the same window works.
- **"Return the longest run of ones after flipping exactly k zeros."** If the array has at least k zeros, a window with fewer than k zeros can be extended or you can flip zeros elsewhere that don't matter, so the answer is the same as "at most k" in most formulations. Clarify what happens when there are fewer than k zeros in total.
- **"What about the longest streak of daily activity, allowing k missed days, on a calendar with gaps?"** Convert the dates to a sorted list of active days; a "zero" is a missing day between them. The window then counts missing days, computed as differences between dates, instead of individual zero entries. It's a common product question for streak features.
