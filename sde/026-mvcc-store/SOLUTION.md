# 026 · MVCC key-value store: Solution and analysis

## Why interviewers ask this

- **It's how real databases work.** Postgres keeps old row versions in the table and cleans them with `VACUUM`. MySQL InnoDB rebuilds old versions from undo logs. CockroachDB, TiKV and FoundationDB store `key@timestamp`. "Explain how two transactions can run at the same time without locking" is a standard senior question, and building a small MVCC store proves you understand the answer.
- **It tests precise reasoning about time.** Which version does a reader see? When is a write a conflict? Which versions are safe to delete? Each answer comes from one clear rule, and interviewers watch whether you can state it.
- **It connects to everyday bugs.** Lost updates (two requests both read a balance of 100, both write their own result) are a common production bug. First-committer-wins is one standard fix.

**At SDE-2 level, they expect you to:** implement L1 and L2 cleanly in about 30 minutes, explain snapshot isolation and why it still allows write skew, and describe garbage collection and why long transactions hurt it.

## The key idea

**Never overwrite. Append a new version, and let readers pick the version that matches their snapshot.**

```
 key "a":  [v1:'x'] → [v3:'y'] → [v5:⊘ tombstone] → [v8:'z']

 reader with snapshot 4 → newest version <= 4 → v3 → 'y'
 reader with snapshot 6 → v5 → tombstone → undefined
 reader with snapshot 9 → v8 → 'z'
```

The per-key list is sorted by version because versions only grow, so "newest version <= snapshot" is a binary search.

**Transactions buffer their writes and check for conflicts at commit:**

```
 version:   10            11              12
 T1 begin (snap 10) ──── put(a) ──── commit ✓ (a@11)
 T2 begin (snap 10) ──── put(a) ──────────────── commit ✗  a's latest (11) > T2's snapshot (10)
```

The rule is "if anything I'm about to write was changed by someone else after my snapshot, I lose". That's **first committer wins**, and it prevents lost updates. Postgres's `REPEATABLE READ` level rejects the second writer in a similar way ("could not serialize access due to concurrent update").

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | versions, read at version, tombstones | `Map<key, VersionedValue[]>` sorted by version. A delete is a version whose value is `undefined`. Binary search to read. |
| L2 | transactions, conflicts | Snapshot = the version at `begin`. Writes are buffered in a map. Commit checks each written key's latest version against the snapshot, then writes everything at one new version. |
| L3 | garbage collection | Horizon = oldest active snapshot. Per key, keep the newest version at or below the horizon plus everything newer. |

### Why one version for the whole commit?

If `a` were written at version 11 and `b` at version 12, a reader with snapshot 11 would see half of the transaction. Giving every write of one commit the same version makes the commit **atomic** to readers: they see all of it or none of it.

### What snapshot isolation does *not* prevent: write skew

Two doctors are on call. Rule: at least one must stay on call. T1 reads both, sees two on call, and takes doctor A off. T2 reads both at the same snapshot, sees two, and takes doctor B off. They wrote **different keys**, so there's no conflict, and both commit. Now nobody is on call. Preventing this needs **serializable** isolation: track what each transaction *read*, as Postgres's `SERIALIZABLE` level does (SSI), or lock the rows you read (`SELECT ... FOR UPDATE`). Mention this in the interview: it's the most common follow-up.

### Why the horizon is the oldest *active* snapshot

A version can be deleted only if no current or future reader can ever pick it. New transactions start at `currentVersion`, so they only need the newest versions. The oldest active transaction is the one that might need old data. This is why a forgotten open transaction in Postgres stops `VACUUM` from cleaning anything newer, and tables bloat. Production systems alert on long-running transactions for exactly this reason.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private commitTx(snapshotVersion: number, writes: Map<string, string | undefined>): number {
  if (writes.size === 0) return snapshotVersion;          // read-only: nothing to do
  for (const key of writes.keys()) {
    if (this.latestVersion(key) > snapshotVersion) {
      throw new WriteConflictError(`"${key}" was changed after version ${snapshotVersion}`);
    }
  }
  const v = ++this.version;                                 // one version for the whole commit
  for (const [key, value] of writes) this.listFor(key).push({ version: v, value });
  return v;
}

