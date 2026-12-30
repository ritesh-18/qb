# 065 · Parking Lot (LLD): Solution and analysis

## Why interviewers ask this

- **It's the most common low-level design (LLD) question.** LLD rounds test how you model a problem in classes: which objects exist, what each one is responsible for, and where the rules live. A parking lot has just enough rules (sizes, floors, pricing) to show that.
- **They're watching for extension points.** The interviewer will add "now there are floors", "now pricing differs by vehicle", "now a display board". A good design absorbs these without rewriting `park()`. That's the **strategy pattern**: put the part that changes behind a small interface.
- **It's also an edge-case exercise.** What if the same car parks twice? What if a ticket is reused? What if the lot is full?

**At SDE-2 level, they expect you to:** clarify requirements first (vehicle types, spot sizes, pricing), sketch the main classes in a couple of minutes, write working code for park and unpark, and show at least one extension point with an interface. Over-engineering (ten classes, factories for everything) counts against you as much as one giant class.

## The key idea

Keep the **mechanics** (finding free spots, tickets, freeing spots) in `ParkingLot`, and move the **policies** (which spot to pick, how much to charge) into small strategy objects.

```
                 ParkingLot
   ┌───────────────────────────────────────┐
   │ spots[]  tickets  ticketByPlate       │
   │ park():   filter free + fitting spots │──► SpotStrategy(candidates) → spot
   │ unpark(): free spot, compute duration │──► PricingStrategy.fee(type, ms) → ₹
   └───────────────────────────────────────┘
```

The lot doesn't know *why* a spot was chosen or *how* the fee was computed. Adding "EV spots get priority" or "weekend pricing" is a new strategy, not an edit to `park()`.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Park and unpark by size | A fit table (`FITS[type]`) instead of `if/else` chains. Tickets indexed by id and by plate, so both lookups are O(1). Errors are specific (`ParkingFullError`, "already parked", "unknown ticket"). |
| L2 | Floors, strategies, find vehicle | Spots carry `floor`. Strategy = a pure function over free, fitting candidates. The lot validates the strategy's answer. |
| L3 | Pricing, revenue, display | Pricing is an interface with two classes. The display is computed from spot state, so it can never drift out of sync. |

### Why pass candidates to the strategy instead of the whole lot?

The strategy then can't pick an occupied spot or a spot that's too small, because it never sees them. It's also trivial to unit test: the test `strategies are plain functions over candidate spots` calls them with a hand-built array. The lot still checks that the returned spot was a candidate, as a guard against buggy custom strategies.

### Why compute availability instead of keeping counters?

Counters (`freeMedium--` on park) are O(1), but every code path that changes a spot must remember to update them. Recomputing is O(spots), which is fine for a few thousand spots. In a real system with many entrances, you'd keep counters in the database and update them in the same transaction as the spot, or keep per-floor free lists (see the follow-ups).

### Money

Fees are whole rupees here, so plain integers work. In general, keep money as integers in the smallest unit (paise), never as floating-point rupees. See question 070.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
const FITS: Record<VehicleType, SpotSize[]> = {
  motorcycle: ['small', 'medium', 'large'],
  car: ['medium', 'large'],
  bus: ['large'],
};

export const nearestStrategy: SpotStrategy = (candidates) =>
  [...candidates].sort((a, b) => a.floor - b.floor || RANK[a.size] - RANK[b.size] || a.number - b.number)[0];

export class HourlyPricing implements PricingStrategy {
  constructor(private readonly ratesPerHour: Record<VehicleType, number>) {}
  fee(type: VehicleType, durationMs: number): number {
    return Math.max(1, Math.ceil(durationMs / HOUR)) * this.ratesPerHour[type];
  }
}

