# 066 · Elevator System (LLD): Solution and analysis

## Why interviewers ask this

- **It's an LLD question with real algorithmic content.** Most LLD problems are about classes. This one also needs a scheduling algorithm (which floor next?) and a dispatching policy (which elevator gets the call?). Interviewers like it because a vague answer ("it goes to the closest floor") breaks down quickly.
- **It tests simulation thinking.** Modelling time as discrete ticks makes the behaviour testable and lets you measure things like wait time. The same technique is used in schedulers, game loops and traffic simulators.
- **The scheduling ideas carry over.** SCAN and LOOK come from disk-head scheduling, and "nearest vs on-the-way" dispatch is the same trade-off as ride matching (question 074).

**At SDE-2 level, they expect you to:** define clear state (floor, direction, pending stops), implement the single-elevator sweep correctly, separate the dispatcher from the elevator, and explain why "nearest elevator" is a poor policy. Clarify the tick semantics before coding.

## The key idea

**Don't serve requests in the order they arrive (FIFO), and don't always go to the nearest one.** FIFO zig-zags. Nearest-first can starve a far floor forever if people keep pressing nearby buttons. Instead, sweep:

```
floor:  0  1  2  3  4  5  6  7  8  9
start:  ▲                               requests: 5, 2, 8
        └──► 2 ──► 5 ──► 8              (one sweep up, served in floor order)

at 3 going up, new requests 1 and 7:
                 3 ──► 5 ──► 7
                 1 ◄──────────┘          (finish the up sweep, then come back)
```

**SCAN** goes all the way to the top floor before turning. **LOOK** (what we build) turns as soon as there's nothing ahead, which is what real elevators do.

For many elevators, the dispatcher estimates **how many floors each car must travel before it can pick up the caller**. A car that is close but moving away is actually far.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | One elevator, LOOK | State = `floor`, `direction`, a `Set` of stops. One `tick()` = serve here, or move one floor (and serve if it lands on a stop). |
| L2 | Several elevators | A separate `ElevatorSystem` owns dispatch. Elevators don't know about each other. Plain distance with deterministic tie-breaking. |
| L3 | Direction-aware cost, capacity, doors, stats | Cost = floors to travel before reaching the caller, including going to the turnaround point. Full cars are skipped. Door time is a countdown inside the elevator. Waits are measured in ticks. |

### Why serve on arrival in the same tick?

It keeps the arithmetic simple: from floor 0, a request for floor 3 is served at tick 3. The alternative (arrive in one tick, open doors in the next) is also fine. What matters is that you **state the rule** and test it. L3's `doorTicks` adds explicit door time on top.

### Why is "nearest elevator" wrong?

In the test `skips a nearer elevator that is moving away from the caller`, elevator 1 is two floors from the caller but heading up to floor 9. It will only come back after reaching 9, so it's really six floors away. The direction-aware cost picks elevator 0, five floors away. Real systems add more terms (stops on the way, load, energy), but the core is the same estimate.

### Why keep the dispatcher out of the Elevator class?

Single responsibility. An elevator knows how to move and serve its stops. The dispatcher knows about all elevators and picks one. You can swap the dispatch policy (nearest, direction-aware, zoned by floor ranges) without touching the elevator. That's another use of the strategy idea from question 065.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
tick(): number | null {
  this.ticks++;
  if (this.doorTimer > 0) { this.doorTimer--; return null; }
  if (this.requests.has(this.current)) return this.serve();
  if (this.requests.size === 0) { this.dir = 'idle'; return null; }
  this.dir = this.chooseDirection();
  this.current += this.dir === 'up' ? 1 : -1;
  this.moved++;
  return this.requests.has(this.current) ? this.serve() : null;
}

private chooseDirection(): 'up' | 'down' {
  // ...compute `above`, `below`, and the nearest request's direction (ties up)...
  if (this.dir === 'up') return above ? 'up' : 'down';
  if (this.dir === 'down') return below ? 'down' : 'up';
  return nearestDir;
}

private directionalCost(car: Elevator, floor: number, want: 'up' | 'down'): number {
  const p = car.floor;
  if (car.direction === 'idle') return Math.abs(p - floor);
  if (car.direction === 'up') {
    if (want === 'up' && floor >= p) return floor - p;     // on the way
    const top = Math.max(p, ...car.pending());
    return top - p + Math.abs(top - floor);                // go to the top, then come back
  }
  // mirror image for 'down'
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `Elevator.tick` | O(k) | k = pending stops (scan to choose a direction). A pair of sorted sets would make it O(log k). |
| `request` | O(1) | |
| `ElevatorSystem.call` | O(E × k) | E elevators. |
| `ElevatorSystem.tick` | O(E × k + open calls) | |
| Space | O(E × floors) | |

## Common mistakes

1. **A FIFO queue of requests.** The elevator zig-zags and passes floors where people are waiting.
2. **Always going to the nearest request.** Far floors can starve.
3. **Changing direction while there are still stops ahead.** That's the whole point of SCAN/LOOK.
4. **Mixing dispatch into the elevator class**, so every elevator has to know about every other one.
5. **Choosing by distance only**, ignoring direction (the moving-away case).
6. **Unclear tick semantics.** If you don't define what one tick does, your tests and your interviewer will disagree about the numbers.
7. **Using real timers** (`setInterval`) for the simulation. It's slow and non-deterministic to test. A `tick()` method is easier to reason about, and a real controller can call it from a timer.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| moves one floor per tick | Pins the tick semantics (mistake 6). |
| serves in sweep order | Not FIFO (mistake 1). |
| finishes the current direction | LOOK behaviour (mistake 3). |
| nearest when idle, ties up | Deterministic start of a sweep. |
| current-floor request | Served without moving; duplicates ignored. |
| nearest dispatch / ties / moving elevator | The L2 policy uses live positions. |
| skips a nearer elevator moving away | The reason for L3's cost (mistake 5). |
| prefers an elevator already heading the same way | Direction of the call matters, not just the floor. |
| full elevators skip hall calls | Capacity. |
| doors stay open | Door time adds ticks and keeps the car busy. |
| average wait time | Stats are measured from call to service. |

## How to test

```bash
cd practice/sde
npm test -- 066
npx vitest 066                  # watch mode
npx vitest run 066 -t "L2"      # one level
npm run test:solution -- 066
```

## Follow-up questions to expect

- **"A call was assigned, but a better elevator became free a moment later."** Re-evaluate unserved hall calls on every tick, or whenever an elevator becomes idle, and reassign if another car is now much cheaper. Real controllers do this continuously. Show the assigned car on the hall display only when it's close, so reassignments aren't visible.
- **"Morning rush: everyone goes up from the lobby."** Use zoning (elevators 0–1 serve floors 1–10, 2–3 serve 11–20) or park idle elevators at the lobby. Many modern towers use destination dispatch: people enter their floor in the lobby, and the system groups passengers going to nearby floors into the same car.
- **"How would you make it safe?"** Keep safety rules in the elevator, not the dispatcher: never move with doors open, stop at the nearest floor on emergency, ignore hall calls in fire mode. Model it as a state machine (`idle`, `moving`, `doorsOpen`, `maintenance`) so illegal transitions are impossible.
- **"How would you test a real controller?"** The same way: inject time. Drive `tick()` from a scenario (a list of calls at given ticks) and assert on wait-time statistics, like the L3 test. You can then compare dispatch policies on the same scenario.
- **"What about the up/down buttons on each floor?"** Store hall calls as (floor, direction) pairs. An elevator going up should stop at floor 5 for an "up" call but not for a "down" call (unless it's turning around there). That's the natural next step after L3.
