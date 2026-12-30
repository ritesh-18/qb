# 025 · KV store with nested transactions: Solution and analysis

## Why interviewers ask this

- **It's a famous practical round.** "Build an in-memory database with `SET`, `GET`, `COUNT`, `BEGIN`, `ROLLBACK`, `COMMIT`" is asked at fintech and infra companies because it looks easy and has several traps: nested rollback, counts that must be undone too, and commit semantics.
- **It tests the undo log, a real database idea.** Databases record enough information to reverse a change (InnoDB's undo logs, Postgres keeping old row versions). This question is a small version of that.
- **It tests whether you keep derived data consistent.** `count(value)` is an index over the data. Every write *and every rollback* must update it, or it drifts.

**At SDE-2 level, they expect you to:** get L1 and L2 working with clean commit and rollback semantics in about 25 minutes, make `count` O(1) without breaking rollback, and explain the memory trade-off of your transaction design.

## The key idea

**Record the old value the first time a transaction touches a key.** Writes go straight to the main map, and the transaction keeps a small "undo" map:

```
 db: { a: '1' }
 BEGIN                     txs: [ {} ]
 SET a 2                   txs: [ {a: '1'} ]          db: { a: '2' }
 SET a 3                   txs: [ {a: '1'} ]          (already recorded, keep '1')
 SET b x                   txs: [ {a: '1', b: undefined} ]
 ROLLBACK                  restore a='1', delete b    db: { a: '1' }
```

- **Rollback** pops the top undo map and restores each key.
- **Commit** pops the top undo map and merges it into the parent: for each key, if the parent hasn't recorded that key yet, copy the entry. The parent needs the value from *before the parent started*, so if it already has one, keep the parent's.
- **Count** is a second map `value → number of keys`. Keep it in sync inside one low-level `apply(key, value)` function that every write and every rollback goes through.

The other common design is a **stack of overlay maps** (each transaction holds its own writes; reads check from the top down). It makes rollback O(1) (just pop), but reads get slower as nesting grows, deletes need tombstone markers, and `count` is hard to keep right. The undo log keeps reads O(1) and makes rollback cost proportional to what changed, which is what real databases optimise for: commits are far more common than rollbacks.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | set, get, delete, count | `Map<key, value>`. `count` can scan here. |
| L2 | nested begin, rollback, commit | Stack of undo maps. Record the old value on first touch. Commit merges into the parent without overwriting the parent's entries. |
| L3 | O(1) count, snapshots | `Map<value, count>` updated in one `apply()` function. Snapshots are copy-on-write: they save a key's old value only when it changes. |

### How do the copy-on-write snapshots work?

A snapshot starts empty. When any key is about to change, the store tells every live snapshot: "here's the old value of this key, save it if you haven't already". Reading from a snapshot checks its saved values first, then falls back to the live store (which is unchanged for that key).

```
 db: {a:1, b:2}     snap.saved: {}
 SET a 100          snap.saved: {a:1}      db: {a:100, b:2}
 SET c 3            snap.saved: {a:1, c:undefined}
 snap.get('a') → 1 (saved)   snap.get('b') → 2 (live)   snap.get('c') → undefined (saved)
```

Taking a snapshot is O(1), and its memory grows only with the number of keys changed afterwards. The cost: every write is O(number of live snapshots). That's why `release()` matters, and why databases worry about long-running transactions. Postgres can't clean up old row versions while an old snapshot is still open, which leads to table bloat.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private write(key: string, value: string | undefined): void {
  const tx = this.txs[this.txs.length - 1];
  if (tx && !tx.has(key)) tx.set(key, this.data.get(key));   // record the old value once
  this.apply(key, value);
}

rollback(): void {
  const tx = this.txs.pop();
  if (!tx) throw new TransactionError();
  for (const [key, old] of tx) this.apply(key, old);
}

commit(): void {
  const tx = this.txs.pop();
  if (!tx) throw new TransactionError();
  const parent = this.txs[this.txs.length - 1];
  if (!parent) return;
  for (const [key, old] of tx) if (!parent.has(key)) parent.set(key, old);
}

/** The only place that changes data: keeps counts and snapshots in sync. */
private apply(key: string, value: string | undefined): void {
  const old = this.data.get(key);
  if (old === value) return;
  for (const s of this.snapshots) if (!s.saved.has(key)) s.saved.set(key, old);
  if (old !== undefined) decrement(this.counts, old);
  if (value === undefined) this.data.delete(key);
  else { this.data.set(key, value); increment(this.counts, value); }
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `get`, `count` | O(1) | |
| `set`, `delete` | O(1 + live snapshots) | |
| `begin` | O(1) | |
| `rollback` | O(keys changed in that transaction) | |
| `commit` | O(keys changed in that transaction) | The merge. Outermost commit is O(1). |
| `snapshot` | O(1) | |
| Space | O(keys + changed keys per open transaction + changed keys per live snapshot) | |

## Common mistakes

1. **Recording the old value on every write** instead of the first. A transaction that sets `a` to 2 then 3 would roll back to 2, not the original.
2. **Overwriting the parent's undo entry on commit.** Then rolling back the outer transaction restores the inner transaction's starting value, not the outer one's.
3. **Forgetting deletes in the undo log**, or recording "missing" the same way as "empty string". Use `undefined` (or a special marker) for "the key didn't exist".
4. **Updating `count` on `set` but not on rollback.** After a rollback, counts drift. One `apply()` function avoids this.
5. **Double-counting when setting the same value again.** `set('a','10')` twice must leave the count at 1.
6. **Copying the entire map on `begin` or `snapshot`.** Correct, but O(n) per call. Interviewers ask "what if the store has 10 million keys?"
7. **Making `commit` commit everything** without saying so. Some versions of this problem want that. Ask which one the interviewer means, then implement it consistently.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| count follows overwrites and deletes | Mistake 5, and counts drop to zero correctly. |
| rollback undoes multiple changes to one key | Mistake 1. |
| rollback only undoes the innermost | Nesting works. |
| commit merges into the outer transaction | Mistake 2: the outer rollback must restore the very first value. |
| errors with no transaction | `TransactionError`, not a crash. |
| rolled-back delete brings the key back | Mistake 3. |
| count through nested rollbacks | Mistake 4. |
| 50k counts quickly | Count really is O(1). |
| snapshot ignores later writes and new keys | Copy-on-write saves "didn't exist" too. |
| snapshot keeps its view after rollback | Rollbacks are writes as far as snapshots are concerned. |
| independent snapshots, release | Each snapshot has its own saved values, and release is enforced. |

## How to test

```bash
cd practice/sde
npm test -- 025
npx vitest 025                  # watch mode
npx vitest run 025 -t "L2"      # one level
npm run test:solution -- 025
```

## Follow-up questions to expect

- **"Now make it durable."** Write every change to an append-only log before applying it (question 027, write-ahead log). On restart, replay the log. Commits become the moment you `fsync` the log.
- **"Several clients run transactions at the same time."** One global stack of transactions no longer works. Each client needs its own transaction with its own writes and a snapshot of what it read. That's MVCC (question 026): keep multiple versions per key and detect conflicts at commit.
- **"Why not just copy the map on BEGIN?"** It's the simplest correct design and fine for small stores. It costs O(n) memory and time per `BEGIN`. The undo log costs only what you change. Say both, and pick based on data size.
- **"How does Redis do transactions?"** `MULTI`/`EXEC` queues commands and runs them all at once without interleaving, but there's no rollback if one fails. `WATCH` gives optimistic concurrency: `EXEC` fails if a watched key changed. That's very different from this nested undo model.
- **"Add `COUNT` with a prefix, or a range."** A hash map can't do ranges. Use a sorted structure (skip list, question 030, or a B-tree) for the keys, and a sorted index for values if needed.
