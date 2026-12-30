# 05 · Inventory reservations: Bugs, fixes and analysis

## What this round tests

- **Concurrency in single-threaded JavaScript.** There are no threads here, but every `await` lets other requests run. "Check, then await, then act" is a race. This is the most common real bug in Node backends that touch stock, balances or seats.
- **State machines.** A reservation is `active` → `confirmed` / `released` / `expired`. Most of the bugs are transitions that should be refused.
- **Using AI critically.** Assistants know the shape of a race fix but often suggest a fix that only makes the race less likely.
- **Explaining fixes.** "Why does this race exist with only one thread?" is a guaranteed follow-up.

What interviewers score: bugs fixed, fixes at the root cause, a failing test for each ticket, and how you used and checked the AI.

## Suggested approach for the 45 minutes

1. **(3 min)** `npm test -- 05`. Six failures: a race, two release tests, the sweeper, a cart test and the catalogue test.
2. **(5 min)** Map it. `store.get` and `store.save` each `await`, and `get` returns a copy. `KeyedMutex.run(key, fn)` serialises work per SKU. Look at which public methods use the lock and which don't.
3. **(20 min)** Visible failures. Note that the cart test and the catalogue test both have two SKUs; that's a hint they share a cause.
4. **(12 min)** Tickets: a confirm after the hold ran out, and a cart with an out-of-stock item in the middle.
5. **(5 min)** `npm run check -- 05`, notes.

## The bugs

| # | Level | Area | File |
| --- | --- | --- | --- |
| 1 | L1 | Sweeper skips holds after removing one | `reservations.ts` `sweepExpired` |
| 2 | L1 | Release isn't idempotent | `reservations.ts` `release` |
| 3 | L2 | Two shoppers both get the last unit | `reservations.ts` `reserve` |
| 4 | L2 | Every product shares one row | `store.ts` `addSku` |
| 5 | L3 | Confirm accepted after the hold ran out | `reservations.ts` `confirm` |
| 6 | L3 | Cart reserve swallows the error | `reservations.ts` `reserveCart` |

### Bug 1 (L1): the sweeper skips holds after removing one

- **Symptom:** Four holds have run out; the sweeper expires only 2.
- **Where:** `reservations.ts`, `sweepExpired`.
- **Root cause:** The loop goes forward and calls `splice(i, 1)`. After removing item `i`, the next item moves into position `i`, and then `i++` jumps over it. Every second expired hold is skipped.
- **Fix:**
  ```diff
  -    for (let i = 0; i < this.pending.length; i++) {
  +    for (let i = this.pending.length - 1; i >= 0; i--) {
  ```
  Going backwards means a removal only shifts items you've already seen.
- **How to find it:** The count is exactly half. Removing from an array while walking it forward is a classic cause. Log `i` and the id at each step.
- **Good prompt for the AI:** "This loop removes items with `splice` while iterating forward. With four expired items, which ones does it visit?"
- **Where AI goes wrong:** It may suggest `this.pending = this.pending.filter(...)` first, then a loop. That's fine in principle, but `pending` is `readonly` and new holds can be pushed while the sweeper awaits, so replacing the array can drop them. The one-line reverse loop has neither problem.

### Bug 2 (L1): release isn't idempotent

- **Symptom:** Releasing twice gives the units back twice (`reserved` goes to −3). Releasing after confirm puts sold units back on sale.
- **Where:** `reservations.ts`, `release`.
- **Root cause:** No status check. The doc comment says release is safe to call more than once and does nothing after confirm or expiry.
- **Fix:**
  ```diff
       return this.locks.run(r.sku, async () => {
  +      if (r.status !== 'active') return;
         await this.returnStock(r, 'released');
  ```
- **How to find it:** `reserved: -3` is impossible in real life. Negative counters mean something ran twice.
- **Good prompt for the AI:** "Which reservation statuses may `release` act on, according to its comment? Add the guard."
- **Where AI goes wrong:** It may suggest throwing an error on a second release. That breaks the documented idempotency: clients retry releases after timeouts, and a retry must not fail. It may also put the guard inside the shared `returnStock` helper, which works but hides a state rule of `release` inside a helper that other paths use for different reasons.

### Bug 3 (L2): two shoppers both get the last unit

