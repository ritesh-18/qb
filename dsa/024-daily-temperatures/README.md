# 024 · Daily Temperatures

**Pattern:** monotonic stack · **Asked at:** Amazon, Meta, Google, Zomato

Given daily temperatures, find for each day how many days you must wait for a **strictly warmer** day. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 024                  # your code
npm run test:solution -- 024     # the reference solution
```

---

## L1 · Days until warmer

```ts
export function dailyTemperatures(temps: number[]): number[];
```

- Return an array `answer` of the same length. `answer[i]` is the smallest `d > 0` such that `temps[i + d] > temps[i]`, or `0` if no later day is warmer.
- "Warmer" means **strictly** greater. An equal temperature doesn't count.
- Temperatures can be any finite numbers, including negatives. An empty array returns `[]`.

```ts
dailyTemperatures([73, 74, 75, 71, 69, 72, 76, 73]); // [1, 1, 4, 2, 1, 1, 0, 0]
dailyTemperatures([30, 40, 50, 60]);                 // [1, 1, 1, 0]
dailyTemperatures([70, 70, 71]);                     // [2, 1, 0]
```

## L2 · O(n)

- Your solution must run in **O(n) time**. The tests use 200,000 days, including a strictly decreasing run and a long run of equal values, which make the "scan forward from every day" approach O(n²).
- Use O(n) extra space at most.

## L3 · Stock span, one price at a time

```ts
export class StockSpanner {
  next(price: number): number;
}
```

Now the data arrives as a stream, and you must answer immediately, without seeing the future. Look **backwards** instead of forwards.

- `next(price)` records today's price and returns today's **span**: the number of consecutive days, ending today and going backwards, on which the price was **less than or equal to** today's price. Today always counts, so the span is at least 1.
- Each call must be **amortised O(1)**. The tests make 200,000 calls with rising prices, where walking back over every previous day would be O(n²).

```ts
const s = new StockSpanner();
[100, 80, 60, 70, 60, 75, 85].map((p) => s.next(p)); // [1, 1, 1, 2, 1, 4, 6]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