gc(): number {
  let h = this.version;
  for (const tx of this.active) h = Math.min(h, tx.snapshotVersion);
  let removed = 0;
  for (const [key, list] of this.versions) {
    let keepFrom = -1;
    for (let i = 0; i < list.length && list[i]!.version <= h; i++) keepFrom = i;
    if (keepFrom === -1) continue;
    const cut = list[keepFrom]!.value === undefined ? keepFrom + 1 : keepFrom; // drop a tombstone too
    if (cut === 0) continue;
    removed += cut;
    const rest = list.slice(cut);
    if (rest.length === 0) this.versions.delete(key); else this.versions.set(key, rest);
  }
  this.horizon = Math.max(this.horizon, h);
  return removed;
}
```

Plain `put` and `delete` reuse `commitTx` with `snapshotVersion = currentVersion`, so they can never conflict and the code path is shared.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `put`, `delete` | O(1) amortised | Append to the key's list. |
| `get(key, v)` | O(log versions of key) | Binary search. |
| `tx.get` | O(1) for own writes, else as `get` | |
| `tx.commit` | O(keys written) | |
| `gc` | O(total versions + active transactions) | Production systems do this incrementally, page by page. |
| Space | O(total versions kept) | |

## Common mistakes

1. **Reading the latest value inside a transaction** instead of the snapshot value. Then a transaction sees other commits halfway through, which is not snapshot isolation.
2. **Giving each write in a commit its own version.** Readers can then see half a transaction.
3. **Checking conflicts against the transaction's reads** instead of its writes. That's a different (stricter) protocol and rejects many valid transactions.
4. **Applying some writes before finding a conflict** on a later key. Check every key first, then write.
5. **Deleting the version a reader needs** during GC: removing everything except the latest, while an old transaction is still open.
6. **Forgetting to remove finished transactions from the active set.** The horizon then never moves and GC never collects anything.
7. **Treating a tombstone as "key missing" in conflict checks.** A delete is a write and must conflict with a concurrent write to the same key.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| versions start at 1 and increase | The global counter. |
| read at an older version | Binary search picks the newest version at or below the target. |
| tombstones | A delete hides the value for new reads but not for old ones. |
| out-of-range version | Input validation with `RangeError`. |
| transaction reads its snapshot | Mistake 1. |
| own writes and deletes are visible only inside | Buffering. |
| one version for the whole commit | Mistake 2. |
| first committer wins, nothing applied | Conflict detection and mistake 4. |
| plain put conflicts, different keys don't | The rule is per key, and non-transactional writes count. |
| finished transactions can't be used | Status handling. |
| read-only commit | Doesn't waste a version. |
| GC keeps latest only | Basic GC with no readers. |
| GC removes deleted keys | Tombstone clean-up. |
| GC keeps what the oldest reader needs | Mistake 5, and mistake 6 (GC works after the reader commits). |
| reading below the horizon throws | Callers learn their data is gone instead of getting wrong answers. |

## How to test

```bash
cd practice/sde
npm test -- 026
npx vitest 026                  # watch mode
npx vitest run 026 -t "L2"      # one level
npm run test:solution -- 026
```

## Follow-up questions to expect

- **"How do you prevent write skew?"** Serializable snapshot isolation: also record each transaction's read set, and abort if another transaction that committed during its lifetime wrote something it read. Or take locks on rows you read (`SELECT ... FOR UPDATE`). Or turn the invariant into a single-row write that conflicts (a counter row).
- **"How does this work across many machines?"** You need a version (timestamp) that orders commits across nodes. Spanner uses TrueTime with bounded clock uncertainty, CockroachDB uses hybrid logical clocks, TiDB uses a central timestamp oracle. The conflict check becomes part of a distributed commit protocol.
- **"Optimistic vs. pessimistic concurrency?"** This is optimistic: work freely, check at commit, retry on conflict. It's great when conflicts are rare. With a hot key (one popular product's stock count) most transactions abort and retry, and locking or a queue does better.
- **"Postgres vs. MySQL MVCC?"** Postgres stores full new row versions in the table and needs `VACUUM`. InnoDB updates the row in place and keeps undo records to rebuild old versions, and a purge thread cleans undo. Both suffer when a transaction stays open for hours.
- **"What does the client do on `WriteConflictError`?"** Retry the whole transaction from `begin`, with a limit and backoff (question 012). The application code must be safe to run again, so no side effects like sending an email inside the transaction.
