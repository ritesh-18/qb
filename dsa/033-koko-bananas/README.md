# 033 · Koko Eating Bananas

**Topic:** binary search on the answer · **Asked at:** Google, Amazon, Meta, Uber, and as the standard "binary search on the answer" question at many Indian product companies

You aren't searching an array here. You're searching for the **smallest speed that works**. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 033                # your code
npm run test:solution -- 033   # the reference solution
```

---

## L1 · The slowest speed that finishes in time

Koko has `piles` of bananas and `h` hours before the guards come back. She picks an eating speed `k` (bananas per hour). Each hour she chooses one pile and eats `k` bananas from it. If the pile has fewer than `k`, she finishes it and **does nothing else for the rest of that hour**. So a pile of `p` takes `ceil(p / k)` hours.

Return the **smallest integer `k`** that lets her finish every pile within `h` hours.

```ts
minEatingSpeed([3, 6, 7, 11], 8);       // 4   (1 + 2 + 2 + 3 = 8 hours)
minEatingSpeed([30, 11, 23, 4, 20], 5); // 30  (one pile per hour)
minEatingSpeed([30, 11, 23, 4, 20], 6); // 23
```

```ts
export function minEatingSpeed(piles: number[], h: number): number;
```

- Each pile is an integer from 1 to 10^9. There are at most 100,000 piles.
- `h` is an integer. If `piles` is empty, or `h < piles.length` (impossible even at the fastest speed), throw a `RangeError`.

## L2 · O(n log max)

- The tests use 100,000 piles of up to 10^9 bananas each, and expect an answer in well under 1.5 s.
- Trying `k = 1, 2, 3, ...` until it works can take up to 10^9 tries, each costing O(n). That won't finish.
- Watch the hour count: with 100,000 piles of 10^9 bananas at speed 1, the total is 10^14 hours. JavaScript numbers hold that exactly, but in Java or C++ you'd need a 64-bit integer.

## L3 · Minimum speed to arrive on time

The same idea in a new setting. You must ride `dist.length` trains in order. Train `i` covers `dist[i]` km. Every train goes at the same integer speed `s` km/h. Trains leave only **on the hour**, so after each ride except the last you wait until the next whole hour. You have `hour` hours in total (a decimal with at most two digits after the point).

Return the smallest integer speed `s` that gets you there within `hour`, or `-1` if no speed up to **10,000,000** works.

```ts
minSpeedOnTime([1, 3, 2], 6);          // 1
minSpeedOnTime([1, 3, 2], 2.7);        // 3   (1 + 1 + 2/3 ≈ 2.67 hours)
minSpeedOnTime([1, 3, 2], 1.9);        // -1  (the first two rides take at least 2 hours)
minSpeedOnTime([1, 1, 100000], 2.01);  // 10000000
```

```ts
export function minSpeedOnTime(dist: number[], hour: number): number;
```

- `1 <= dist.length <= 100,000`, `1 <= dist[i] <= 100,000`, `0 < hour <= 10^9`.
- The comparison against `hour` must be exact. Floating-point rounding must not make `[1, 1, 100000]` with `2.01` return the wrong answer.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
