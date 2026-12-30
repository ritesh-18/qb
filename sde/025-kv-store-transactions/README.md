# 025 · KV store with nested transactions

**Topic:** transactions, undo logs, data structure design · **Asked at:** a classic take-home and onsite round (Stripe, Robinhood, Coinbase, Rubrik, Zerodha)

Build an in-memory key-value store with `BEGIN`, `ROLLBACK` and `COMMIT` that can be nested, and a `count(value)` that stays fast. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 025          # your code
npm run test:solution -- 025   # the reference solution
```

---

## L1 · set, get, delete, count

```ts
const db = new KVStore();
db.set('a', '10');
db.set('b', '10');
db.count('10');  // 2
db.set('a', '20');
db.count('10');  // 1
db.delete('b');  // true
db.get('b');     // undefined
```

- Keys and values are strings.
- `set(key, value)` inserts or overwrites. `get(key)` returns the value or `undefined`.
- `delete(key)` returns `true` if the key existed.
- `count(value)` returns how many keys currently hold exactly that value (0 if none).

## L2 · Nested transactions

- `begin()` opens a transaction. Transactions can be nested to any depth. `depth` returns how many are open.
- `rollback()` undoes every change made since the **innermost** open `begin()` and closes it.
- `commit()` closes the **innermost** transaction and keeps its changes. If there's an outer transaction, the changes now belong to it, so rolling back the outer one later undoes them too. Committing the outermost transaction makes the changes permanent.
- `rollback()` and `commit()` with no open transaction throw `TransactionError`.
- Reads (`get`, `count`) always see the latest state, including uncommitted changes.
- Deletes inside a transaction are undone by rollback like any other change.

## L3 · O(1) count and snapshot reads

- `count(value)` must be **O(1)**, including right after a rollback. Don't scan all keys. A test runs 50,000 counts on a store with 50,000 keys.
- `snapshot(): ReadSnapshot` returns a read-only view frozen at that moment:
  - `snap.get(key)` returns what `db.get(key)` returned when the snapshot was taken, no matter what happens afterwards (sets, deletes, new keys, commits or rollbacks).
  - A snapshot taken inside a transaction includes that transaction's uncommitted changes, and keeps them even if the transaction is rolled back later.
  - `snap.release()` tells the store the snapshot is no longer needed. After that, `snap.get` throws an `Error` whose message contains `released`.
  - Taking a snapshot must not copy the whole store. Only keys that change afterwards should cost extra memory.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
