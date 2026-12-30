# 035 · Search in Rotated Sorted Array: Solution and analysis

## Why interviewers ask this

- **It's the most-asked binary search variant.** It shows up on nearly every list of top interview questions, and interviewers use it because there are several clean solutions and many ways to get the conditions slightly wrong.
- **It tests reasoning about invariants under pressure.** You have to state precisely which half is sorted, and whether the target can be inside it, with correct `<` versus `<=`. Off-by-one errors here are easy to make and easy to spot in review.
- **The duplicates follow-up (L3) tests honesty about complexity.** A good candidate explains that the worst case becomes O(n) and why. A weaker one claims O(log n) and moves on.

**At SDE-2 level, they expect you to:** produce a correct O(log n) solution in 15 to 20 minutes, talk through both the one-pass and two-pass approaches, test it yourself on a two-element array, and handle duplicates.

## The key idea

Split the range at `mid`. **At least one of the two halves is always fully sorted.** (The rotation point can only be in one of them.) You can tell which by comparing the ends:

- If `nums[lo] <= nums[mid]`, the left half `[lo, mid]` is sorted.
- Otherwise the right half `[mid, hi]` is sorted.

For the sorted half you know its exact range of values, so you can check whether the target lies inside it. If it does, search there. If not, search the other half.

```
 nums = [4, 5, 6, 7, 0, 1, 2], target = 0
 lo=0 mid=3 hi=6 : nums[0]=4 <= nums[3]=7, so the LEFT half [4..7] is sorted.
                   Is 0 in [4, 7)? No  → search right: lo = 4
 lo=4 mid=5 hi=6 : nums[4]=0 <= nums[5]=1, left half [0..1] is sorted.
                   Is 0 in [0, 1)? Yes → hi = 4
 lo=4 mid=4      : nums[4] = 0, found at index 4
```

## How to recognise this pattern

- "Sorted, but rotated", "shifted", or "circular".
- You must find a value in O(log n), and the data is *almost* sorted: made of a small number of sorted pieces.
- One comparison of `lo`, `mid` and `hi` can reveal the structure of the range.

Other problems that use it: 034 (find the minimum), "Search in Rotated Sorted Array II" (L3 here), and "Find in Mountain Array" (find the peak, then search each sorted side).

## Approaches

**1. Linear scan: O(n).** `nums.indexOf(target)`.

**2. Two passes: O(log n).** Find the rotation index `p` with question 034's method. The array is then two sorted runs, `[0, p)` and `[p, n)`. Compare the target with `nums[n - 1]` to pick the run, and binary search it. Easy to reason about, because it reuses two known pieces.

**3. One pass: O(log n).** The "which half is sorted?" method above. Shorter, and the one most interviewers expect.

In an interview: "Option 1 ignores the sorting. I could find the pivot first and then binary search one run: two log n passes, easy to get right. Or I can do it in one pass, because one half of any range is always sorted. I'll do the one-pass version and test it on `[3, 1]`."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Find the index | One pass: decide which half is sorted, check whether the target lies in it. |
| L2 | O(log n) proven by a performance test | Same code. The tests also put the pivot at both extremes. |
| L3 | Duplicates | When `nums[lo] === nums[mid] === nums[hi]`, you can't tell which half is sorted. Shrink both ends by one and continue. |

### Why `<=` in `nums[lo] <= nums[mid]`

When the range has two elements, `lo === mid`. Then `nums[lo] === nums[mid]` and the "left half" is a single element, which is trivially sorted. With `<` instead, a two-element range like `[3, 1]` searching for 1 takes the wrong branch. That's why the tests check `[3, 1]` and `[1, 3]`.

### Why the target checks are half-open

In the left branch we test `nums[lo] <= target < nums[mid]`. The upper end is strict because `target === nums[mid]` was already handled. The right branch is `nums[mid] < target <= nums[hi]` for the same reason.

### Why L3 is O(n) in the worst case

