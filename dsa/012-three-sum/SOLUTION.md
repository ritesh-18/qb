# 012 · 3Sum: Solution and analysis

## Why interviewers ask this

- **It tests whether you can turn a hash-map habit into a sorting insight.** Most people know Two Sum with a hash map. 3Sum asks: now that there are three numbers and duplicates must be removed, what's the cleanest approach? Sorting first makes both the search and the de-duplication simple.
- **Duplicate handling is the real exam.** Nearly everyone finds the triplets. Many candidates then return `[-1, 0, 1]` twice, or patch it with a `Set` of joined strings. Interviewers watch whether you skip duplicates structurally, by moving past equal neighbours in the sorted array.
- **The k-Sum follow-up checks recursion and generalisation.** Can you see that 4Sum is "fix one number, then solve 3Sum", and write it once for any k?
- **Real-world echo:** "find combinations of items that hit a total" shows up in reconciliation (matching payments to invoices), and in cart and bundle pricing. Real versions are usually bounded subset-sum problems, and the lesson about sorting and pruning carries over.

**At SDE-2 level, they expect you to:** explain the O(n³) brute force in one sentence, move straight to sort plus two pointers, write it bug-free with correct duplicate skipping in about 20 minutes, and sketch k-Sum.

## The key idea

Sort the array. Fix the first value `a[i]`. Now you need two values to the right of `i` that sum to `-a[i]`, and because the rest is sorted, two pointers find all such pairs in one pass.

```text
 sorted: [-4, -1, -1, 0, 1, 2]
           i   lo              hi       -4 + -1 + 2 = -3 < 0 → lo++
               i   lo          hi       -1 + -1 + 2 =  0  ✓ record, lo++, hi--
               i       lo  hi           -1 +  0 + 1 =  0  ✓ record
                   i  (a[i] == a[i-1] → skip: same first value gives the same triplets)
```

Why two pointers work on a sorted array: if the sum is too small, the only way to grow it is to move `lo` right (moving `hi` left can only shrink it). If it's too big, move `hi` left. Each step throws away one candidate that can't be part of any answer, so the scan is O(n).

Duplicates are skipped in two places:

1. **First value:** if `a[i] === a[i-1]`, every triplet starting with it was already found.
2. **Second value:** after recording a triplet, move `lo` past all copies of `a[lo]`. (`hi` then moves by itself, because the sum changes.)

## How to recognise this pattern

- "Find pairs, triplets or groups that sum to a target", especially with "no duplicate answers".
- The order of the input doesn't matter, so **sorting is allowed**. Sorting costs O(n log n), which is cheap next to O(n²).
- You'd write nested loops, and the inner loop searches for a value: on sorted data that inner search becomes two pointers.

Other problems using the same idea: Two Sum II (sorted input), 3Sum Closest (this L2), 4Sum (this L3), Valid Triangle Number, 3Sum Smaller.

## Approaches

**Brute force: three nested loops.** O(n³) time. Put each sorted triplet's key in a `Set` to remove duplicates. With 3,000 numbers that's about 4.5 billion combinations.

```text
for i < j < k: if a[i]+a[j]+a[k] == 0: add sorted triple to set
```

**Better: hash set for the third value.** For each pair `(i, j)`, look up `-(a[i] + a[j])` in a set of values seen between them. O(n²) time, but de-duplication still needs a set of string keys, and the code is fiddlier than it looks.

**Optimal: sort plus two pointers.** O(n²) time, O(1) extra space besides the sorted copy and the output. Duplicates are skipped by position, so no string keys are needed.

**How to talk through it in an interview:** "Brute force is O(n³). I can get O(n²) by fixing one number and solving Two Sum on the rest. If I sort first, Two Sum becomes two pointers, and duplicates become neighbours, so I can skip them without a set. Sorting is O(n log n), which is dominated by the O(n²) scan."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Unique triplets summing to 0, input untouched | Sort a **copy**. Skip duplicate first values and duplicate second values. Early `break` once `a[i] > 0`. |
| L2 | O(n²) proven by a 3,000-element test, plus `threeSumClosest` | The same skeleton, but track the best distance instead of exact matches. Return immediately on an exact hit. |
| L3 | `kSum(nums, k, target)` | Recursion: k-Sum fixes one value and calls (k−1)-Sum on the suffix, until k = 2 runs two pointers. Prune when the smallest or largest possible sum is out of range. |

### Why sort a copy?

Callers don't expect a "find" function to reorder their array. In a code review, mutating an argument is a real bug: imagine the array is also used to render a list on screen. `[...nums].sort((x, y) => x - y)` costs O(n) extra memory and avoids the surprise. Note the comparator: JavaScript's default `sort()` compares as strings, so `[10, 9, -1]` would sort as `[-1, 10, 9]`.

### Why the pruning in k-Sum is safe

