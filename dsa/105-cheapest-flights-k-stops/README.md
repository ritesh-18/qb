# 105 · Cheapest Flights Within K Stops

**Topic:** shortest paths with a constraint, Bellman-Ford, BFS by layers · **Asked at:** Amazon, Google, Airbnb, Expedia, MakeMyTrip

Find the cheapest way to fly from one city to another when you're willing to make at most `k` stops on the way. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 105                 # your code
npm run test:solution -- 105    # the reference solution
```

---

## L1 · Cheapest price with at most k stops

```ts
export type Flight = [number, number, number]; // [from, to, price]
export function findCheapestPrice(n: number, flights: Flight[], src: number, dst: number, k: number): number;

const flights: Flight[] = [[0, 1, 100], [1, 2, 100], [2, 0, 100], [1, 3, 600], [2, 3, 200]];
findCheapestPrice(4, flights, 0, 3, 1); // 700   (0 -> 1 -> 3; the 400 route needs 2 stops)
findCheapestPrice(4, flights, 0, 3, 2); // 400   (0 -> 1 -> 2 -> 3)
```

- Cities are `0..n-1`. Each flight is **one-way**. There may be several flights between the same two cities.
- **k stops** means at most `k + 1` flights. `k = 0` allows only a direct flight.
- Return the cheapest total price, or `-1` if no route fits. `src === dst` returns `0`.
- Prices are non-negative integers.
- **Errors:** throw a `RangeError` if `n` is not a positive integer, if a city is outside `[0, n)`, if `k` is negative or not an integer, or if a price is negative or not an integer.

## L2 · O(k · m), not exponential

- Trying every route is exponential. On a dense network of 120 cities, or 2,000 cities and 40,000 flights with `k = 60`, it won't finish.
- Aim for **O(k · m)** time, where m is the number of flights, with Bellman-Ford limited to `k + 1` rounds. (BFS by layers, or Dijkstra on `(city, flights used)` states, also work.)
- A very large `k` (say 1,000,000) must not mean a million rounds. Stop when nothing improves.
- The classic trap: in round r you may use only prices from round r − 1. If you update prices in place, one round can chain several flights and break the stop limit. The tests check this.

## L3 · Half-price coupons

You have `coupons` vouchers. Each one makes a single flight half price, rounded down (`Math.floor(price / 2)`). At most one voucher per flight.

```ts
export function findCheapestPriceWithCoupons(
  n: number, flights: Flight[], src: number, dst: number, k: number, coupons: number,
): number;

const flights: Flight[] = [[0, 2, 300], [0, 1, 100], [1, 2, 100]];
findCheapestPriceWithCoupons(3, flights, 0, 2, 1, 0); // 200
findCheapestPriceWithCoupons(3, flights, 0, 2, 1, 1); // 150   (the direct flight at half price)
findCheapestPriceWithCoupons(3, flights, 0, 2, 1, 2); // 100   (both short flights at half price)
```

- The stop limit still applies. Using a coupon is optional.
- Throw a `RangeError` if `coupons` is negative or not an integer, plus all L1 rules.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
