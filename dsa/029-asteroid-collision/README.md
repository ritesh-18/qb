# 029 · Asteroid Collision

**Pattern:** stack · **Asked at:** Amazon, Uber, Lyft, Salesforce

Asteroids move along a line. When two meet, the smaller one explodes. Find what's left after all collisions. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 029                  # your code
npm run test:solution -- 029     # the reference solution
```

---

## L1 · Who survives?

```ts
export function asteroidCollision(asteroids: number[]): number[];
```

- The array lists asteroids in order of position, left to right. The absolute value is the size. The sign is the direction: **positive moves right**, **negative moves left**. All move at the same speed.
- Two asteroids collide only when a right-mover is to the **left** of a left-mover (they move towards each other). Asteroids moving in the same direction, or apart, never meet.
- In a collision the smaller one explodes. If they're the same size, both explode.
- Return the surviving asteroids in their original order.
- A size of `0` is invalid: throw a `RangeError`. An empty array returns `[]`.

```ts
asteroidCollision([5, 10, -5]);   // [5, 10]    -5 hits 10 and explodes
asteroidCollision([8, -8]);       // []         same size, both explode
asteroidCollision([10, 2, -5]);   // [10]       -5 destroys 2, then 10 destroys -5
asteroidCollision([-2, -1, 1, 2]);// [-2, -1, 1, 2]   moving apart
```

## L2 · O(n)

- Must run in **O(n) time**. The tests use up to 200,000 asteroids, for example 100,000 right-movers followed by one huge left-mover. Repeatedly scanning the array for a colliding pair and removing it is O(n²).
- Sizes can be up to `Number.MAX_SAFE_INTEGER`.

## L3 · Robot collisions with health

```ts
export function robotCollisions(positions: number[], healths: number[], directions: string): number[];
```

Now each robot has a position, a health and a direction.

- Robot `i` is at `positions[i]` (all distinct, **not** sorted), has `healths[i] >= 1`, and moves in direction `directions[i]`, which is `'L'` or `'R'`. All robots move at the same speed.
- When two robots meet, the one with **lower** health is removed, and the winner's health **drops by 1**. If their healths are equal, both are removed.
- Return the healths of the surviving robots **in the order they were given in the input**, not by position.
- Throw a `RangeError` if the three inputs have different lengths.
- Must run in **O(n log n)**. The tests use 100,000 robots.

```ts
robotCollisions([3, 5, 2, 6], [10, 10, 15, 12], 'RLRL'); // [14]
// by position: 2R(15), 3R(10), 5L(10), 6L(12)
// 3R and 5L tie and both go; 2R(15) beats 6L(12) and drops to 14
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
