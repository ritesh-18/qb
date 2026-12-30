# 046 · Event-sourced bank account: Solution and analysis

## Why interviewers ask this

- **Ledgers are event-sourced by nature.** Banks never overwrite a balance. They append entries and the balance is a sum. Payment companies, brokerages and wallets are built on this idea, and auditors and regulators expect a full history.
- **It tests several deep concepts together:** pure state transitions, the difference between a *command* (a request that can be refused) and an *event* (a fact that already happened), optimistic concurrency, and separating the write model from read models (CQRS: Command Query Responsibility Segregation).
- **It shows up in tools you may use.** EventStoreDB, Axon, Marten, Kafka-based architectures, and Redux on the frontend (the reducer is `applyEvent`).

**At SDE-2 level, they expect you to:** write the reducer and command handlers cleanly, explain how expected versions prevent lost updates, and discuss when snapshots and projections are needed, and when event sourcing is the wrong choice.

## The key idea

```
command ──► load state (replay events) ──► validate ──► append event(s) if version unchanged
                                                              │
                                     event store (append-only log)
                                                              │
                          projections (read models) ◄─────────┘  rebuilt any time from the log
```

State is a **left fold** over events:

```
undefined
  + AccountOpened(Meera)      → { balance: 0,     version: 1 }
  + MoneyDeposited(10000)     → { balance: 10000, version: 2 }
  + MoneyWithdrawn(2500)      → { balance: 7500,  version: 3 }
```

Optimistic concurrency stops two tellers from both withdrawing from version 2:

```
teller A: load (v2, balance 1000) → withdraw 800 → append(expected 2) ✓  stream is now v3
teller B: load (v2, balance 1000) → withdraw 800 → append(expected 2) ✗  ConcurrencyError
```

Without the version check, both would pass validation and the balance would go to -600.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `applyEvent`, `rehydrate` | A pure reducer. No business validation, because past events can't be refused. |
| L2 | Event store, commands, expected version | Commands validate against the replayed state. The store appends only if the version still matches. |
| L3 | Snapshots, projections | Snapshots are a cache of state at a version. Projections are separate read models tracked by global position. |

### Why does `applyEvent` not check the balance?

An event says "this happened". If a bug in 2023 allowed an overdraft, the event is still in the log, and replay must still work, otherwise you can't load the account at all. Validation belongs in the **command** handler, which decides whether a new event may be written.

### Why `position` and `version`?

`version` orders events within one account and is what concurrency control checks. `position` orders events across all accounts. A projection that covers every account (total deposits, open accounts) needs a single checkpoint, and `position` is it.

### Why are snapshots safe?

A snapshot is just the result of replaying events 1..N. Loading from it and replaying N+1.. gives the same answer as replaying everything, and a test checks exactly that. If the reducer changes, old snapshots may be wrong, so in practice you version snapshots and throw them away when the reducer changes.

### Why make projections idempotent by position?

Projections are fed by subscriptions or polling, and both can deliver an event twice (see question 044). Ignoring events at or below the checkpoint makes re-delivery harmless. Storing the checkpoint in the same transaction as the read-model update makes it crash-safe.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function applyEvent(state: AccountState | undefined, event: AccountEvent): AccountState {
  if (event.type === 'AccountOpened') {
    if (state) throw new Error(`account ${state.id} already opened`);
    return { id: event.accountId, owner: event.owner, balance: 0, status: 'open', version: 1 };
  }
  if (!state) throw new Error(`${event.type} before the account was opened`);
  const version = state.version + 1;
  switch (event.type) {
    case 'MoneyDeposited': return { ...state, balance: state.balance + event.amount, version };
    case 'MoneyWithdrawn': return { ...state, balance: state.balance - event.amount, version };
    case 'AccountClosed':  return { ...state, status: 'closed', version };
  }
}

append(streamId: string, events: AccountEvent[], expectedVersion: number): StoredEvent[] {
  const actual = this.version(streamId);
  if (actual !== expectedVersion) throw new ConcurrencyError(streamId, expectedVersion, actual);
  // ...assign version and position, push to the stream and the global log
}

withdraw(id: string, amount: number, expectedVersion?: number): number {
  checkAmount(amount);
  const state = this.loadOpen(id, expectedVersion);
  if (amount > state.balance) throw new InsufficientFundsError(state.balance, amount);
  return this.commit(id, state, { type: 'MoneyWithdrawn', amount });
}

