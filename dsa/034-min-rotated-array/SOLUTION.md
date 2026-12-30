# 034 · Find Minimum in Rotated Sorted Array: Solution and analysis

## Why interviewers ask this

- **It tests binary search when the array isn't fully sorted.** You can't compare with a target, because there is no target. You have to find a property that tells you which half to keep. That reasoning is the real skill.
- **It's the foundation for question 035.** "Search in a rotated array" is much easier once you can find the rotation point.
- **Rotated sorted data appears in practice.** Circular buffers (a ring of log entries where the newest overwrote the oldest), log files that wrapped around, and sorted data whose start position was lost all look like this. Finding "where does the sequence restart?" is the same problem.
- **The duplicates follow-up (L3) is a known trap.** It tests whether you can explain *why* the worst case becomes O(n), instead of claiming O(log n) for everything.

**At SDE-2 level, they expect you to:** solve L1 in O(log n) in about 10 minutes, explain why comparing with the **right end** works and comparing with the left end is trickier, and handle duplicates with a clear explanation of the worst case.

## The key idea

A rotated sorted array is two sorted runs, and every value in the left run is bigger than every value in the right run:

```
 [ 4  5  6  7 | 0  1  2 ]
   left run     right run   (minimum = first element of the right run)
```

Compare `nums[mid]` with `nums[hi]` (the last element in the current range):

- `nums[mid] > nums[hi]`: mid is in the left run, which is bigger than everything on the right. The minimum is strictly to the right of mid. `lo = mid + 1`.
- `nums[mid] < nums[hi]`: mid to hi is sorted, so mid is the smallest of that stretch. The minimum is mid or to its left. `hi = mid`.

```
 [4, 5, 6, 7, 0, 1, 2]   lo=0 hi=6 mid=3: 7 > 2  → lo = 4
              [0, 1, 2]  lo=4 hi=6 mid=5: 1 < 2  → hi = 5
              [0, 1]     lo=4 hi=5 mid=4: 0 < 1  → hi = 4
 lo == hi == 4 → minimum is nums[4] = 0
```

This also works when the array isn't rotated at all: every `nums[mid] < nums[hi]`, so `hi` walks down to 0.

## How to recognise this pattern

- "Sorted, then rotated" or "a circular sorted list".
- You need a pivot, a break point or a peak in O(log n): the place where an otherwise monotonic sequence changes.
- No target value to compare with, so you compare elements with each other (`mid` with `hi`, or `mid` with `mid + 1`).

Other problems that use it: 035 (search in a rotated array), "Find Peak Element" (compare `mid` with `mid + 1`), and "Single Element in a Sorted Array".

## Approaches

**1. Linear scan: O(n).** Return the smallest value. Or find the first `i` where `nums[i] < nums[i - 1]`.

