# 027 · Next Greater Element (circular)

**Pattern:** monotonic stack · **Asked at:** Amazon, Google, Microsoft, Walmart

For each element of a **circular** array, find the next element that is strictly greater, searching forwards and wrapping around to the start. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 027                  # your code
npm run test:solution -- 027     # the reference solution
```

---

## L1 · Next greater, with wrap-around

```ts
export function nextGreaterCircular(nums: number[]): number[];
```

- For each index `i`, look at `nums[i + 1]`, `nums[i + 2]`, ..., wrapping from the last index to index 0, and stopping before you come back to `i`.
- `answer[i]` is the **value** of the first element that is strictly greater than `nums[i]`, or `-1` if there isn't one.
- Values can be any integers, including negatives. (So `-1` can also be a real answer. That's fine: the tests know which is which.)
- An empty array returns `[]`.

```ts
nextGreaterCircular([1, 2, 1]);          // [2, -1, 2]   the last 1 wraps around to 2
nextGreaterCircular([1, 2, 3, 4, 3]);    // [2, 3, 4, -1, 4]
nextGreaterCircular([5, 4, 3, 2, 1]);    // [-1, 5, 5, 5, 5]
```

## L2 · O(n)

- Must run in **O(n) time**. The tests use 200,000 elements, including all-equal and strictly decreasing arrays, where scanning forwards from every index is O(n²).
- Don't build a doubled copy of the array if you can avoid it. Walking the indices twice with `i % n` is enough.

## L3 · The second greater element

```ts
export function secondGreater(nums: number[]): number[];
```

This one is **not** circular.

- For each index `i`, find the indices `j > i` with `nums[j] > nums[i]`, in order. `answer[i]` is the **value** at the **second** such index, or `-1` if there are fewer than two.
- Values are non-negative integers.
- Must run in **O(n)** (or O(n log n)). The tests use 200,000 elements.

```ts
secondGreater([2, 4, 0, 9, 6]); // [9, 6, 6, -1, -1]
// for 2: greater values to the right are 4, 9, 6 → the second is 9
// for 0: greater values are 9, 6 → the second is 6
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
