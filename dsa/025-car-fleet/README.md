# 025 · Car Fleet

**Pattern:** sort + stack · **Asked at:** Google, Amazon, Uber, Ola

Cars drive along a one-lane road towards a target. A faster car that catches a slower one can't overtake. It slows down and they continue together as a **fleet**. Count the fleets that arrive. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 025                  # your code
npm run test:solution -- 025     # the reference solution
```

---

## L1 · Count the fleets

```ts
export function carFleet(target: number, position: number[], speed: number[]): number;
```

- Car `i` starts at `position[i]` and drives at `speed[i]` towards `target`. Positions are distinct, `0 <= position[i] < target`, and `speed[i] > 0`.
- A car that catches up with a car or fleet ahead joins it and moves at the slower speed from then on.
- A car that catches up **exactly at the target** still counts as part of that fleet.
- A single car is a fleet. The input is **not** sorted by position. No cars means 0 fleets.

```ts
carFleet(12, [10, 8, 0, 5, 3], [2, 4, 1, 1, 3]); // 3
//   10 (t=1) and 8 (t=1) arrive together            → 1 fleet
//   0 (t=12) never catches anyone                    → 1 fleet
//   5 (t=7) and 3 (t=3) meet before the target       → 1 fleet
carFleet(10, [0, 5], [2, 1]);                    // 1  (they meet exactly at 10)
```

## L2 · O(n log n), with validation

- Must run in **O(n log n)**. The tests use 200,000 cars, where comparing every pair of cars is too slow.
- Throw a `RangeError` if the arrays have different lengths, any position is outside `[0, target)`, any speed is not positive, or two cars share a position.

## L3 · When does each car collide? (Car Fleet II)

```ts
export function collisionTimes(cars: Array<[number, number]>): number[];
```

- `cars[i] = [position, speed]`, already **sorted by position, strictly increasing**. There's no target: the road goes on for ever.
- Return `answer[i]`: the time when car `i` first catches up with the car directly ahead of it (which may already be part of a fleet), or `-1` if it never does. When cars merge, the fleet moves at the speed of the slowest car in it.
- Answers within `1e-9` of the exact value are accepted.
- Must run in **O(n)**. The tests use 100,000 cars.

```ts
collisionTimes([[1, 2], [2, 1], [4, 3], [7, 2]]); // [1, -1, 3, -1]
collisionTimes([[0, 3], [5, 2], [7, 0]]);         // [2.333..., 1, -1]
// car 1 hits the parked car 2 at t = 1; car 0 then hits that fleet at t = 7/3
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
