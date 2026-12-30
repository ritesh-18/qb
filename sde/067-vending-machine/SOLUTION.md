# 067 · Vending Machine (State Pattern): Solution and analysis

## Why interviewers ask this

- **It's the classic state machine question.** A vending machine behaves differently depending on its state: inserting a coin before selecting is an error, dispensing before paying is an error. Interviewers want to see that you make the states explicit and reject illegal actions, instead of scattering boolean flags (`hasSelected`, `isPaid`) through the code.
- **It hides a real algorithm.** "Give change" sounds trivial until the coin box runs low. Greedy works for Indian coins with an unlimited supply, but fails with limited coins. Recognising that this is a bounded knapsack problem, and solving it with dynamic programming (DP), is what separates a strong answer.
- **It's a stand-in for every payment flow.** Payments (question 079), ATMs (question 081) and order lifecycles are all state machines where a bad transition costs real money.

**At SDE-2 level, they expect you to:** draw the state diagram first, implement it cleanly with clear errors, know why greedy change can fail, and write the DP. The audit log and admin features are about production thinking: what would operations need when a customer complains?

## The key idea

**Make the states and transitions explicit:**

```
           select(code)              balance >= price
  ┌──────┐ ───────────► ┌────────────┐ ─────────────► ┌───────┐
  │ idle │              │ collecting │                │ ready │──insert──┐
  └──────┘ ◄─────────── └────────────┘                └───────┘ ◄───────┘
     ▲        cancel()                                  │   │
     │                                     dispense()   │   │ cancel()
     └──────────────────────────────────────────────────┘◄──┘
```

Every method first checks "am I allowed in this state?" and throws `InvalidStateError` if not.

**Change-making with limited coins is not greedy.** With coins `{ 5: 1, 2: 3 }` and change of 6:

```
greedy:  take 5 → 1 left → no 1-rupee coin → stuck
DP:      best[a] = fewest coins for amount a, using each physical coin once
         best[0] = []
         after the 2s: best[2] = [2], best[4] = [2,2], best[6] = [2,2,2]
         after the 5:  best[5] = [5], best[7] = [5,2] ... best[6] stays [2,2,2]
```

Each physical coin is a 0/1 item. Scanning amounts **downwards** makes sure one coin is used at most once (the same trick as 0/1 knapsack).

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | States and transitions | One `state` field plus guards in each method. Change with unlimited coins (still computed by the DP, which also handles non-standard coin sets). |
| L2 | Limited coin box | `makeChange` as a pure, separately testable function. Inserted coins go into the box. If change fails, nothing changes (all or nothing). |
| L3 | Refund, stock, admin, audit | `cancel` returns the exact coins. One `fail()` helper logs every error before throwing, so the audit log can't miss a path. |

### A `state` field or the full State pattern?

The textbook State pattern has one class per state (`IdleState`, `CollectingState`, `ReadyState`), each implementing every action. It shines when each state has a lot of distinct behaviour. Here, each state allows only one or two actions, so a `state` field with guards is shorter and easier to read. Say this in the interview, and offer to refactor into classes if the interviewer wants to see the pattern. Either is fine if illegal transitions are impossible.

### Why is "nothing changes" on `ChangeError` important?

If you decrement stock or remove coins before discovering that change is impossible, you've lost a product or money. Compute everything first (the change list), then apply all the changes. This is the same "validate, then commit" idea as database transactions.

### Why keep inserted coins in the box immediately?

That's how physical machines work, and it affects change: a customer who pays with a 10 might make it possible to give change to the next customer. On `cancel`, those exact coins come back out.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function makeChange(amount: number, denominations: number[], counts?: Record<number, number>): number[] | null {
  const best: (number[] | null)[] = new Array(amount + 1).fill(null);
  best[0] = [];
  for (const d of [...denominations].sort((a, b) => b - a)) {
    const copies = Math.min(counts ? (counts[d] ?? 0) : Infinity, Math.floor(amount / d));
    for (let k = 0; k < copies; k++) {
      for (let a = amount; a >= d; a--) {           // downwards: each coin used once
        const prev = best[a - d];
        const cur = best[a];
        if (prev && (!cur || prev.length + 1 < cur.length)) best[a] = [...prev, d];
      }
    }
  }
  const result = best[amount];
  return result ? [...result].sort((a, b) => b - a) : null;
}