Take `[1, 1, 1, 1, 1, 2, 1, 1, 1]`. Looking at `lo`, `mid` and `hi` you see 1, 1, 1, the same as in `[1, 1, 1, 2, 1, 1, 1, 1, 1]`, where the 2 is on the other side. No comparison can tell you which half holds the 2, so the algorithm has to fall back to shrinking one step at a time. Any algorithm faces the same problem: an array of all 1s with a single 2 hidden somewhere needs every position checked in the worst case.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function searchRotated(nums: number[], target: number): number {
  let lo = 0, hi = nums.length - 1;
  while (lo <= hi) {
    const mid = lo + ((hi - lo) >> 1);
    const m = nums[mid]!;
    if (m === target) return mid;
    if (nums[lo]! <= m) {                              // left half sorted
      if (nums[lo]! <= target && target < m) hi = mid - 1;
      else lo = mid + 1;
    } else {                                           // right half sorted
      if (m < target && target <= nums[hi]!) lo = mid + 1;
      else hi = mid - 1;
    }
  }
  return -1;
}

// L3 adds one branch before the others:
//   if (nums[lo] === m && m === nums[hi]) { lo++; hi--; continue; }
```

Shrinking both ends in L3 is safe because `nums[lo]` and `nums[hi]` equal `nums[mid]`, which we already know isn't the target.

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `searchRotated` | O(log n) | O(1) |
| `searchRotatedWithDuplicates` | O(log n) average, O(n) worst case | O(1) |

## Common mistakes

1. **`nums[lo] < nums[mid]` instead of `<=`.** Breaks on two-element ranges like `[3, 1]`.
2. **Checking only one end of the sorted half.** `target < nums[mid]` alone isn't enough: the target must also be `>= nums[lo]`, otherwise it may be in the other half.
3. **Deciding the sorted half by comparing the target, not the ends.** The structure of the range comes from `nums[lo]`, `nums[mid]` and `nums[hi]`. The target only decides which way to go once you know which half is sorted.
4. **Assuming the array is actually rotated.** An unrotated array must work too, and so must rotation by n − 1.
5. **In L3, shrinking only one end when all three are equal,** or shrinking when only two are equal. `[3, 1, 1]` has `nums[mid] === nums[hi]` but `nums[lo]` differs, and the normal rule works there.
6. **Returning an index in L3.** With duplicates, "which index?" is ambiguous, which is why L3 returns a boolean.
7. **Finding the pivot with a linear scan** in the two-pass approach. Then the whole thing is O(n).

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | Found, not found, first and last index. |
| empty, one and two elements | `[3, 1]` and `[1, 3]` catch the `<` versus `<=` bug. |
| unrotated and negative values | The method must not assume a rotation. |
| every element of every rotation | Exhaustive on a small array, including missing values in every gap. |
| matches `indexOf` on 500 random arrays | Brute-force comparison on random sizes and rotations. |
| 200,000 searches on 200,000 elements | Proves O(log n). |
| exact indices on a large array | Index arithmetic around the pivot. |
| pivot at either extreme | Rotations by 1 and n − 1 are where one half is nearly empty. |
| ±10^9 values | No assumptions about small values. |
| L3 classic examples | `[1, 0, 1, 1, 1]` breaks the L1 code. |
| ends and middle all equal | The 2 hidden on the left or right side, and all equal with no target. |
| random arrays with many duplicates | Every rotation, compared with `includes`. |
| fast when duplicates are rare | The extra branch mustn't slow down normal input. |

## How to test

```bash
cd practice/dsa
npm test -- 035
npx vitest 035                  # watch mode
npx vitest run 035 -t "L2"      # one level
npm run test:solution -- 035
```

## Follow-up questions to expect

- **"Which approach would you put in production code?"** Often the two-pass one: `findPivot` and `binarySearch` are separately testable and reusable, and the extra log n steps cost nothing. The one-pass version is clever but harder to review.
- **"What if the array was rotated more than once?"** Rotating a rotated array is still a single rotation of the original (the rotations add up modulo n), so nothing changes.
- **"What if it's sorted in descending order and rotated?"** Flip the comparisons. Better: write the invariant down first ("one half is monotonic"), then derive the conditions.
- **"Return the first occurrence in L3."** You can't do it reliably in O(log n). Find the pivot with the duplicate-tolerant method from 034, then do a lower-bound search on the correct run. Worst case is still O(n).
- **"How do you test this kind of code?"** Exhaustively for small n: every rotation of a small sorted array, every element plus every gap. That catches almost all off-by-one bugs in seconds.
