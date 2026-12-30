# 038 · Find First and Last Position of Element in Sorted Array: Solution and analysis

## Why interviewers ask this

- **It checks that you know the two most useful binary search variants: lower bound and upper bound.** Once you have those two functions, a dozen problems become one-liners: counting, range queries, insert positions, "last version before t" (question 036).
- **It has a famous trap.** The natural first idea is "binary search for any copy, then walk left and right". That's O(n) when the run is long, and the interviewer will ask what happens when all million elements are equal. The question is designed to see whether you notice.
- **It's everywhere in practice.** Python's `bisect_left` and `bisect_right`, C++'s `std::lower_bound` and `std::upper_bound`, and Java's `TreeMap.ceilingKey` and `floorKey` are exactly these. Database range scans over a sorted index (`WHERE age BETWEEN 20 AND 30`) find the first and last matching key the same way.

**At SDE-2 level, they expect you to:** write both bounds without hesitation, explain why walking outwards is O(n), and derive the L3 range count from the two bounds immediately.

## The key idea

Two searches, each finding a **boundary** rather than a value:

- **Lower bound:** the first index where `nums[i] >= target`. If that index holds the target, it's the first copy.
- **Upper bound:** the first index where `nums[i] > target`. One before it is the last copy.

```
 nums:   5   7   7   8   8   10        target = 8
 index:  0   1   2   3   4   5
                     ^       ^
          lower bound = 3    upper bound = 5   → [3, 5 - 1] = [3, 4]
```

The two functions differ by a single character: `<` versus `<=` in the comparison. And the count of copies is `upperBound − lowerBound`.

## How to recognise this pattern

- "First", "last", "leftmost", "rightmost", "how many times does x appear?", "how many values between a and b?"
- A sorted array **with duplicates**.
- The word "boundary": you're looking for where a condition flips from false to true.

Other problems that use it: 031 (`searchInsert` is the lower bound), 036 (time-based key-value store uses the upper bound), and "Count of Smaller Numbers" style problems on sorted data.

## Approaches

**1. Linear scan: O(n).** `indexOf` and `lastIndexOf`.

**2. Binary search for any copy, then expand: O(log n + k),** where k is the number of copies. O(n) in the worst case. Mention it, then show why it fails on `[7, 7, 7, ..., 7]`.

**3. Two boundary searches: O(log n).** Lower bound and upper bound.

**4. One modified search with a flag:** a single function `findBound(nums, target, leftmost)` that keeps searching left (or right) after a match. Same complexity, and some interviewers prefer seeing one function. The two-bound version is easier to reuse.

In an interview: "Finding one copy is easy, but expanding from it can cost O(n) if the target fills the array. Instead I'll find the two boundaries: the first index with a value `>= target`, and the first index with a value `> target`. Each is a log n search."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `[first, last]` | `lowerBound`, check it's really the target, then `upperBound − 1`. |
| L2 | O(log n) with long runs | Same code. The performance test punishes expanding outwards. |
| L3 | Count values in `[lo, hi]` | `upperBound(hi) − lowerBound(lo)`. No new search logic at all. |

### Checking the lower bound

`lowerBound` returns the first index with a value `>= target`, which may be a **bigger** value, or `nums.length` if everything is smaller. So check both `first < nums.length` and `nums[first] === target` before trusting it.

### Why L3 is a nice payoff

Counting values in a range needs no new binary search. This is the reason to write `lowerBound` and `upperBound` as separate, reusable functions instead of inlining one clever loop. In a real codebase, those two helpers would live in a utility module and get used everywhere.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function lowerBound(nums: number[], target: number): number {   // first i with nums[i] >= target
  let lo = 0, hi = nums.length;
  while (lo < hi) {
    const mid = lo + ((hi - lo) >> 1);
    if (nums[mid]! < target) lo = mid + 1; else hi = mid;
  }
  return lo;
}

function upperBound(nums: number[], target: number): number {   // first i with nums[i] > target
  // identical, except the comparison is nums[mid]! <= target
}

export function searchRange(nums: number[], target: number): [number, number] {
  const first = lowerBound(nums, target);
  if (first === nums.length || nums[first] !== target) return [-1, -1];
  return [first, upperBound(nums, target) - 1];
}

export function countInRange(nums: number[], lo: number, hi: number): number {
  if (lo > hi) throw new RangeError('lo must be <= hi');
  return upperBound(nums, hi) - lowerBound(nums, lo);
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `searchRange` | O(log n), two searches | O(1) |
| `countInRange` | O(log n), two searches | O(1) |

## Common mistakes

1. **Expanding outwards from one match.** O(n) for long runs. The L2 tests catch it.
2. **Returning early when `nums[mid] === target`** inside a bound search. You found *a* copy, not the boundary.
3. **Not checking `nums[first] === target`.** `lowerBound` happily returns the position of the next bigger value.
4. **Swapping `<` and `<=` between the two bounds.** Lower bound moves right on `<`, upper bound moves right on `<=`. Write both comparisons down and test on `[2, 2, 2]`.
5. **Using `hi = nums.length - 1` with the half-open template.** Then "every element is smaller than the target" can't be represented, and the last element is never excluded properly.
6. **Off by one in the count.** The count is `upperBound(hi) − lowerBound(lo)`, with no `+ 1`, because upper bound already points one past the last match.
7. **Forgetting the empty array.** With the half-open template it works naturally: both bounds return 0.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | Runs, single copies at both ends, and missing values. |
| empty, single, all equal | The boundaries at index 0 and `n − 1`. |
| below, above, between | `lowerBound` lands on a different value and must be rejected. |
| 1,000 random arrays vs `indexOf` / `lastIndexOf` | Heavy duplicates in a small value range. |
| run of 100,000 copies | Exact boundaries on a huge run. |
| 100,000 searches for the long run | Expanding outwards would cost about 10^10 steps. |
| 100,000 mixed searches | Performance on values found and not found. |
| whole array one value | The worst case for the expand approach. |
| L3 examples, empty and edges | Inclusive ends and ranges outside the data. |
| `lo > hi` | `RangeError`. |
| random range counts vs a filter | Brute-force comparison. |
| 100,000 range counts | Proves `countInRange` is O(log n). |

## How to test

```bash
cd practice/dsa
npm test -- 038
npx vitest 038                  # watch mode
npx vitest run 038 -t "L2"      # one level
npm run test:solution -- 038
```

## Follow-up questions to expect

- **"What if the array is updated often?"** A sorted array costs O(n) per insert. Use a balanced tree (or a skip list) that also stores subtree sizes, so counting a range is still O(log n). Or, if values are small integers, a Fenwick tree (binary indexed tree) of counts.
- **"Many range-count queries on fixed data?"** Exactly this solution: sort once (O(n log n)), then each query is O(log n). If values are small and dense, a prefix-sum array over counts gives O(1) per query.
- **"How would a database do `WHERE price BETWEEN 10 AND 20`?"** With a B-tree index on price: search down the tree for the first key `>= 10` (a lower bound), then walk the leaf pages in order until a key is `> 20`. Same idea, with disk pages instead of array cells.
- **"Can you do it with one binary search?"** Find the lower bound of `target` and the lower bound of `target + 1` (for integers). That's still two searches, but with one function. For non-integers you need the upper bound.
- **"How do you make sure your boundary code is right?"** Test against `indexOf` and `lastIndexOf` on thousands of small random arrays with lots of duplicates. That catches almost every `<` versus `<=` bug, and it's exactly what these tests do.
