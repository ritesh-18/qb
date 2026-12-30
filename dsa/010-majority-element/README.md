# 010 · Majority Element

**Pattern:** arrays & hashing (Boyer-Moore voting) · **Asked at:** Amazon, Google, Microsoft, Adobe, Zoho

Find the value that appears in **more than half** of the positions of an array, if there is one. Then do it in O(1) extra space, and generalise it. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 010                  # your code
npm run test:solution -- 010     # the reference solution
```

---

## L1 · Find the majority, if it exists

```ts
majorityElement([3, 2, 3]);               // 3
majorityElement([2, 2, 1, 1, 1, 2, 2]);   // 2
majorityElement([1, 2, 1, 2]);            // null   (exactly half is not a majority)
majorityElement([]);                      // null
```

```ts
export function majorityElement(nums: number[]): number | null;
```

- The majority element appears **strictly more than** `n / 2` times. Return it, or `null` if no value does.
- Values are integers in `[-10^9, 10^9]`. Don't modify `nums`.

## L2 · O(n) time, O(1) extra space

- `majorityElement` must handle `n = 200,000` in well under 1.5 seconds, using **O(1) extra space**: no hash map, no sorting, no copy.
- To prove you're using the Boyer-Moore voting algorithm, also export its first pass exactly as written below:

```ts
export function boyerMooreCandidate(nums: number[]): number | null;
```

```
candidate = null, count = 0
for each x in nums:
  if count == 0:        candidate = x, count = 1
  else if x == candidate: count += 1
  else:                 count -= 1
return candidate        (null only for an empty array)
```

```ts
boyerMooreCandidate([3, 2, 3]);       // 3
boyerMooreCandidate([1, 2, 3]);       // 3      (no majority, but the pass still ends on a candidate)
boyerMooreCandidate([2, 2, 1, 1]);    // 2      (count is back to 0, the candidate stays 2)
```

When a majority exists, the candidate is always it. When there's no majority, the candidate can be anything, which is why `majorityElement` needs a **second pass** to verify it.

## L3 · More than n / k times

Return every value that appears **strictly more than** `n / k` times, in ascending order.

```ts
export function majorityElementsK(nums: number[], k: number): number[];

majorityElementsK([3, 2, 3], 3);                   // [3]
majorityElementsK([1, 1, 1, 3, 3, 2, 2, 2], 3);    // [1, 2]   (each appears 3 times; 3 > 8/3)
majorityElementsK([1, 2, 3, 4], 2);                // []
```

- `k` must be an integer `>= 2`. Otherwise throw a `RangeError`. With `k = 2` this is the L1 problem.
- At most `k - 1` values can qualify. Use **O(k) extra space** (keep at most `k - 1` candidates), not a count of every value.
- It must handle `n = 200,000` with `k = 3` in well under 1.5 seconds.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
