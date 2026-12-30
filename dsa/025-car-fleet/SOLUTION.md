# 025 · Car Fleet: Solution and analysis

## Why interviewers ask this

- **It hides a simple model behind a story.** The hard part is seeing that you only need each car's arrival time, and that order by position decides who can block whom. Interviewers want to see you strip a word problem down to its data.
- **It combines sorting with a stack-like scan.** Many candidates know each tool. Fewer know when to combine them.
- **It's close to real systems.** Think of requests in a queue that can't overtake the one in front (head-of-line blocking), trucks on a single-lane road in logistics simulations, or delivery batching at companies like Swiggy or Uber, where a fast rider ends up waiting for a slow one.

**At SDE-2 level, they expect you to:** explain the arrival-time insight clearly, write the sort-and-scan in about 15 minutes, handle the "meet exactly at the target" case, and at least describe the approach for Car Fleet II.

## The key idea

Compute each car's arrival time if it drove alone: `time = (target - position) / speed`. Then go through the cars **from closest to the target to farthest**.

- A car behind can't overtake. If it would arrive **earlier or at the same time** as the fleet in front, it gets blocked and joins that fleet.
- If it would arrive **strictly later**, it never catches the fleet in front. It starts a new fleet, and its arrival time becomes the new "slowest ahead".

```
 target = 12
 position: 10   8    5    3    0
 time:      1   1    7    3    12
            ↑   1<=1 ↑    3<=7 ↑
         new fleet  new   joins new
         fleet  joins fleet       fleet
 answer: 3
```

You only need to remember one number, the arrival time of the fleet directly ahead. That's the top of a stack in the classic solution, and a single variable in the cleaned-up version.

## How to recognise this pattern

- Things move in one direction and **can't pass each other**.
- Something ahead decides what happens to something behind it.
- Sorting by position turns a 2D movement problem into a 1D scan.

Other problems: 1776 Car Fleet II (L3), 735 Asteroid Collision (question 029), 2751 Robot Collisions, and 853 itself.

## Approaches

**1. Brute force: compare every pair.** O(n²). A car leads its own fleet if **no** car ahead of it arrives at the same time or later.

```
for each car i:
  if no car j with position[j] > position[i] has time[j] >= time[i]: fleets++
```

**2. Simulation step by step.** Move every car by a small time step and merge collisions. It's slow, and floating-point steps can miss exact collisions. Mention it as the thing not to do.

**3. Optimal: sort, then one pass.** O(n log n) for the sort, O(n) for the scan.

```
sort cars by position, descending
slowestAhead = 0
for car in that order:
  t = (target - position) / speed
  if t > slowestAhead: fleets++; slowestAhead = t
```

**How to talk through it:** "Only arrival times matter. A car can only be blocked by cars ahead of it, so I process from the front. Each car either joins the fleet ahead or becomes a new, slower fleet. Sorting dominates, so it's n log n."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Fleet count | Arrival times, processed from the front. `time > slowestAhead` (strict) so that meeting at the target merges. |
| L2 | 200k cars, validation | Sort indices, not pairs, to avoid extra allocation. Validate first, so bad input fails clearly. |
| L3 | Collision times, no target | Scan from the back with a stack of candidate cars ahead. Pop cars you're not faster than, and cars that merge before you'd reach them. |

### Why a strict comparison?

If a car arrives at exactly the same time as the fleet ahead, it catches up exactly at the target. The rules say that's one fleet. So you start a new fleet only when `t > slowestAhead`. Using `>=` would count them as two.

### How Car Fleet II works

Process from the back. The stack holds cars ahead that car `i` might hit, nearest on top. For the top car `j`:

1. If `i` is not faster than `j`, it can never catch `j`. And `j` can never matter for anyone behind `i` either, because they'd have to pass `i` first. Pop.
2. Otherwise, `i` would reach `j` at `t = (xj - xi) / (vi - vj)`. But if `j` itself merges into the car ahead at time `answer[j]` **before** `t`, then `j` slows down at that point, and the straight-line meeting time is wrong. Pop `j` and try the car it merged into.
3. Otherwise `t` is the answer. Stop.

Each car is pushed once and popped at most once, so it's O(n).

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => position[b]! - position[a]!);
let fleets = 0;
let slowestAhead = 0;
for (const i of order) {
  const time = (target - position[i]!) / speed[i]!;
  if (time > slowestAhead) { fleets++; slowestAhead = time; }
}

// Car Fleet II
for (let i = n - 1; i >= 0; i--) {
  const [p, v] = cars[i]!;
  while (stack.length > 0) {
    const j = stack[stack.length - 1]!;
    const [pj, vj] = cars[j]!;
    if (v <= vj) { stack.pop(); continue; }
    const t = (pj - p) / (v - vj);
    if (answer[j]! > 0 && t > answer[j]!) { stack.pop(); continue; }
    answer[i] = t;
    break;
  }
  stack.push(i);
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `carFleet` | O(n log n) for the sort, O(n) scan | O(n) for the index array and the duplicate check |
| `collisionTimes` | O(n) | O(n) for the stack |

## Common mistakes

1. **Sorting by speed or by time** instead of by position. Blocking depends on who is in front.
2. **Processing from the back of the road.** A car at the back doesn't know yet whether the cars ahead will merge.
3. **Using `>=` for a new fleet**, so cars that meet exactly at the target count as two fleets.
4. **Comparing against the previous car's time** instead of the fleet's time. When a fast car joins a slow fleet, the fleet's arrival time doesn't change.
5. **Integer division** in languages like Java: `(12 - 10) / 4` is `0`. Use floating point, or compare with cross-multiplication.
6. **In Car Fleet II, forgetting the "merged before I reach it" check.** You'd return the meeting time with a car's original path, after it has already slowed down.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| standard example | The README walk-through. |
| one car, no cars | Edge cases. |
| meet exactly at the target | Mistake 3. |
| faster ahead vs slower ahead | All merge vs none merge. |
| unsorted input | Mistake 1: the function must sort. |
| 300 random inputs vs brute force | The pairwise reference is simple and checks merging chains. |
| `RangeError` cases | L2 validation, including duplicate positions. |
| 200,000 cars (random, and all separate) | Rules out O(n²). |
| Car Fleet II examples | The standard cases. |
| empty, one car, equal speeds | No one ever collides. |
| car reaches a fleet that formed earlier | Mistake 6. |
| 300 random inputs vs the lower-envelope brute force | An independent O(n²) reference for L3. |
| 100,000 cars | L3 must be linear. |

## How to test

```bash
cd practice/dsa
npm test -- 025
npx vitest 025                  # watch mode
npx vitest run 025 -t "L2"      # one level
npm run test:solution -- 025
```

## Follow-up questions to expect

- **"Is floating point safe here?"** Division is correctly rounded, so two times that are mathematically equal give the same double, and rounding never reverses an order. With huge inputs, two different times could round to the same value. To be exact, compare `(target - p1) * s2` with `(target - p2) * s1` using integers (or `BigInt`).
- **"Positions are already sorted. Can you do better?"** Yes, then it's O(n) with one scan from the end.
- **"Return which cars are in each fleet."** Keep a list per fleet while scanning. Each new leader starts a list, and blocked cars append to the current one.
- **"What if cars can overtake on a two-lane road?"** The model changes completely: you need an event simulation with a priority queue of upcoming events (overtakes, merges), processed in time order. That's how traffic simulators work.
- **"Explain Car Fleet II's correctness in one line."** The car ahead moves along the lower envelope of the straight-line paths of all cars ahead, and the stack keeps exactly the cars that form that envelope, which is the same idea as a convex hull trick.