- **Symptom:** With one PS5 in stock, two concurrent `reserve` calls both succeed.
- **Where:** `reservations.ts`, `reserve`. The code that does the check (`reserveLocked`) looks correct.
- **Root cause:** `reserve` calls `reserveLocked` directly, without the SKU lock. Both calls `await store.get()`, both read `reserved: 0`, both pass the check, and both save. That's check-then-act across an `await`. Every other method that changes stock uses `this.locks.run`; this one doesn't.
- **Fix:**
  ```diff
  -    return this.reserveLocked(sku, qty);
  +    return this.locks.run(sku, () => this.reserveLocked(sku, qty));
  ```
- **How to find it:** Add a log after `store.get` in `reserveLocked`: both calls print `reserved: 0` before either saves. Then ask "what stops two of these interleaving?" The method name says "Locked", but nothing takes a lock.
- **Good prompt for the AI:** "Two concurrent `reserve` calls both pass the stock check. Here are `reserve`, `reserveLocked`, `InventoryStore` and `KeyedMutex`. Explain the interleaving step by step, then fix it using what the codebase already has."
- **Where AI goes wrong (this is the AI trap in this question):** Common suggestions: (a) re-read the row after `save` and roll back if `reserved > onHand`. That's more code and still racy, because two rollbacks can interleave too. (b) A boolean `this.busy` flag. Callers that find it set either fail or spin, and it locks all SKUs, not one. (c) "JavaScript is single-threaded so this can't race; the test is wrong." It can, because of the `await`. Using the existing per-SKU mutex is the one-line fix. In a real database you'd use a conditional update instead (see below).

### Bug 4 (L2): every product shares one row

- **Symptom:** After adding TV-55 and EARBUDS, TV-55 shows 200 available and EARBUDS' per-order limit is 1. The cart test is off too, for the same reason.
- **Where:** The tests fail in the service, but the cause is `addSku` in `store.ts`.
- **Root cause:** `Object.assign(DEFAULT_SKU_OPTIONS, options, {...})` writes into the shared defaults object and returns it. Every SKU's row is the same object, and the "defaults" now hold whatever the last SKU set. It also leaks between tests in the same file, which is why this test is last in the file.
- **Fix:**
  ```diff
  -    const row: StockRow = Object.assign(DEFAULT_SKU_OPTIONS, options, { sku, onHand, reserved: 0 });
  +    const row: StockRow = Object.assign({}, DEFAULT_SKU_OPTIONS, options, { sku, onHand, reserved: 0 });
  ```
