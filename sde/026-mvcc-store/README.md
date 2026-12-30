# 026 · MVCC key-value store

**Topic:** multi-version concurrency control, snapshot isolation, optimistic transactions · **Asked at:** database and infra teams (CockroachDB, TiDB/PingCAP, Snowflake, Confluent, Google)

Build a key-value store that keeps **every version** of every key, so readers see a consistent snapshot while writers keep going. This is how Postgres, MySQL InnoDB, CockroachDB and many other databases let reads and writes run without blocking each other. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 026          # your code
npm run test:solution -- 026   # the reference solution
```

---

## L1 · Versioned writes, read at a version

```ts
const db = new MVCCStore();
db.put('a', 'v1');   // returns 1
db.put('b', 'x');    // returns 2
db.put('a', 'v3');   // returns 3
db.get('a');         // 'v3'   (latest)
db.get('a', 2);      // 'v1'   (as of version 2)
db.delete('a');      // returns 4, writes a tombstone
db.get('a');         // undefined
db.get('a', 3);      // 'v3'
```

- The store has one global version counter, starting at 0. `currentVersion` returns it.
- `put(key, value)` and `delete(key)` each create the next version and return it. `delete` always writes a tombstone version, even if the key doesn't exist.
- `get(key, atVersion = currentVersion)` returns the value of the newest version of `key` that is `<= atVersion`, or `undefined` if there is none or it's a tombstone.
- `atVersion` must be an integer from `0` to `currentVersion`, otherwise throw a `RangeError`.
- `history(key)` returns `{ version, value }[]`, oldest first, with `value: undefined` for deletes. An unknown key gives `[]`. Return a copy.

## L2 · Transactions with snapshot reads, first committer wins

- `begin(): Transaction`. The transaction's `snapshotVersion` is `currentVersion` at the moment it began.
- `tx.get(key)` returns the transaction's own uncommitted write if there is one (`undefined` after `tx.delete`). Otherwise it reads the store **as of `snapshotVersion`**: later commits are invisible.
- `tx.put` and `tx.delete` are buffered. Nobody else sees them until commit.
- `tx.commit()`:
  - If any key the transaction wrote has a committed version **newer than `snapshotVersion`** (from another transaction or a plain `put`/`delete`), throw `WriteConflictError`. Nothing is applied and the transaction becomes `'aborted'`.
  - Otherwise all writes are applied at **one** new version, which is returned. Status becomes `'committed'`.
  - A transaction with no writes returns its `snapshotVersion` and creates no new version.
- `tx.rollback()` discards the writes. Status becomes `'aborted'`.
- `tx.status` is `'active' | 'committed' | 'aborted'`. Any method on a finished transaction throws an `Error` whose message contains `not active`.
- Transactions that write different keys never conflict, even if they read each other's keys.

## L3 · Garbage collection

Old versions pile up forever unless you remove the ones nobody can read anymore.

- `gc(): number` removes version records and returns how many it removed.
- The **horizon** is the smallest `snapshotVersion` of all active transactions, or `currentVersion` if none is active.
- For each key, keep the newest version `<= horizon` and everything newer. Remove everything older. If that kept version is a tombstone, remove it too (reading "nothing" and reading a tombstone both give `undefined`). A key with no versions left disappears from `history`.
- After `gc()`, `get(key, v)` with `v` below the horizon throws a `RangeError` whose message contains `garbage collected`.
- Active transactions must still read correctly after `gc()`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
