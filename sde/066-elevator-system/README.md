# 066 · Elevator System (LLD)

**Topic:** low-level design, simulation, scheduling · **Asked at:** LLD rounds at Amazon, Microsoft, Uber, Adobe, Goldman Sachs

Simulate elevators in discrete time steps (`tick()`): first one elevator that sweeps up and down, then a bank of elevators with a dispatcher, then a smarter dispatcher with capacity, door time and statistics. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 066                # your code
npm run test:solution -- 066   # the reference solution
```

---

## L1 · One elevator with tick()

```ts
const e = new Elevator({ floors: 10 });  // floors 0..9, starts at 0
e.request(5); e.request(2); e.request(8);
e.runUntilIdle();                        // 8 ticks
e.served();                              // [2, 5, 8]
```

- `new Elevator({ floors, start = 0 })`. `floors` must be an integer `>= 2`, and `start` must be a valid floor, or throw a `RangeError`.
- `request(floor)` adds a stop (duplicates are ignored). A floor outside `0 .. floors-1` throws a `RangeError`.
- `tick()` is one time step. It returns the floor served in this tick, or `null`:
  1. If the current floor is requested, serve it **without moving** and return it.
  2. Otherwise, if there are no requests, set `direction` to `'idle'` and return `null`.
  3. Otherwise, choose a direction (below) and **move one floor**. If the new floor is requested, serve it in the same tick and return it. Otherwise return `null`.
- Choosing a direction (the LOOK variant of SCAN): if going `'up'` and any request is above, keep going up; if none are above, turn down. Same for `'down'`. If `'idle'`, head for the **nearest** request; on a tie, go up.
- Serving a floor removes the request and appends the floor to `served()`. When no requests are left after serving, `direction` becomes `'idle'`.
- `floor`, `direction` (`'up' | 'down' | 'idle'`), `pending()` (sorted ascending), `served()`, and `isIdle()` (no requests and doors closed).
- `runUntilIdle(maxTicks = 10000)` ticks until `isIdle()` and returns how many ticks it ran. It throws an `Error` if it's still busy after `maxTicks`.

## L2 · Several elevators, nearest dispatch

- `new ElevatorSystem({ floors, elevators, starts? })`. `starts[i]` is elevator `i`'s starting floor (default 0). `elevators` must be at least 1, or throw a `RangeError`.
- `elevator(id)` returns that `Elevator`, or throws a `RangeError`.
- `call(floor)` is a hall call (someone pressing the button on a floor). Assign it to the elevator with the smallest `|elevator.floor - floor|`, ties to the lowest id. Add the request to that elevator and return its id. An invalid floor throws a `RangeError`.
- `press(id, floor)` is a button inside elevator `id`.
- `tick()` ticks every elevator once. `runUntilIdle(maxTicks)` works like the single-elevator version, until every elevator is idle.

## L3 · Direction-aware dispatch, capacity, doors, stats

- `call(floor, direction)` with `'up'` or `'down'` uses a **cost** in floors instead of plain distance (lowest cost wins, ties to the lowest id):
  - an idle elevator: `|p - floor|`
  - going up, the call wants up, and `floor >= p`: `floor - p` (it's on the way)
  - going up otherwise: it must reach its highest stop `top = max(p, ...pending)` first: `(top - p) + |top - floor|`
  - going down: the mirror image, using the lowest stop.
  Without a direction, `call` keeps the L2 rule.
- `capacity` option (default `Infinity`). `setLoad(id, people)` sets how many people are inside (`0 .. capacity`, otherwise `RangeError`). Elevators with `load >= capacity` are skipped by `call`. If every elevator is full, `call` throws an `Error` containing `full`.
- `doorTicks` option (on both `Elevator` and `ElevatorSystem`, default 0): after serving a floor, the elevator spends that many extra ticks with doors open, doing nothing (`tick()` returns `null`). `isIdle()` is false while doors are open.
- `elevator.stats()` returns `{ ticks, floorsMoved, stopsServed }`.
- `system.stats()` returns `{ ticks, callsServed, averageWaitTicks, floorsMoved }`. A hall call is served when its **assigned** elevator serves that floor. Its wait is the system tick count at that moment minus the tick count when `call` was made. `averageWaitTicks` is 0 when no call has been served. `floorsMoved` has one entry per elevator. Cabin presses don't count as calls.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
