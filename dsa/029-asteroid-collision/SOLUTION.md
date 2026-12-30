# 029 · Asteroid Collision: Solution and analysis

## Why interviewers ask this

- **It's a simulation that collapses into a stack.** You could simulate time step by step, but the only collisions that matter are between a new left-mover and the nearest surviving right-mover. Seeing that is the whole problem.
- **It has a `while` loop with three outcomes** (top explodes, both explode, new one explodes), and candidates often get the loop conditions or the "is the new one still alive?" flag wrong. Interviewers watch for clean control flow.
- **It looks like real event processing.** Think of matching buy and sell orders in a trading engine, where an incoming order consumes resting orders on the other side until it's used up, or of cancelling paired operations in an undo log. The robot version (L3) adds state that changes during the fight, which is closer to real order matching (partial fills).

**At SDE-2 level, they expect you to:** write L1 in about 10 to 15 minutes with clean handling of the three outcomes, explain why it's O(n) despite the nested loop, and extend it to the robot version by sorting first and tracking health.

## The key idea

Process asteroids left to right, keeping a stack of survivors so far.

- A right-mover, or a left-mover with no right-mover on top of the stack, is pushed. Nothing can hit it from the left.
- A left-mover fights the right-mover on top of the stack: the nearest one, because everything between them has already been resolved.
  - Top is smaller: the top explodes. Keep fighting the next one.
  - Same size: both explode. Stop.
  - Top is bigger: the new one explodes. Stop.
- If the left-mover survives every fight, push it. From then on it can never be hit by anything coming later, because later asteroids are to its right and a left-mover only meets things on its left.

```
 [10, 2, -5]
 10    push                stack: [10]
 2     push                stack: [10, 2]
 -5    top 2 < 5: pop      stack: [10]
       top 10 > 5: -5 explodes
 result: [10]
```

## How to recognise this pattern

- Things on a line, moving towards each other, where the result depends on the **nearest** opposite element.
- "Cancel out", "annihilate", "match pairs".
- Each element is resolved at most once, even though it may trigger a chain.

Other problems: 2751 Robot Collisions (L3), 1047 Remove All Adjacent Duplicates, 1209 the k-duplicates version, and 853 / question 025 Car Fleet.

## Approaches

**1. Brute force: repeatedly find an adjacent colliding pair.** O(n²).

```
while there's an index i with a[i] > 0 and a[i+1] < 0:
  resolve that pair (remove one or both)
```

This is correct because collisions between different adjacent pairs don't affect each other, so the final result doesn't depend on which pair you resolve first.

**2. Optimal: a stack.** O(n) time, O(n) space.

```
for a in asteroids:
  alive = true
  while alive and a < 0 and stack.top > 0:
    if stack.top < -a: pop
    else: if stack.top == -a: pop; alive = false
  if alive: push a
```

**How to talk through it:** "A left-mover only meets the nearest surviving right-mover on its left, which is the top of a stack of survivors. It keeps destroying smaller ones until it dies or there's nothing left to hit. Every asteroid is pushed and popped at most once, so it's linear."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Survivors | Stack of survivors, `alive` flag for the incoming asteroid. |
| L2 | 200k asteroids, big sizes | The same stack. No simulation of time. |
| L3 | Robots: unsorted positions, health, winner loses 1, input-order output | Sort indices by position. Stack of right-moving robot indices. Update a copy of the healths in place, then filter the survivors in input order. |

### What changes in the robot version

- **Sort first.** Positions are not in order, so sort indices by position. That's the O(n log n).
- **The winner is damaged.** In the asteroid version, a winner never changes, so the stack can hold values. Here a right-mover that wins loses 1 health and stays on the stack with its new health, so the stack holds **indices** into a health array.
- **Output in input order.** Since you kept indices and updated `hp[i]`, the answer is just `hp` filtered to positive values. No re-sorting needed.
- **Left-movers that survive don't need a stack.** Nothing to their right can reach them, so they're done.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function asteroidCollision(asteroids: number[]): number[] {
  const stack: number[] = [];
  for (const a of asteroids) {
    if (a === 0) throw new RangeError('asteroid size must be non-zero');
    let alive = true;
    while (alive && a < 0 && stack.length > 0 && stack[stack.length - 1]! > 0) {
      const top = stack[stack.length - 1]!;
      if (top < -a) stack.pop();
      else {
        if (top === -a) stack.pop();
        alive = false;
      }
    }
    if (alive) stack.push(a);
  }
  return stack;
}