In sorted order, the smallest sum that can start with `a[i]` is at least `a[i] * k`. If that's already above `target`, no later `i` can work either, so `break`. The largest sum that uses `a[i]` is at most `a[i] + a[n-1] * (k-1)`. If that's below `target`, this `i` is too small, but a later one might work, so `continue`. Pruning doesn't change the worst case, but it makes real inputs much faster.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function threeSum(nums: number[]): number[][] {
  const a = [...nums].sort((x, y) => x - y);
  const result: number[][] = [];
  for (let i = 0; i < a.length - 2; i++) {
    const first = a[i]!;
    if (first > 0) break;
    if (i > 0 && first === a[i - 1]) continue;
    let lo = i + 1, hi = a.length - 1;
    while (lo < hi) {
      const sum = first + a[lo]! + a[hi]!;
      if (sum < 0) lo++;
      else if (sum > 0) hi--;
      else {
        result.push([first, a[lo]!, a[hi]!]);
        lo++; hi--;
        while (lo < hi && a[lo] === a[lo - 1]) lo++;
      }
    }
  }
  return result;
}

function kSumFrom(a: number[], start: number, k: number, target: number): number[][] {
  // k === 2: the same two-pointer loop as above, on a[start..]
  const result: number[][] = [];
  for (let i = start; i <= a.length - k; i++) {
    const v = a[i]!;
    if (i > start && v === a[i - 1]) continue;
    if (v * k > target) break;
    if (v + a[a.length - 1]! * (k - 1) < target) continue;
    for (const rest of kSumFrom(a, i + 1, k - 1, target - v)) result.push([v, ...rest]);
  }
  return result;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `threeSum` | O(n log n + n²) = O(n²) | O(n) for the sorted copy, plus the output |
| `threeSumClosest` | O(n²) | O(n) for the sorted copy |
| `kSum` | O(n^(k−1)) for k ≥ 2 | O(n) for the copy, O(k) recursion depth, plus the output |

## Common mistakes

1. **Using `nums.sort()` without a comparator.** It sorts numbers as strings. Every negative-number test then fails in confusing ways.
2. **Sorting the caller's array in place.** The tests check the input is unchanged.
3. **Skipping duplicates of the first value with `a[i] === a[i+1]`** (looking forward). That skips the first copy and loses triplets like `[-1, -1, 2]`. Look backward: `i > 0 && a[i] === a[i-1]`.
4. **Forgetting to move both pointers after a match**, which loops forever, or moving only `lo` past duplicates but checking `a[lo] === a[lo+1]` before incrementing, which is an off-by-one.
5. **De-duplicating with a `Set` of `join(',')` strings.** It works, but it's O(n²) extra memory in the worst case and signals you didn't see the structural fix. Mention it as a fallback only.
6. **In `threeSumClosest`, initialising `best` to a made-up value like `0`.** If `0` happens to be closer to `target` than every real sum, the function returns a sum that no three numbers make. Start from a real sum, such as the first three sorted values.
7. **In k-Sum, pruning with `continue` where `break` is correct (or the reverse).** Using `break` for "too small" throws away valid answers.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | The core behaviour, with each triplet sorted. |
| no answer / fewer than 3 | Empty and tiny inputs return `[]` without crashing. |
| many duplicates | Each triplet once, including `[0, 0, 0]` from four zeros (mistakes 3 and 5). |
| input not modified | Catches in-place sorting (mistake 2). |
| L1 brute-force comparison | 300 seeded random arrays with many duplicates and negatives. |
| 3,000 numbers | O(n²) passes easily; O(n³) does not. |
| `threeSumClosest` examples and brute force | Accepts either of two equally close sums, by checking the distance and that the sum is achievable. |
| `threeSumClosest` with fewer than 3 | `RangeError`. |
| `threeSumClosest` 3,000 numbers | All values odd, so no exact hit: the scan must really be O(n²). |
| 4Sum example, all-equal, large values | The k = 4 case, plus sums up to 4e9. |
| k = 2, k = 3, k > n | The recursion's base case and the degenerate case. |
| invalid k | `RangeError` for k < 2 or a fractional k. |
| k = 4 and k = 5 brute force | The general recursion matches every combination. |

## How to test

```bash
cd practice/dsa
npm test -- 012
npx vitest 012                  # watch mode
npx vitest run 012 -t "L2"      # one level
npm run test:solution -- 012
```

## Follow-up questions to expect

- **"Can you do better than O(n²)?"** Not in general. 3Sum is the problem that a whole family of "3SUM-hard" problems is reduced to. There are slightly sub-quadratic algorithms in theory, but for interviews O(n²) is accepted as optimal.
- **"What if you only need to count the triplets, and values are small (say -1000..1000)?"** Count how often each value appears, then loop over pairs of distinct values `(x, y)` and look up `-(x + y)` in the counts, handling equal values with combinations (`c choose 2`, `c choose 3`). That's O(V²) where V is the value range, independent of n.
- **"The array is too big for one machine."** Sort and partition by value range across machines. For each fixed first value, the two-pointer search only touches values in a known range, so each worker can handle a slice of first values and read the ranges it needs. In practice you'd first ask whether an exact answer over the full set is needed at all.
- **"Return the indices, not the values."** Sort an array of indices by value instead of sorting the values. The two-pointer logic is the same; you read `nums[idx[lo]]`.
- **"Why not a hash map like Two Sum?"** You can get O(n²) with hashing too, but de-duplication becomes awkward, and sorting gives O(1) extra space for the search. With hashing you'd still need a set of triplet keys.
