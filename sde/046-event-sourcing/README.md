# 046 · Event-sourced bank account

**Topic:** event sourcing, CQRS, concurrency control · **Asked at:** fintech and banking teams (Razorpay, Zerodha, PhonePe, Revolut, Monzo), and system design rounds that cover ledgers or audit trails

In event sourcing you don't store the current balance. You store every event that ever happened to the account (`AccountOpened`, `MoneyDeposited`, ...) and compute the balance by replaying them. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 046                # your code
npm run test:solution -- 046   # the reference solution
```

Amounts are integers in paise (1 rupee = 100 paise), so there's no floating-point rounding.

---

## L1 · Rebuild state from events

```ts
const state = rehydrate([
  { type: 'AccountOpened', accountId: 'acc-1', owner: 'Meera' },
  { type: 'MoneyDeposited', amount: 10_000 },
  { type: 'MoneyWithdrawn', amount: 2_500 },
]);
// { id: 'acc-1', owner: 'Meera', balance: 7_500, status: 'open', version: 3 }
```

- `applyEvent(state, event)` is a **pure** function that returns a **new** state object (don't mutate the old one).
  - `AccountOpened` on `undefined` creates `{ id, owner, balance: 0, status: 'open', version: 1 }`. On an existing state it throws an `Error` containing `already`.
  - Any other event on `undefined` throws an `Error` containing `opened`.
  - `MoneyDeposited` adds, `MoneyWithdrawn` subtracts, `AccountClosed` sets `status: 'closed'`. Each event increments `version` by 1.
  - `applyEvent` does **not** check business rules such as "balance can't go negative". Events record things that already happened.
- `rehydrate(events, from?)` folds the events over `from` (default `undefined`). No events and no `from` gives `undefined`.

## L2 · Event store, commands and optimistic concurrency

`EventStore` (in memory):

- `append(streamId, events, expectedVersion)` appends only if the stream currently has exactly `expectedVersion` events, otherwise it throws `ConcurrencyError` (with `expected` and `actual`) and appends nothing. It returns the `StoredEvent`s it wrote.
- A `StoredEvent` is `{ streamId, version, position, event }`. `version` counts from 1 within a stream. `position` counts from 1 across **all** streams, in append order.
- `read(streamId, fromVersion = 0)` returns that stream's events with `version > fromVersion`. `readAll(fromPosition = 0)` returns all events with `position > fromPosition`. `version(streamId)` returns the current count (0 for an unknown stream).

`AccountService(store)` turns commands into events. Each command loads the account, validates, appends one event with `expectedVersion` = the loaded version, and returns the new version:

- `open(id, owner)`: throws an `Error` containing `exists` if the stream already has events.
- `deposit(id, amount, expectedVersion?)`, `withdraw(id, amount, expectedVersion?)`, `close(id, expectedVersion?)`.
- Validation, in this order: `amount` must be a positive integer (`RangeError`); the account must exist (`Error` containing `not found`); if `expectedVersion` is given and differs from the loaded version, throw `ConcurrencyError`; the account must be open (`Error` containing `closed`); a withdrawal can't exceed the balance (`InsufficientFundsError`); `close` needs a zero balance (`Error` containing `balance`).
- `load(id)` returns the current `AccountState` or `undefined`.

## L3 · Snapshots and a projection

- `new AccountService(store, { snapshotEvery: N })`: after a command, if the version crossed a multiple of N, store a snapshot `{ state, version }` (a copy). `snapshot(id)` returns the latest one or `undefined`.
- `load(id)` starts from the latest snapshot and calls `store.read(id, snapshot.version)`, so it only replays newer events. The result must equal a full replay.
- `BalanceProjection` is a read model built from `readAll`:
  - `apply(storedEvent)` updates balances and the set of open accounts. It ignores any event whose `position` is less than or equal to the last one it applied, so duplicate deliveries are harmless.
  - `catchUp(store)` applies everything after its current position and returns how many events it read.
  - `rebuild(store)` clears everything and replays from position 0.
  - `balanceOf(id)`, `totalBalance()`, `openAccounts()` (sorted ids), and a `position` getter (0 at the start).

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
