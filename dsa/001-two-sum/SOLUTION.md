# 001 · Two Sum: Solution and analysis

## Why interviewers ask this

- **It is the "hello world" of hashing.** The question is really: "can you trade memory for time?" Almost everyone can write the double loop. The point is to notice that the inner loop is just a *lookup* ("is `target - x` somewhere?") and that a hash map does lookups in O(1).
- **It is a warm-up that sets the tone.** Many interviewers use it in the first 10 minutes to see how you clarify (can the same element be used twice? are there duplicates? what if there's no answer?), how fast you code, and whether you test your own code.
- **The follow-ups are the real interview.** Sorted input (two pointers, O(1) space), all unique pairs (deduplication), a data structure that keeps receiving numbers (design trade-offs), and later 3Sum and 4Sum build on the same idea.

**At SDE-2 level, they expect you to:** skip straight to the one-pass hash map, explain why the brute force is O(n²) in one sentence, code it bug-free in 5 minutes, and then handle the sorted and streaming variants with clear complexity trade-offs.

## The key idea

Walk the array once. For each value `x`, the partner you need is `target - x`. If you've already seen it, you're done. If not, remember `x` and its index.

```
nums = [3, 2, 4], target = 6

j=0  x=3  need 3  seen={}           -> not found, store 3->0
j=1  x=2  need 4  seen={3:0}        -> not found, store 2->1
j=2  x=4  need 2  seen={3:0, 2:1}   -> found at 1, answer [1, 2]
```

Checking **before** storing is what prevents using the same index twice: when `x = 3` and the target is 6, the map doesn't contain index 0 yet.

## How to recognise this pattern

Clues that point to "hash map of things seen so far":

- "Find two items that ..." where the relationship between them can be computed from one of them (`target - x`, `x XOR k`, `reverse(word)`).
- A brute force with a nested loop where the inner loop only searches for one specific value.
- "Return indices" (so you can't sort, which would lose positions).

Other problems that use it: **Contains Duplicate (002)**, **Subarray Sum Equals K (009)** (look for `prefix - k`), **Palindrome Pairs**, **Count pairs with difference k**.

## Approaches

**1. Brute force: O(n²) time, O(1) space.** Try every pair.

```
for i in 0..n-1:
  for j in i+1..n-1:
    if nums[i] + nums[j] == target: return [i, j]
```

**2. Sort plus two pointers: O(n log n) time, O(n) space.** Sort `(value, index)` pairs, then move pointers inward. Needs the copy because sorting destroys the original indices.

**3. One-pass hash map: O(n) time, O(n) space.** The optimal approach for unsorted input.

```
seen = {}
for j, x in nums:
  if target - x in seen: return [seen[target - x], j]
  seen[x] = j
```

**How to talk through it:** "The double loop works but is O(n²): 100,000 numbers means about 5 billion checks. The inner loop is only looking for one specific value, `target - nums[i]`, so I can replace it with a hash lookup. That makes it one pass, O(n) time, at the cost of O(n) memory. If the input were already sorted I could use two pointers and get O(1) space."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Find any valid pair | One pass, check-then-store in a `Map`. |
| L2 | 100k inputs; sorted input with O(1) space | The hash map is already O(n). For sorted input, two pointers replace the map. |
| L3 | All unique value pairs; a streaming structure | Count occurrences (a map of value to count), then decide which operation (`add` or `find`) should be cheap. |

### Why two pointers work on sorted input

With `lo` at the smallest value and `hi` at the largest:

- If the sum is too small, `nums[lo]` can't be part of any answer: even paired with the largest value it's too small. So `lo++` discards it safely.
- If the sum is too big, `nums[hi]` can't be part of any answer for the same reason. So `hi--`.

Each step throws away one element for good, so it's at most n steps, with only two integer variables.

### All pairs: deduplicate by value

Counting first and then iterating over **distinct** values makes each pair appear once. Only emit `[a, b]` when `a < b` (so `[5, 1]` is never added after `[1, 5]`), and emit `[a, a]` only if `a` appears at least twice.

### Streaming: which operation should be fast?

| Design | `add` | `find` | Good when |
| --- | --- | --- | --- |
| Count map, scan on find (this solution) | O(1) | O(d) | Many adds, few finds |
| Store every pairwise sum in a set | O(d) | O(1) | Few adds, many finds; memory O(d²) |

Here `d` is the number of distinct values. Saying "it depends on the read/write ratio" and then picking one is exactly what interviewers want to hear.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function twoSum(nums: number[], target: number): [number, number] | null {
  const firstIndex = new Map<number, number>();
  for (let j = 0; j < nums.length; j++) {
    const x = nums[j]!;
    const i = firstIndex.get(target - x);   // check first...
    if (i !== undefined) return [i, j];
    if (!firstIndex.has(x)) firstIndex.set(x, j); // ...then store
  }
  return null;
}

export function twoSumSorted(sorted: number[], target: number): [number, number] | null {
  let lo = 0, hi = sorted.length - 1;
  while (lo < hi) {
    const sum = sorted[lo]! + sorted[hi]!;
    if (sum === target) return [lo, hi];
    if (sum < target) lo++; else hi--;
  }
  return null;
}
```

Note `i !== undefined` rather than `if (i)`. Index `0` is falsy, so `if (i)` would miss every pair that uses the first element. This is a very common JavaScript bug.

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `twoSum` | O(n) | O(n) |
| `twoSumSorted` | O(n) | O(1) |
| `twoSumAllPairs` | O(n + p log p), p = pairs found | O(n) |
| `TwoSumStream.add` / `find` | O(1) / O(d) | O(d) |

## Common mistakes

1. **`if (map.get(k))` instead of checking for `undefined`.** Index 0 is falsy, so a pair using the first element is missed.
2. **Storing before checking.** With `[3, ...]` and target 6, you'd find 3 in the map and return `[0, 0]`.
3. **Sorting the original array and returning indices** from the sorted copy. Those indices don't match the input.
4. **Two pointers on unsorted input.** It only works because the order lets you discard an element safely.
5. **Duplicate pairs in "all pairs"** because you iterate over the array instead of the distinct values, or you emit both `[1, 5]` and `[5, 1]`.
6. **Emitting `[3, 3]` when 3 appears once.** Using the same element twice is the classic trap.
7. **Forgetting the empty and single-element cases** in the two-pointer loop (`lo < hi`, not `lo <= hi`).

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| basic examples | The core behaviour. |
| same value at two indices | `[3, 3]` must work: duplicate values are allowed. |
| never uses one index twice | Catches "store then check" (mistake 2). |
| empty / no pair → null | The "not found" contract. |
| negatives, zero, large values | Catches `if (i)` falsy bugs and assumptions about positive numbers. |
| random vs brute force | 300 seeded arrays compared against an O(n²) reference. |
| 100k with no answer / answer at the end | The O(n) requirement: a double loop does billions of checks. |
| `twoSumSorted` cases and random check | The two-pointer logic, with duplicates and negatives. |
| `twoSumAllPairs` dedup and `[a, a]` rule | Mistakes 5 and 6. |
| `TwoSumStream` | Answers change as numbers arrive; a value needs two copies to pair with itself. |

## How to test

```bash
cd practice/dsa
npm test -- 001
npx vitest 001                  # watch mode
npx vitest run 001 -t "L2"      # one level
npm run test:solution -- 001
```

## Follow-up questions to expect

- **"Now do 3Sum."** Sort, fix the first element, and run two pointers on the rest: O(n²). Skip equal neighbours to avoid duplicate triples. The hash map version is also O(n²) but deduplication is messier.
- **"The array has a billion numbers and doesn't fit in memory."** Sort it externally (on disk) and stream two pointers from both ends of the sorted file, or partition by hash: `x` and `target - x` must be in matching buckets, so you only load bucket `h` with its partner bucket.
- **"What if numbers are floating point?"** Exact equality breaks (`0.1 + 0.2 !== 0.3`). Sort and use two pointers with a tolerance, or round to a fixed precision before hashing.
- **"What about the hash map's worst case?"** Lookups are O(1) on average. Adversarial inputs can cause collisions; most languages' maps defend against this, and in a contest you can fall back to sorting for a guaranteed O(n log n).
- **"Return the pair with the smallest index distance" or "count all index pairs."** For counting, keep `count[value]` and add `count[target - x]` before storing `x`. That gives the number of index pairs in O(n).