park(vehicle: Vehicle): Ticket {
  if (this.ticketByPlate.has(vehicle.plate)) throw new Error(`vehicle ${vehicle.plate} is already parked`);
  const candidates = this.spots.filter((s) => s.plate === null && FITS[vehicle.type].includes(s.size)) /* → SpotInfo */;
  const choice = candidates.length > 0 ? this.strategy(candidates, vehicle) : undefined;
  const spot = choice && candidates.some((c) => c.id === choice.id) ? this.spotsById.get(choice.id) : undefined;
  if (!spot) throw new ParkingFullError(`no spot for ${vehicle.type} ${vehicle.plate}`);
  // occupy the spot, create and index the ticket
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `park` | O(S log S) | S = spots. Filter, then the strategy sorts. Fine for thousands of spots. |
| `unpark`, `findVehicle` | O(1) | Map lookups. |
| `available`, `availabilityByFloor` | O(S) | |
| Space | O(S + parked vehicles) | |

For a huge lot, keep one free list (or min-heap) per (floor, size), and `park` becomes O(log S).

## Common mistakes

1. **One `if/else` chain for sizes and prices inside `park`.** Every new vehicle type means editing it. Use a table and strategies.
2. **Not checking for a plate that's already parked.** One car ends up holding two spots.
3. **Letting a ticket be used twice.** Delete it on unpark.
4. **Charging by floor division** (`Math.floor(ms / HOUR)`): 59 minutes becomes free. Parking is billed per *started* hour.
5. **Using `Date.now()` directly.** Then you can't test a two-hour stay without waiting two hours. Inject the clock.
6. **A `Vehicle` class hierarchy (`Car extends Vehicle`) with no behaviour.** If subclasses differ only by data, a `type` field plus a table is simpler. Use inheritance when behaviour differs.
7. **Hiding "full" behind a `null` return.** A specific error type lets the caller show "Lot full" and keep other errors separate.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| smallest spot that fits | The fit table and default ordering. |
| ParkingFullError when nothing fits | A bus can't take a medium spot; a motorcycle can still find room. |
| sequential tickets, spot freed | The ticket shape, the injected clock, and reuse of a freed spot. |
| already parked / unknown or reused ticket | Mistakes 2 and 3. |
| nearest fills the lowest floor first | Multi-floor ordering. |
| nearest vs best-fit | The two policies really differ. |
| strategies are plain functions | Strategies are testable on their own. |
| custom strategy gets only free, fitting spots | The lot filters before calling the strategy. |
| hourly pricing | The per-started-hour rule and the minimum (mistake 4). |
| revenue and per-floor display | L3 features computed from state, including an empty floor. |

## How to test

```bash
cd practice/sde
npm test -- 065
npx vitest 065                  # watch mode
npx vitest run 065 -t "L2"      # one level
npm run test:solution -- 065
```

## Follow-up questions to expect

- **"Two entry gates try to give away the last spot at the same time."** In memory, a single-threaded Node process can't race inside `park`. With several servers, the spot assignment must be atomic in the database: `UPDATE spots SET plate = $1 WHERE id = $2 AND plate IS NULL` and check that one row changed, or use `SELECT ... FOR UPDATE SKIP LOCKED` to grab a free spot. Question 069 covers this with seat locks.
- **"Make `park` fast for 50,000 spots."** Keep a free-spot structure per (floor, size), such as a min-heap by spot number or a simple stack. `park` checks the sizes that fit in order and pops one. Both park and unpark become O(log S).
- **"Add monthly passes, EV charging spots, or reserved spots for staff."** Passes are a pricing strategy that returns 0 for known plates. EV spots are a spot attribute plus a strategy that prefers them for EVs. Reserved spots are filtered out of candidates unless the vehicle is allowed.
- **"Add payments at the exit gate."** Unpark computes the fee, then the gate waits for payment before opening. Model it as a small state machine (`computed → paid → exited`) so a failed payment doesn't free the spot. See question 079 for payment states.
- **"How would the display board stay up to date?"** Publish an event on every park and unpark (`spotOccupied`, `spotFreed`), and let the display subscribe. That's the observer pattern (question 017), and it keeps display code out of the lot.