private commit(id: string, state: AccountState | undefined, event: AccountEvent): number {
  const next = applyEvent(state, event);
  const before = state?.version ?? 0;
  this.store.append(id, [event], before);   // throws if someone else wrote in between
  const n = this.snapshotEvery;
  if (n && Math.floor(next.version / n) > Math.floor(before / n)) {
    this.snapshots.set(id, { state: { ...next }, version: next.version });
  }
  return next.version;
}

load(id: string): AccountState | undefined {
  const snap = this.snapshots.get(id);
  const events = this.store.read(id, snap?.version ?? 0).map((s) => s.event);
  return rehydrate(events, snap ? { ...snap.state } : undefined);
}
```

## Complexity

With e events in a stream, snapshot interval N, and E events in total:

| Operation | Time | Notes |
| --- | --- | --- |
| `applyEvent` | O(1) | |
| `load` without snapshots | O(e) | Every command replays the whole stream. |
| `load` with snapshots | O(N) | At most N-1 events after the latest snapshot. |
| `append` | O(k) | k events appended. |
| `BalanceProjection.catchUp` | O(new events) | |
| `rebuild` | O(E) | |
| Space | O(E) | The log is never deleted. |

## Common mistakes

1. **Validating in the reducer**, which makes old history impossible to replay after a rule changes.
2. **Mutating state inside `applyEvent`.** Snapshots and the caller's copy then change unexpectedly. Return a new object.
3. **No expected-version check**, which allows lost updates and overdrafts under concurrency.
4. **Using floats for money.** `0.1 + 0.2 !== 0.3`. Use integer paise or a decimal library.
5. **Checking the version but appending non-atomically** (read version, then write, in two separate operations). The check and the append must be one atomic step, which a database does with a unique constraint on `(stream_id, version)`.
6. **Querying the event store for reads** like "all accounts with balance over 1 lakh". That's what projections are for.
7. **Putting derived data in events** (for example `newBalance` in `MoneyDeposited`). It looks convenient, but if a bug produced a wrong value it's now a permanent fact.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| opening creates version 1 | The initial state shape. |
| replays deposits and withdrawals | The fold itself. |
| does not mutate previous state | Mistake 2. |
| closing; empty history | Status change, and `undefined` for no events. |
| impossible histories | Structural errors are still caught. |
| commands append and return the version | The command → event path. |
| validation writes nothing | Each rule, and the store is unchanged after a rejection. |
| closed account rejects commands | State-dependent rules. |
| store rejects the wrong expected version | Atomic check-and-append (mistake 5). |
| stale expectedVersion | The two-tellers scenario (mistake 3). |
| global position | Ordering across streams for projections. |
| snapshot every N | Interval logic and a copy of the state. |
| loads from snapshot, reads only newer events | The spy proves the replay is shorter. |
| snapshot equals full replay | Correctness of the optimisation. |
| projection read model | CQRS read side across all accounts. |
| catchUp and duplicate apply | Checkpointing and idempotency. |
| rebuild from scratch | A corrupted read model can always be regenerated from the log. |

## How to test

```bash
cd practice/sde
npm test -- 046
npx vitest 046                  # watch mode
npx vitest run 046 -t "L2"      # one level
npm run test:solution -- 046
```

## Follow-up questions to expect

- **"How do you store this in Postgres?"** One `events` table with `(stream_id, version)` as a unique key, a `position` from a sequence (bigserial), the event type, a JSON payload and a timestamp. The unique key gives you optimistic concurrency: a conflicting insert fails. Projections read `WHERE position > $checkpoint ORDER BY position`. Note that sequences can commit out of order under concurrency, so real implementations handle gaps carefully.
- **"An event's schema changes. What now?"** Events are immutable, so use upcasting: when reading an old `MoneyDeposited` v1, convert it to v2 in code before applying. Add fields with defaults rather than renaming. Never edit stored events in place.
- **"How do you delete personal data for GDPR if the log is immutable?"** Store personal data outside the event (referenced by id) or encrypt it with a per-user key, and delete the key to "forget" the user. This is called crypto-shredding.
- **"When would you NOT use event sourcing?"** For simple CRUD with no audit needs, where it adds a lot of complexity: eventual consistency in read models, schema evolution, and replay tooling. Many teams use a normal table plus an audit log or outbox instead.
- **"Read models lag behind writes. How do you handle a user who refreshes right after depositing?"** Return the new version from the command, and have the read API wait until the projection reaches that position (or read that one account from the write side). This is "read your own writes".
- **"How do you handle money transfers between two accounts?"** Each account is its own stream, so there's no single atomic append. Use a saga (question 045): withdraw from A, deposit to B, and compensate with a refund to A if the deposit fails. Or model the transfer itself as a stream with its own events.
