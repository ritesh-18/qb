# 039 · Capacity To Ship Packages Within D Days

**Topic:** binary search on the answer · **Asked at:** Amazon, Google, Flipkart, Meesho, Swiggy

Packages must ship in order on a conveyor belt. Find the smallest ship capacity that gets them all out within a deadline. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 039                # your code
npm run test:solution -- 039   # the reference solution
```

---

## L1 · The least capacity

`weights[i]` is the weight of the i-th package. Each day, the ship loads packages **in the given order** until the next one would exceed its capacity, then sails. Packages can't be reordered or split. Return the **smallest integer capacity** that ships everything within `days` days.

```ts
shipWithinDays([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5);  // 15  → [1..5] [6,7] [8] [9] [10]
shipWithinDays([3, 2, 2, 4, 1, 4], 3);               // 6   → [3,2] [2,4] [1,4]
shipWithinDays([1, 2, 3, 1, 1], 4);                  // 3   → [1,2] [3] [1,1]
```

```ts
export function shipWithinDays(weights: number[], days: number): number;
```

- Weights are integers from 1 to 10^6. At most 100,000 packages.
- `days` is an integer. It may be larger than the number of packages (then some days the ship stays empty, which is allowed).
- If `weights` is empty or `days < 1`, throw a `RangeError`.

## L2 · O(n log(sum))

- Trying capacities `max, max + 1, max + 2, ...` until one works is O(n · sum) in the worst case. With 50,000 packages and `days = 1`, the answer is the total weight, so that loop runs millions of times.
- Your solution must be **O(n log(sum − max))**. The tests use 50,000 packages and several deadlines, and expect each answer in well under 1.5 s.

## L3 · Show the plan

Knowing the capacity isn't enough for the warehouse: they need the loading plan.

```ts
export function shipSchedule(weights: number[], days: number): number[][];

shipSchedule([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5);
// [[1, 2, 3, 4, 5], [6, 7], [8], [9], [10]]
shipSchedule([1, 2, 3], 10);
// [[1, 2], [3]]   (capacity 3; only 2 days are needed)
```

- Use the minimum capacity from L1, then load **greedily**: each day, take as many packages as fit, in order. Return one array per day that ships something. That may be fewer than `days` arrays.
- Same `RangeError` rules as L1.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