**2. Binary search comparing with `nums[0]`: O(log n).** Works, but needs a special case for an unrotated array (every element is `>= nums[0]`, so you'd wrongly walk right).

**3. Binary search comparing with `nums[hi]`: O(log n).** No special case. In an interview: "The array is two sorted runs, and everything in the left run is larger than everything in the right. Comparing mid with the last element tells me which run mid is in. If it's in the left run, the minimum is to its right. If it's in the right run, the minimum is mid or to its left."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | The minimum value | Compare `nums[mid]` with `nums[hi]`. Lower-bound-style loop: `while (lo < hi)`, `hi = mid`, `lo = mid + 1`. |
| L2 | O(log n) proven, plus the index | Return `lo` itself. `findMin` becomes `nums[findRotationCount(nums)]`. |
| L3 | Duplicates | When `nums[mid] === nums[hi]` you can't tell which run mid is in, so drop `hi` by one (`hi--`). |

### Why `hi--` is safe with duplicates

When `nums[mid] === nums[hi]` and `mid < hi`, the value at `hi` has another copy at `mid`. Throwing away index `hi` can't lose the minimum *value*, because if it was the minimum, `mid` still holds the same value inside the range.

### Why the worst case is O(n), and nobody can beat it

Take `[1, 1, 1, 1, 0, 1, 1]`. Every probe sees 1, 1, 1. Any algorithm that hasn't looked at the position holding 0 can't tell it apart from the all-ones array, so in the worst case every position must be read. That's a short, convincing argument to give an interviewer when they ask "can you do better?"

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function findRotationCount(nums: number[]): number {
  if (nums.length === 0) throw new RangeError('nums must not be empty');
  let lo = 0, hi = nums.length - 1;
  while (lo < hi) {
    const mid = lo + ((hi - lo) >> 1);
    if (nums[mid]! > nums[hi]!) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function findMin(nums: number[]): number {
  return nums[findRotationCount(nums)]!;
}

export function findMinWithDuplicates(nums: number[]): number {
  // ...same loop, with a third branch:
  //   if (m > h) lo = mid + 1; else if (m < h) hi = mid; else hi--;
}
```

Notice `hi = mid`, not `hi = mid - 1`: mid might be the minimum. And the loop is `lo < hi`, so `mid` is always strictly less than `hi`, which means `nums[mid] === nums[hi]` can't happen in L1 (no duplicates).

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `findMin`, `findRotationCount` | O(log n) | O(1) |
| `findMinWithDuplicates` | O(log n) average, O(n) worst case (many equal values) | O(1) |

## Common mistakes

1. **Comparing with `nums[lo]` instead of `nums[hi]`.** On an unrotated array, `nums[mid] > nums[lo]` makes you go right, away from the minimum at index 0. It can be fixed, but it needs extra checks.
2. **`hi = mid - 1` in the "mid is in the right run" branch.** Mid itself may be the minimum.
3. **`while (lo <= hi)` with `hi = mid`.** When `lo === hi`, nothing changes and the loop never ends.
4. **Assuming duplicates don't change anything.** On `[3, 1, 3]`, `nums[mid] === nums[hi]` and neither normal branch is right.
5. **Doing `lo++` instead of `hi--` for duplicates.** On `[1, 3, 3]`, mid and hi are both 3, and `lo++` throws away the 1, which is the answer. Dropping `hi` is safe because `nums[mid]` holds the same value. Dropping `lo` isn't, because nothing guarantees a copy of `nums[lo]`.
6. **Claiming O(log n) for L3.** Say average O(log n) and worst O(n), and explain why.
7. **Not handling the empty array.** Accessing `nums[0]` of `[]` gives `undefined`, which then silently flows into callers.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | Rotated and unrotated arrays. |
| one and two elements | The smallest ranges, where `mid === lo`. |
| minimum at the end, negatives | Rotation by n − 1, and no assumption about signs. |
| empty array | `RangeError`, not `undefined`. |
| every rotation of 200 random arrays | All rotation amounts, compared with a scan. |
| `findRotationCount` examples and all rotations | The index must be exact, not just the value. |
| 100,000 queries on 200,000 elements | A linear scan would take about 10^10 steps. |
| duplicate examples | `[3, 1, 3]` and `[10, 1, 10, 10, 10]` break the L1 code. |
| all equal and hidden minimum | The worst case for the `hi--` branch, and a 0 hidden among 1s on either side. |
| random arrays with many duplicates | Values from −3 to 3 force lots of ties. |
| fast when duplicates are rare | The `hi--` branch must not make normal cases linear. |

## How to test

```bash
cd practice/dsa
npm test -- 034
npx vitest 034                  # watch mode
npx vitest run 034 -t "L2"      # one level
npm run test:solution -- 034
```

## Follow-up questions to expect

- **"Find the maximum instead."** It's just before the minimum: `nums[(rotationIndex - 1 + n) % n]`.
- **"The array is a circular buffer in a logging system. How do you read the logs in order?"** Find the rotation index, then read from there to the end and wrap around. That's an O(log n) seek plus a sequential read, instead of sorting.
- **"What if the array is rotated, but sorted in descending order?"** Flip the comparisons, or think of it as searching for the maximum. Spell out the invariant again rather than guessing which signs to flip.
- **"Find the peak in an array that goes up then down."** Compare `nums[mid]` with `nums[mid + 1]`: if it's going up, the peak is to the right. Same "which side has the answer?" reasoning.
- **"How would you test this?"** Generate a sorted array, rotate it by every amount from 0 to n − 1, and compare with a brute-force minimum. That's exactly what the tests here do, and saying so shows you think about verification.