dispense(): DispenseResult {
  if (this.stateValue !== 'ready') this.fail(new InvalidStateError(`cannot dispense in state ${this.stateValue}`));
  const owed = this.balance - this.selected!.price;
  const change = makeChange(owed, this.denominations, this.inventory ? Object.fromEntries(this.inventory) : undefined);
  if (!change) this.fail(new ChangeError(`cannot make change for ${owed}`));   // nothing changed yet
  // now apply: remove coins, decrement stock, reset, log
}

private fail(err: Error): never {
  this.record('error', err.message);
  throw err;
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `select`, `insert`, `cancel`, `restock` | O(1) | `balance` sums the inserted coins, a handful at most. |
| `makeChange` | O(C × A × L) | C = coins considered, A = amount, L = length of a coin list copied on update. Tiny for real amounts. Storing a "last coin" pointer instead of whole lists makes it O(C × A). |
| `dispense` | `makeChange` + O(D) | D = denominations. |
| Space | O(A × L) for the DP | |

## Common mistakes

1. **Boolean flags instead of states.** `hasSelected && !isPaid && !isDispensing` combinations multiply, and some are nonsense.
2. **Greedy change with a limited box.** It fails on cases like the one above, and the machine refuses a sale it could have made.
3. **Unbounded DP with a bounded box**, so the solution uses three 2-rupee coins when the box has two.
4. **Mutating state before knowing change is possible.** The customer loses the product or the money.
5. **Refunding "the balance" with arbitrary coins** instead of the exact coins inserted. That can fail if the box is low, and it's not what the customer expects.
6. **Forgetting that inserted coins enter the box**, so the inventory drifts from reality.
7. **Logging only successes.** Failed actions are exactly what support needs when someone says "it ate my coin".

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| idle → collecting → ready → idle | The state machine and stock decrement. |
| change, largest coins first | Output format and fewest coins. |
| rejects actions in the wrong state | Guards on every transition (mistake 1). |
| unknown products and coins | Input validation. |
| makeChange where greedy fails | `[1, 3, 4]` and the limited `{5:1, 2:3}` cases (mistake 2). |
| makeChange respects counts | Bounded, not unbounded (mistake 3). |
| pays change from the box, keeps inserted coins | Mistake 6. |
| ChangeError leaves everything unchanged | Mistake 4. |
| cancel refunds the exact coins | Mistake 5. |
| out of stock, admin restock with a pin | Stock rules and a simple authorization check. |
| audit log includes failures | Mistake 7. |

## How to test

```bash
cd practice/sde
npm test -- 067
npx vitest 067                  # watch mode
npx vitest run 067 -t "L2"      # one level
npm run test:solution -- 067
```

## Follow-up questions to expect

- **"Accept UPI as well as coins."** Payment becomes asynchronous: add a `'awaitingPayment'` state, start a payment, and move to `'ready'` only when the payment provider confirms (via a webhook). Add a timeout that refunds and returns to `'idle'`. Idempotency keys (question 011) stop a retried webhook from dispensing twice.
- **"The motor jams after payment."** Add a `'dispensing'` state. If the sensor doesn't confirm the drop, refund automatically and log it. This is why the audit log exists: support can match the customer's complaint to the exact events.
- **"Should the machine refuse a selection if it can't make change?"** Many real machines show "exact change only" when the box is low. You can check up front: for each product price, is `makeChange(maxOverpay, ...)` possible? Warning early is better than failing after the customer has paid.
- **"Thousands of machines report to a server. What do you store?"** Send the audit events (with machine id and sequence number) to a backend through a queue. Sequence numbers let you detect gaps after the machine was offline. The server can then compute stock levels and plan restocking routes.
- **"Implement it with the State pattern."** Create an interface `State { select; insert; dispense; cancel }`, one class per state, and have the machine delegate to `this.state`. Each state class throws for actions it doesn't allow and returns the next state for those it does.
