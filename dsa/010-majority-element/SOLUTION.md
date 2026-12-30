# 010 · Majority Element: Solution and analysis

## Why interviewers ask this

- **The hash map answer is easy; the O(1) space answer is a famous algorithm.** Boyer-Moore voting finds the majority in one pass with two variables. Interviewers want to know if you know it and, more importantly, if you can explain **why** it works.
- **The verification pass separates careful candidates.** Boyer-Moore always returns *some* candidate. If there's no majority, that candidate is meaningless. Forgetting the second pass is the most common bug.
- **The n/k generalisation is a real streaming algorithm.** Misra-Gries (L3) finds "heavy hitters" in a stream with fixed memory. It's used for network traffic monitoring (which IPs send the most packets), finding hot keys in a cache, and as a building block in database query planners.

**At SDE-2 level, they expect you to:** give the hash map solution, then Boyer-Moore with a clear intuition for why it works, include the verification pass without being reminded, and extend to n/3 (or n/k) with the right number of candidates.

## The key idea

Think of it as a fight where every two **different** values knock each other out. Pair each majority element with a non-majority one and remove both. Because the majority has more than half of the elements, some of it must be left standing.

Boyer-Moore does this pairing on the fly with a candidate and a counter:

```
nums = [2, 2, 1, 1, 1, 2, 2]

x   action                 candidate  count
2   count 0 -> take it         2        1
2   same                       2        2
1   different, cancel          2        1
1   different, cancel          2        0
1   count 0 -> take it         1        1
2   different, cancel          1        0
2   count 0 -> take it         2        1    -> candidate 2
```

Every decrement cancels one copy of the candidate against one different value. The majority can lose at most as many copies as there are non-majority values, which is fewer than half. So it survives.

**But** if no majority exists, the survivor is just "whoever was last standing". `[1, 2, 3]` ends with 3. So you count the candidate in a second pass.

## How to recognise this pattern

- "Appears more than n/2 (or n/k) times" or "dominant", "leader", "heavy hitter".
- A constraint of O(1) extra space (or fixed memory on a stream) for a counting problem.
- You only need the frequent items, not exact counts for everything.

Other problems that use it: **Majority Element II** (more than n/3), **Dominant Index**, **Check If a Number Is Majority Element in a Sorted Array** (binary search instead), **Top K Frequent Elements (005)** for the exact version.

## Approaches

**1. Brute force: O(n²).** For each value, count it by scanning.

**2. Hash map: O(n) time, O(n) space.** Count everything; return the value with count > n/2.

**3. Sort: O(n log n) time.** If a majority exists, it occupies the middle index `n/2`. Check the middle value's count (or use the property alone if a majority is guaranteed). Needs a copy or modifies the input.

**4. Boyer-Moore: O(n) time, O(1) space.** Optimal.

```
candidate, count = null, 0
for x in nums:
  if count == 0: candidate, count = x, 1
  elif x == candidate: count += 1
  else: count -= 1
verify candidate with a second counting pass
```

**How to talk through it:** "A hash map of counts gives O(n) time and O(n) space. Sorting puts the majority at the middle in O(n log n). To get O(1) space I'd use Boyer-Moore voting: different values cancel each other in pairs, and the majority can't be fully cancelled because it has more than half the elements. Since the problem doesn't guarantee a majority, I'll verify the candidate with a second pass."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Majority or `null` | Any O(n) counting works; `count * 2 > n` avoids fractions. |
| L2 | O(1) extra space | Boyer-Moore first pass, then a verification pass. |
| L3 | More than n/k | Misra-Gries with k - 1 counters, then verification. |

### Why k - 1 counters for "more than n/k"

At most k - 1 values can each appear more than n/k times (k of them would need more than n elements in total). Misra-Gries keeps k - 1 candidate counters. When a value arrives that isn't a candidate and there's no free slot, it decrements **all** k - 1 counters. That cancels k distinct values at once (the newcomer plus one copy of each candidate). This can happen at most n/k times, so any value with more than n/k copies can't be wiped out.

Like Boyer-Moore, survivors are only **candidates**. The second pass counts them exactly.

### Why `count * 2 > n` instead of `count > n / 2`

