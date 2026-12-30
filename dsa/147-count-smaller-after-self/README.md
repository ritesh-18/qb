# 147 · Count of Smaller Numbers After Self

**Topic:** Fenwick tree (binary indexed tree) · **Asked at:** Google, Amazon, Microsoft, Bloomberg

For each element of an array, count how many elements **to its right** are strictly smaller. The double loop is O(n²). The fast solutions walk the array once while keeping a structure that answers "how many values smaller than x have I seen?" in O(log n). Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 147                  # your code
npm run test:solution -- 147     # the reference solution
```

**Input:** an array of integers (possibly negative, possibly huge, with duplicates). Don't modify it.

**Output:** an array of the same length.

**Constraints:** n up to 100,000. Values up to about ±2^53 in the edge-case tests and ±2^31 in L3.

---

## L1 · Count smaller elements to the right

```ts
countSmaller([5, 2, 6, 1]);  // [2, 1, 1, 0]
// 5 has 2 and 1 after it; 2 has 1; 6 has 1; 1 has nothing.
countSmaller([3, 3, 3]);     // [0, 0, 0]   strictly smaller only
countSmaller([]);            // []
```

```ts
export function countSmaller(nums: number[]): number[];
```

## L2 · O(n log n) with a Fenwick tree

Same function, now on 100,000 elements with values between −10^9 and 10^9, in under 1.5 seconds. The double loop does about 5 billion comparisons.

- Walk from right to left. Keep a **Fenwick tree** of counts indexed by value rank: before processing element i, it contains exactly the elements to the right of i. The answer for i is the number of stored values with a smaller rank, a prefix sum.
- Values are too large to index directly, so use **coordinate compression**: sort the distinct values and replace each value with its position in that list (its rank).
- Merge sort that counts how many elements from the right half jump ahead of each left element is an equally good O(n log n) approach. The tests only check results and time.

## L3 · Reverse pairs

```ts
export function reversePairs(nums: number[]): number;

reversePairs([1, 3, 2, 3, 1]);  // 2   pairs (1, 4) and (3, 4): 3 > 2 * 1
reversePairs([2, 4, 3, 5, 1]);  // 3
reversePairs([2, 1]);           // 0   2 > 2 is false
```

- Count pairs `i < j` with `nums[i] > 2 * nums[j]`. The comparison is strict.
- Must also be O(n log n): the test uses n = 100,000 with values in the 32-bit range.
- The twist: the value you look up (`2 * nums[j]`) isn't one of the array's values, so its rank isn't in your compressed list. Use binary search on the sorted distinct values to find "how many distinct values are at most 2 · nums[j]".

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
