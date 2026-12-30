# 002 · Contains Duplicate

**Pattern:** arrays & hashing · **Asked at:** phone screens and warm-ups (Amazon, Microsoft, Adobe, Paytm)

Given an array of integers, decide whether any value appears more than once. Then extend it to "close by" duplicates, which is the version interviewers actually push on. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 002                  # your code
npm run test:solution -- 002     # the reference solution
```

---

## L1 · Any repeated value?

```ts
containsDuplicate([1, 2, 3, 1]);   // true
containsDuplicate([1, 2, 3, 4]);   // false
containsDuplicate([]);             // false
```

```ts
export function containsDuplicate(nums: number[]): boolean;
```

- Return `true` if at least one value appears two or more times, otherwise `false`.
- Values are integers in `[-10^9, 10^9]`. The array may be empty.
- **Don't change the input array.** The caller may still need it in its original order.

## L2 · Linear time, and which value repeats first

- `containsDuplicate` must handle `n = 200,000` in well under 1.5 seconds. Comparing every pair is O(n²) and will time out.
- Add `firstRepeated`. Read the array from left to right and return the first value you meet **for the second time**. Return `null` if nothing repeats. Also O(n).

```ts
export function firstRepeated(nums: number[]): number | null;

firstRepeated([2, 5, 1, 5, 2]);   // 5   (index 3 is the earliest second occurrence)
firstRepeated([1, 2, 3]);         // null
```

## L3 · Duplicates that are close together

**Close in position.** Return `true` if there are two different indices `i` and `j` with `nums[i] === nums[j]` and `|i - j| <= k`. If `k <= 0`, return `false`.

```ts
export function containsNearbyDuplicate(nums: number[], k: number): boolean;

containsNearbyDuplicate([1, 2, 3, 1], 3);        // true   (indices 0 and 3)
containsNearbyDuplicate([1, 2, 3, 1, 2, 3], 2);  // false
```

**Close in position and in value.** Return `true` if there are two different indices `i` and `j` with `|i - j| <= indexDiff` **and** `|nums[i] - nums[j]| <= valueDiff`. If `indexDiff <= 0` or `valueDiff < 0`, return `false`. It must handle `n = 100,000` with `indexDiff = 50,000` in well under 1.5 seconds, so checking every index in the window is too slow.

```ts
export function containsNearbyAlmostDuplicate(nums: number[], indexDiff: number, valueDiff: number): boolean;

containsNearbyAlmostDuplicate([1, 5, 9, 1, 5, 9], 2, 3);   // false
containsNearbyAlmostDuplicate([1, 2, 3, 1], 3, 0);         // true
containsNearbyAlmostDuplicate([-3, 3], 1, 6);              // true
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