Both are correct in JavaScript, but the multiplied form avoids fractions and makes the "strictly more than" rule obvious: with n = 4, `count = 2` gives `4 > 4`, false. In languages with integer division, `count > n / 2` with `n = 5` becomes `count > 2`, which happens to be right, but it's easy to get wrong in the n/k version.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function majorityElement(nums: number[]): number | null {
  const candidate = boyerMooreCandidate(nums);
  if (candidate === null) return null;
  let count = 0;
  for (const x of nums) if (x === candidate) count++;
  return count * 2 > nums.length ? candidate : null;
}

// Misra-Gries core
const c = counters.get(x);
if (c !== undefined) counters.set(x, c + 1);
else if (counters.size < k - 1) counters.set(x, 1);
else for (const [y, cy] of counters) {        // cancel k distinct values
  if (cy === 1) counters.delete(y); else counters.set(y, cy - 1);
}
```

Deleting from a `Map` while iterating over it with `for...of` is safe in JavaScript: entries already visited are unaffected, and deleted entries are simply skipped.

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `boyerMooreCandidate` | O(n) | O(1) |
| `majorityElement` | O(n), two passes | O(1) |
| `majorityElementsK` | O(n · k) worst case | O(k) |

The O(n · k) comes from the "decrement all" step. Each value can cause at most one full decrement, and there are at most n/k of them in total, but each costs O(k). For small k (2 or 3), it's effectively linear.

## Common mistakes

1. **Skipping the verification pass**, so `[1, 2, 3]` returns 3.
2. **Using `>=` instead of `>`**: exactly half is not a majority.
3. **Replacing the candidate when the count hits zero** on the *same* element that decremented it. The algorithm takes the *next* element as the new candidate, which is what the spec pins down.
4. **Using one counter for the n/3 version**, or k counters instead of k - 1.
5. **In Majority Element II, checking "decrement" before "is it the other candidate?"**, so a value matching candidate 2 decrements both counters.
6. **Sorting the input in place** to find the middle element, which modifies the caller's array.
7. **Returning survivors without counting them** in the n/k version.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| finds the majority | The core behaviour. |
| exactly half, no majority, empty | Strict threshold and `null` (mistakes 1 and 2). |
| single, all equal, negatives, zero | Edge cases; `0` as a valid answer (not falsy). |
| random vs brute, input unchanged | 300 seeded arrays; catches in-place sorting (mistake 6). |
| exact candidate outputs | Pins the Boyer-Moore pass, including `[2, 2, 1, 1]` (mistake 3). |
| candidate finds a forced majority | 300 seeded arrays where a majority is planted at random positions. |
| verification catches false positives | `[1, 1, 2, 2, 3]` ends on 3, which isn't a majority. |
| 200k values | Linear time, with and without a majority. |
| n/k examples, strict threshold, `k` validation | The L3 contract (mistakes 4 and 7). |
| n/k random vs brute for k = 2..6 | 400 seeded cases. |
| 200k values with k = 3 | Two qualifying values among many random ones. |

## How to test

```bash
cd practice/dsa
npm test -- 010
npx vitest 010                  # watch mode
npx vitest run 010 -t "L2"      # one level
npm run test:solution -- 010
```

## Follow-up questions to expect

- **"The data is a stream and you can't do a second pass."** Boyer-Moore and Misra-Gries still give you candidates in fixed memory. Without a second pass you can't confirm them, but Misra-Gries counters also give a guaranteed **lower bound** on each candidate's frequency (the true count is at most n/k more). For approximate heavy hitters that's often enough.
- **"Find the majority across 100 machines."** Run Boyer-Moore on each machine, then merge: candidates with counts can be combined like votes (same candidate: add; different: subtract the smaller from the larger). Then one more distributed pass to verify.
- **"The array is sorted."** If a majority exists it's at `nums[n/2]`. Check with two binary searches (first and last occurrence) in O(log n).
- **"Why does Boyer-Moore fail without a majority?"** Its correctness argument depends on the majority having more copies than all other values combined. Without that, the survivor depends on the order of the input.
- **"Majority in a sliding window or in subarray queries?"** Use a segment tree whose nodes store a Boyer-Moore (candidate, count) pair, since two pairs can be merged; then verify each query's candidate with a sorted list of positions per value and binary search.
