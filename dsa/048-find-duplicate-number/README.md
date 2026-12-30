# 048 · Find the Duplicate Number

**Topic:** fast & slow pointers · **Asked at:** Amazon, Microsoft, Google, Bloomberg, Uber

You get an array of `n + 1` integers, each between `1` and `n`. By the pigeonhole principle at least one value must repeat. Here exactly one value repeats (possibly many times). Find it without changing the array and without extra memory. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 048                  # your code
npm run test:solution -- 048     # the reference solution
```

---

## L1 · Find the duplicate

```ts
export function findDuplicate(nums: readonly number[]): number;
```

- `nums.length === n + 1`, with `n >= 1`. Every value is an integer in `1..n`.
- Exactly one value appears two or more times. Every other value appears at most once, so some values in `1..n` may be missing.
- **Don't modify `nums`.** The tests pass frozen arrays (`Object.freeze`), so sorting in place or writing to it throws a `TypeError`.

```ts
findDuplicate([1, 3, 4, 2, 2]);   // 2
findDuplicate([3, 1, 3, 4, 2]);   // 3
findDuplicate([2, 2, 2, 2, 2]);   // 2
findDuplicate([1, 1]);            // 1
```

## L2 · O(n) time and O(1) extra space

Same function, same rules, plus:

- **O(n) time.** The tests use `n = 1,000,000` with a 1.5 s limit. An O(n²) pair check needs about 5 × 10^11 comparisons and won't finish.
- **O(1) extra space.** No `Set`, no copy of the array, no counting array. (A `Set` or a sorted copy will pass the timing test, but it doesn't meet the requirement. Your interviewer will ask for this.)
- Still read-only.

## L3 · All the values that appear twice

```ts
export function findAllDuplicates(nums: number[]): number[];
```

A different input shape (LeetCode 442):

- `nums.length === n` (`n` can be 0), and every value is in `1..n`.
- Each value appears **once or twice**.
- Return every value that appears twice, in **ascending order**.
- O(n) time and O(1) extra space besides the returned array.
- You **may** write to `nums` while you work, but when you return it must hold exactly its original values, in the original order.

```ts
findAllDuplicates([4, 3, 2, 7, 8, 2, 3, 1]);   // [2, 3]
findAllDuplicates([1, 1, 2]);                  // [1]
findAllDuplicates([1]);                        // []
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
