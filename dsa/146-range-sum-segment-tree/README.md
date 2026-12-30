# 146 · Range Sum Query with Updates

**Topic:** segment tree · **Asked at:** Google, Amazon, Uber, Goldman Sachs, trading and analytics teams

Keep an array of numbers where two things happen over and over: one element changes, and someone asks for the sum of a range. A prefix-sum array answers sums in O(1) but needs O(n) work per update. A plain array updates in O(1) but sums in O(n). A **segment tree** does both in O(log n). Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 146                  # your code
npm run test:solution -- 146     # the reference solution
```

**Input:** an array of numbers (integers in the tests, possibly negative, up to 10^9 in absolute value). Indexes are 0-based and ranges are **inclusive** on both ends.

**Constraints:** n up to 100,000 and up to 200,000 operations. All sums fit exactly in a JavaScript number (below 2^53).

---

## L1 · Point update, range sum

```ts
const na = new NumArray([1, 3, 5]);
na.sumRange(0, 2);   // 9
na.update(1, 2);     // array is now [1, 2, 5]
na.sumRange(0, 2);   // 8
na.length;           // 3
```

```ts
class NumArray {
  constructor(nums: number[]);          // copies the input; later changes to `nums` don't affect it
  get length(): number;
  update(index: number, val: number): void;     // sets nums[index] = val
  sumRange(left: number, right: number): number; // nums[left] + ... + nums[right]
}
```

- Throw a `RangeError` if an index is not an integer, is outside `[0, length − 1]`, or if `left > right`. On an empty array, every query throws.

## L2 · O(log n) per operation

- Both `update` and `sumRange` must be O(log n). Building must be O(n).
- The test runs 100,000 updates and 100,000 range sums on an array of 100,000, where every range covers at least half the array, in under 1.5 seconds. Summing with a loop would read about 5 billion elements.
- Either a segment tree or a Fenwick tree (binary indexed tree) works for L2. L3 needs the segment tree.

## L3 · Range add with lazy propagation

```ts
const t = new RangeAddSum([1, 2, 3, 4, 5]);
t.addRange(1, 3, 10);  // [1, 12, 13, 14, 5]
t.sumRange(0, 4);      // 45
t.get(1);              // 12
```

```ts
class RangeAddSum {
  constructor(nums: number[]);
  addRange(left: number, right: number, delta: number): void; // add delta to every element in [left, right]
  sumRange(left: number, right: number): number;
  get(index: number): number;                                 // current value of one element
}
```

- `addRange` and `sumRange` must both be O(log n), even when the range covers the whole array. Updating each element one by one is O(n) per add.
- Same `RangeError` rules as L1.
- The test runs 100,000 wide range adds and 100,000 wide range sums on n = 100,000 in under 1.5 seconds.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