// robots: i moves left, fights right-movers from the nearest outwards
while (hp[i]! > 0 && rightMovers.length > 0) {
  const j = rightMovers[rightMovers.length - 1]!;
  if (hp[j]! < hp[i]!)      { rightMovers.pop(); hp[j] = 0; hp[i]! -= 1; }
  else if (hp[j]! > hp[i]!) { hp[i] = 0; hp[j]! -= 1; }
  else                      { rightMovers.pop(); hp[i] = 0; hp[j] = 0; }
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `asteroidCollision` | O(n): each asteroid pushed and popped at most once | O(n) |
| `robotCollisions` | O(n log n) for the sort, O(n) for the fights | O(n) |

## Common mistakes

1. **Treating `[-1, 1]` as a collision.** A left-mover on the left and a right-mover on the right are moving apart. Only "positive then negative" collides.
2. **Stopping after one fight.** `[1, 2, 3, -10]` needs `-10` to keep going until the stack is empty.
3. **Pushing the left-mover after it died**, because the loop ended without tracking whether it survived.
4. **Forgetting the equal-size case**, or popping the top but still pushing the left-mover.
5. **Comparing signed values** (`top < a`) instead of sizes (`top < -a`).
6. **In L3, forgetting to sort by position** or returning the survivors in position order.
7. **In L3, forgetting to reduce the winner's health by 1**, or reducing the loser's instead. A robot that wins several fights in a row gets weaker each time.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| standard examples | The README cases, including a chain and a tie. |
| moving apart, same direction | Mistake 1. |
| a big left-mover destroys a run | Mistake 2, and a mix where survivors include left-movers. |
| empty, one asteroid, zero | Edge cases and the `RangeError` contract. |
| 500 random inputs vs brute force | The pair-by-pair reference is simple and checks all three outcomes (mistakes 3 to 5). |
| 100,000 right-movers then one huge left-mover | The brute force is O(n²) here. |
| 200,000 alternating equal pairs | Many ties in a row. |
| `MAX_SAFE_INTEGER` sizes | Large values compare correctly. |
| robot examples | The standard cases. |
| the winner loses one health per fight | Mistake 7. |
| input order, not position order | Mistake 6. |
| 300 random robot inputs vs a brute-force simulation | Full behaviour against an obviously correct reference. |
| 100,000 robots | L3 must be O(n log n). |

## How to test

```bash
cd practice/dsa
npm test -- 029
npx vitest 029                  # watch mode
npx vitest run 029 -t "L2"      # one level
npm run test:solution -- 029
```

## Follow-up questions to expect

- **"Return the time of each collision too."** Now you need positions and speeds. If all speeds are equal, two asteroids meet at half the distance between them, but chains make some meetings happen later than the pair alone suggests. Simulate with a priority queue of upcoming collisions between neighbours, updating neighbours as asteroids explode.
- **"Process asteroids as a stream."** The stack works online. Right-movers on the stack are "pending": they may still be hit. Left-movers that survive are final and can be emitted immediately.
- **"How is this like an order book?"** An incoming sell order (left-mover) consumes the best resting buy orders (stack top) until it's filled or the prices stop matching. The difference is that a trading engine keeps orders sorted by price, using a heap or a sorted map, not by arrival position.
- **"Why is the brute force's result well-defined?"** Every colliding pair is adjacent, and two different adjacent pairs never share an asteroid. Resolving one doesn't change the other, so the order of resolution doesn't matter, and the stack is just one particular order.
- **"Can it be done in O(1) extra space?"** Yes, if you can modify the input: use the front of the input array as the stack, with a write pointer. The output then occupies `a[0..top]`.
