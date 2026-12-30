# 006 · Product of Array Except Self

**Pattern:** arrays & hashing (prefix and suffix products) · **Asked at:** Amazon, Meta, Apple, Microsoft, Atlassian

For each position in an array, compute the product of every **other** element, without using division. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 006                  # your code
npm run test:solution -- 006     # the reference solution
```

---

## L1 · Product of everything else

```ts
productExceptSelf([1, 2, 3, 4]);       // [24, 12, 8, 6]
productExceptSelf([-1, 1, 0, -3, 3]);  // [0, 0, 9, 0, 0]
productExceptSelf([5]);                // [1]   (the product of nothing is 1)
```

```ts
export function productExceptSelf(nums: number[]): number[];
```

- Return an array `out` of the same length where `out[i]` is the product of all `nums[j]` with `j !== i`.
- **Don't use the division operator.** (Dividing the total product by `nums[i]` breaks when `nums[i]` is 0. See SOLUTION.md.)
- Don't modify `nums`. An empty array gives `[]`.
- Inputs are integers. The tests only use inputs whose products are exact in JavaScript numbers (below 2^53).
- A result of `-0` is accepted as `0`.

## L2 · O(n) time and O(1) extra space

- It must handle `n = 100,000` in well under 1.5 seconds. Multiplying everything else for each position is O(n²) and will time out.
- Use **O(1) extra space**: apart from the output array, only a few number variables. No separate prefix and suffix arrays.

## L3 · The 2D version, modulo 12345

Given a rectangular grid of positive integers, build a grid of the same shape where each cell is the product of **all other cells**, modulo `12345`.

```ts
export function constructProductMatrix(grid: number[][]): number[][];

constructProductMatrix([[1, 2], [3, 4]]);        // [[24, 12], [8, 6]]
constructProductMatrix([[12345], [2], [1]]);     // [[2], [0], [0]]
```

- The grid has at least one row, every row has the same non-zero length, and values are integers from 1 to 10^9.
- The modulus is `12345`. It is **not prime**, so you can't "divide" using a modular inverse. Use prefix and suffix products.
- Keep every intermediate value small. A product of two numbers below 12345 is safe, but multiplying a raw 10^9 value by another one is not exact in JavaScript.
- It must handle a 300 × 300 grid (90,000 cells) in well under 1.5 seconds.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
