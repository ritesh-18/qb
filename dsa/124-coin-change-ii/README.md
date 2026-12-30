# 124 · Coin Change II

**Topic:** 2-D dynamic programming (unbounded knapsack, counting) · **Asked at:** Amazon, Google, Microsoft, Paytm, PhonePe, and most fintech loops

You have unlimited coins of a few denominations. In how many different ways can you make an exact amount? "Different" means a different **multiset** of coins: `1+2` and `2+1` are the same way. Then count with huge amounts, limited coins, and finally with order mattering. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 124                # your code
npm run test:solution -- 124   # the reference solution
```

---

## L1 · Count the combinations

```ts
export function change(amount: number, coins: number[]): number;
```

- `amount` is a non-negative integer; each coin is a positive integer. Return the number of combinations that add up to exactly `amount`.
- `amount = 0` has exactly **one** way (use no coins), even when `coins` is empty.
- The order of `coins` doesn't matter. If a value appears twice in `coins`, it is still one coin type.
- Throw a `RangeError` if `amount` is negative or not an integer, or if any coin is not a positive integer.
- The tests only use inputs whose answer fits exactly in a `number`.

```ts
change(5, [1, 2, 5]); // 4: 5 | 2+2+1 | 2+1+1+1 | 1+1+1+1+1
change(3, [2]);       // 0
change(0, []);        // 1
```

## L2 · Modulo 1e9+7, large amounts

```ts
export const MOD = 1_000_000_007;
export function changeMod(amount: number, coins: number[]): number;
```

- Same count, returned **modulo `MOD`**. Same validation as L1.
- `amount` up to **100,000** with up to **100** coin types. Use O(amount · coins) time and **O(amount) memory** (one array, not a 2-D table). Well under 1.5 s.

## L3 · Limited coins, and when order matters

```ts
export function changeBounded(amount: number, coins: number[], counts: number[]): number;
export function countOrdered(amount: number, coins: number[]): number;
```

- `changeBounded`: you have at most `counts[i]` coins of value `coins[i]`. Count combinations modulo `MOD`.
  - `coins` and `counts` must have the same length, coins must be distinct, and counts must be non-negative integers; otherwise throw a `RangeError`.
  - Must handle `amount = 50,000` with 50 coin types and limits up to 100 quickly, so aim for O(amount) per coin type, not O(amount · limit).
- `countOrdered`: now **order matters**, so `1+2` and `2+1` are different. Count sequences modulo `MOD`. Same validation as L1.

```ts
changeBounded(5, [1, 2, 5], [1, 2, 1]); // 2: 1+2+2 | 5
countOrdered(4, [1, 2, 3]);             // 7: 1111 112 121 211 22 13 31
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