- **How to find it:** Two different SKUs show each other's numbers, so check whether they're the same object: `rows.get('TV-55') === rows.get('EARBUDS')`. Then remember that `Object.assign` mutates and returns its **first** argument.
- **Good prompt for the AI:** "Two SKUs see each other's stock. Is there any object shared between rows in `InventoryStore`? What does `Object.assign` return?"
- **Where AI goes wrong:** It may suggest creating a new `InventoryStore` in each test, which is already done (the shared object is module-level, so that doesn't help). A good extra step it sometimes suggests is `Object.freeze(DEFAULT_SKU_OPTIONS)`: then this bug would have thrown a `TypeError` immediately.

### Bug 5 (L3): confirm accepted after the hold ran out

- **Symptom (ticket #7720):** A shopper confirms 14 minutes after a 10-minute hold, because the sweeper hasn't run yet.
- **Where:** `reservations.ts`, `confirm`.
- **Root cause:** `confirm` only checks `status === 'active'`. Status changes to `expired` only when the sweeper runs, which can be minutes later. The doc comment says confirm must fail once the hold has run out "even if the sweeper hasn't got to it yet". (The unused `ReservationExpiredError` import is a clue.)
- **Fix:**
  ```diff
         if (r.status !== 'active') throw new ReservationError(`reservation ${id} is ${r.status}`);
  +      if (this.opts.now() >= r.expiresAt) {
  +        await this.returnStock(r, 'expired');
  +        throw new ReservationExpiredError(`reservation ${id} expired`);
  +      }
  ```
  It's `>=` because a hold is over at exactly `expiresAt`, the same rule the sweeper uses.
- **How to find it:** Write the ticket as a test: reserve, set the clock to +14 minutes, confirm, expect `ReservationExpiredError`. Then read `confirm`: nothing looks at the time.
- **Good prompt for the AI:** "A background job expires holds every 5 minutes. Should `confirm` rely on it? Add a check that follows the comment on `confirm` and uses the same boundary as `sweepExpired`."
- **Where AI goes wrong:** It may suggest running the sweeper more often (every 10 seconds). That narrows the window but never closes it. It may also throw without returning the stock, which leaves the units held until the sweeper finds them.

### Bug 6 (L3): cart reserve swallows the error

- **Symptom (ticket #7734):** A cart with an out-of-stock item "succeeds". Earlier items have been released, later items are held, and payment fails on a released reservation.
- **Where:** `reservations.ts`, `reserveCart`.
- **Root cause:** The `catch` rolls back what was reserved but doesn't rethrow. The loop carries on with the next item and returns a list that includes released holds. All-or-nothing became some-or-nothing.
- **Fix:**
  ```diff
         } catch (err) {
           for (const r of done) await this.release(r.id);
  +        throw err;
         }
  ```
- **How to find it:** The ticket says "out of stock item" and "said reserved". Write the test with the out-of-stock item in the **middle** of the cart: expect a rejection and full availability for the other items.
- **Good prompt for the AI:** "`reserveCart` is documented as all-or-nothing. Trace a 3-item cart where item 2 is out of stock. What does it return?"
- **Where AI goes wrong:** It may add a status filter to the returned list (`done.filter(r => r.status === 'active')`), which hides the failure from the caller even more.

## Regression tests to write

```ts
it('confirm after the hold expired fails, even before the sweeper runs', async () => {
  store.addSku('SNEAKER-9', 5);
  const r = await svc.reserve('SNEAKER-9', 1);
  clock = T0 + 14 * MIN;
  await expect(svc.confirm(r.id, 'ORD-1')).rejects.toThrow(ReservationExpiredError);
  expect(await svc.stock('SNEAKER-9')).toMatchObject({ onHand: 5, reserved: 0 });
});

it('a cart with an out-of-stock item fails and holds nothing', async () => {
  store.addSku('PHONE-128', 10);
  store.addSku('CHARGER', 0);
  store.addSku('CASE', 10);
  await expect(svc.reserveCart([
    { sku: 'PHONE-128', qty: 1 }, { sku: 'CHARGER', qty: 1 }, { sku: 'CASE', qty: 1 },
  ])).rejects.toThrow(OutOfStockError);
  expect(await svc.available('PHONE-128')).toBe(10);
  expect(await svc.available('CASE')).toBe(10);
});
```

## Using AI well in this round

1. **Give it the whole interleaving.** For the race, paste `reserve`, `reserveLocked`, the store and the mutex together, and ask for a step-by-step timeline of two calls.
2. **Ask "does the codebase already have a tool for this?"** The mutex is right there. Assistants like to invent new mechanisms.
3. **Reject probability fixes.** Shorter sweep intervals, retries and sleeps make races rarer, not gone.
4. **Make it state the rule first** (the doc comments on `release`, `confirm`, `reserveCart`), then check the code against the rule.
5. **Watch for "the test is wrong".** If the assistant says the race test is unrealistic in single-threaded JS, it's mistaken.
6. **Run the whole file, not one test.** Bug 4 leaks across tests, so a test can pass alone and fail in the suite.
7. **Keep a fix log.**

## How to test

```bash
npm test -- 05                 # visible tests (6 fail at the start)
npx vitest 05                  # watch mode
npm run check -- 05            # visible tests + checks for the tickets
npm run test:solution -- 05    # reference solution
npm run check:solution -- 05   # reference solution with checks
```

## What interviewers ask afterwards

- **"How would you do this with a real database and several servers?"** The in-process mutex only works for one process. Use a conditional update: `UPDATE stock SET reserved = reserved + $1 WHERE sku = $2 AND on_hand - reserved >= $1`, and check the affected row count. Or `SELECT ... FOR UPDATE` in a transaction. Or optimistic locking with a version column and retry.
- **"How do you expire holds at scale?"** Store `expires_at` with an index and have the sweeper run `UPDATE ... WHERE status = 'active' AND expires_at <= now() RETURNING ...` in batches. Also check expiry at confirm time (bug 5), so the sweeper's speed doesn't matter for correctness.
- **"What about a flash sale with 100,000 shoppers for 500 units?"** The single row becomes a hot spot. Split stock into buckets (10 rows of 50), use Redis `DECRBY` with a Lua check, or put shoppers in a queue and admit them in batches.
- **"How do you stop mutation bugs like bug 4?"** `Object.freeze` on shared constants, spread instead of `Object.assign` into existing objects, and a lint rule (`prefer-object-spread`). In TypeScript, mark defaults `as const` / `Readonly<...>` so writing to them is a type error.
- **"How would you test races reliably?"** Make the store's I/O yield (as here), fire many calls with `Promise.allSettled`, and check invariants: `reserved` between 0 and `onHand`, and the number of successful holds never above stock.
