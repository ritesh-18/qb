# 043 · Database migration runner: Solution and analysis

## Why interviewers ask this

- **Schema changes are one of the most common causes of outages.** A migration that runs twice, runs half-way, or runs on two servers at once can corrupt data or take a service down. Interviewers want to see that you think about these failure modes, not only the happy path.
- **It combines several backend ideas in a small space:** ordering, idempotency (running twice is safe), integrity checks with hashes, distributed locking, and transactions.
- **Every backend engineer uses one.** Flyway, Liquibase, Rails/ActiveRecord migrations, Knex, Prisma Migrate, golang-migrate and Alembic all follow this design. Knowing how they work tells you why your deploy pipeline does what it does, and what to do when it gets stuck.

**At SDE-2 level, they expect you to:** write L1 quickly, explain why the history table and checksums exist, and handle the "two pods start at once" and "migration fails halfway" scenarios without being prompted.

## The key idea

The database keeps a **history table** (Flyway calls it `flyway_schema_history`, Knex calls it `knex_migrations`). The runner compares the code with that table:

```
code:     1 ── 2 ── 3 ── 4
history:  1 ── 2                (with a checksum of each file as applied)
                    └── pending: 3, 4  → run in order, record each one
```

Three checks make that comparison trustworthy:

```
history row 1: checksum a1f3...    code file 1 now hashes to a1f3...  ✓ unchanged
history row 2: checksum 9bc0...    code file 2 now hashes to 77de...  ✗ someone edited an applied migration
history row 7: no file 7 in code                                     ✗ unknown (wrong branch? deleted file?)
pending 5 while history has 6                                        ✗ out of order (merged late)
```

Then each migration runs inside its own transaction together with its history row. Either both the schema change and the "applied" record happen, or neither does.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | apply pending in order, record history | Sort by version once in the constructor. Pending = code minus history. Idempotent by construction. |
| L2 | rollback N, checksums, unknown and out-of-order checks | Validate **everything** before changing anything. Rollback goes newest first. |
| L3 | lock, dry run, transaction per migration | `withLock` and `inTransaction` helpers with `try/finally`, so the lock and transaction always end correctly. |

### Why validate before running anything?

If rollback discovered half-way through that migration 2 has no `down`, you'd be left with migration 3 undone and 2 still applied, which is a state nobody planned for. Checking the whole plan first means a failure leaves the database exactly as it was.

### Why checksums?

Once a migration has run in production, editing its file doesn't change production. It only changes fresh environments. Now staging and production have different schemas while the history table says they're the same. The checksum catches this the next time anyone runs `migrate`. The fix is to write a new migration rather than edit an old one.

### Why reject out-of-order migrations?

Two branches each add a migration: 5 on one, 6 on the other. Branch 6 merges and deploys first. When 5 arrives, it's "pending" but older than what's applied. It may assume a schema that 6 changed. Flyway rejects this by default (`outOfOrder=false`). Some teams allow it after review. Either way it should be a conscious decision.

### Why a lock?

In Kubernetes, a deploy often starts several pods, and each may run migrations on startup. Without a lock, two of them read "pending: 3", and both run `CREATE TABLE orders`. Postgres runners usually take an **advisory lock** (`pg_try_advisory_lock`), and MySQL runners use `GET_LOCK`. Others insert a row into a lock table. A runner that can't get the lock fails fast (as here) or waits, then re-reads the history once it has the lock.

### Why one transaction per migration, not one for all?

One giant transaction means that if migration 9 of 10 fails, all ten are undone, and a long transaction holds locks on many tables. Per-migration transactions keep the finished work and give a clear point to resume from. One caveat to mention: **MySQL can't roll back DDL** (`CREATE`, `ALTER`). Postgres can, for most statements. Some operations, like `CREATE INDEX CONCURRENTLY`, can't run inside a transaction at all, so real tools let a migration opt out.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
async migrate(options: RunOptions = {}): Promise<number[]> {
  if (options.dryRun) return (await this.pendingAfterValidation()).map((m) => m.version);
  return this.withLock(async () => {
    const pending = await this.pendingAfterValidation(); // read history only after locking
    const done: number[] = [];
    for (const m of pending) {
      await this.inTransaction(m, async () => {
        await this.db.exec(m.up);
        await this.db.recordApplied({ version: m.version, name: m.name, checksum: checksum(m.up), appliedAt: this.now() });
      });
      done.push(m.version);
    }
    return done;
  });
}

private async pendingAfterValidation(): Promise<Migration[]> {
  const applied = await this.db.getApplied();
  const appliedSet = new Set<number>();
  let maxApplied = -Infinity;
  for (const r of applied) {
    const m = this.byVersion.get(r.version);
    if (!m) throw new Error(`applied migration ${r.version} is unknown to this codebase`);
    if (checksum(m.up) !== r.checksum) throw new ChecksumMismatchError(r.version);
    appliedSet.add(r.version);
    maxApplied = Math.max(maxApplied, r.version);
  }
  const pending = this.migrations.filter((m) => !appliedSet.has(m.version));
  const early = pending.find((m) => m.version < maxApplied);
  if (early) throw new Error(`migration ${early.version} is out of order: ${maxApplied} is already applied`);
  return pending;
}

private async withLock<T>(fn: () => Promise<T>): Promise<T> {
  if (!(await this.db.tryLock())) throw new LockError();
  try { return await fn(); } finally { await this.db.unlock(); }
}

private async inTransaction(m: Migration, fn: () => Promise<void>): Promise<void> {
  await this.db.beginTransaction();
  try { await fn(); await this.db.commit(); }
  catch (err) { await this.db.rollback(); throw new MigrationError(m.version, m.name, err); }
}
```

Note that the history is read **after** the lock is taken. If you read it first, two runners could both see "3 is pending", then one waits for the lock and runs 3 a second time.

## Complexity

With n migrations in code and a applied rows:

| Operation | Time | Notes |
| --- | --- | --- |
| constructor | O(n log n) | Sorting once. |
| `migrate` | O(n + a) plus the SQL | Hashing each applied file is linear in its size. |
| `rollback(k)` | O(a log a + k) | Sorting the history newest first. |
| `status` | O(n + a log a) | |
| Space | O(n + a) | |

The SQL itself dominates in practice. A migration that rewrites a large table can take minutes.

## Common mistakes

1. **Reading the history before taking the lock.** Two runners decide the same migration is pending.
2. **Not releasing the lock on failure.** Every later deploy then fails with "lock held" until someone clears it by hand. Use `finally`.
3. **Recording the history row outside the migration's transaction.** A crash between the two leaves the schema changed but not recorded, and the next run tries to apply it again.
4. **Sorting versions as strings.** `'10' < '9'` is true for strings. Use numbers, or zero-padded timestamps like `20240115093000`.
5. **Rolling back oldest first.** Later migrations often depend on earlier ones (dropping `users` before dropping the `email` column on it fails).
6. **Validating lazily**, so the run fails half-way with a partly applied plan.
7. **Editing a migration that has already shipped** instead of adding a new one. The checksum exists to catch this.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| applies in version order | Input order must not matter. |
| records checksum and time | The history row format, and the injected clock. The SHA-256 of `abc` is a known test vector. |
| idempotent second run | Running migrate on every deploy must be safe. |
| status | Applied and pending lists. |
| duplicate versions | Two developers picked the same number. |
| rollback N, newest first | Order of `down` execution. |
| default step and over-asking | Edge cases of `rollback`. |
| irreversible migration | Validation happens before any `down` runs. |
| edited migration | Checksum mismatch, and that no new migration runs afterwards. |
| unknown and out-of-order history | Both integrity checks. |
| transaction call order | Exactly one transaction per migration, history row inside it. |
| halts on failure | Earlier work kept, failed one rolled back, later ones skipped (mistake 3). |
| dry run | Zero calls to the database's write methods. |
| concurrent runs | Only one gets the lock, and each migration runs once (mistake 1). |
| lock released after failure | Mistake 2. |
| lock already held | Fail fast for both migrate and rollback. |

## How to test

```bash
cd practice/sde
npm test -- 043
npx vitest 043                  # watch mode
npx vitest run 043 -t "L2"      # one level
npm run test:solution -- 043
```

## Follow-up questions to expect

- **"How do you rename a column without downtime?"** Use expand and contract. Add the new column, deploy code that writes to both, backfill, switch reads to the new column, stop writing the old one, and finally drop it in a later migration. Each step is backward compatible with the code running alongside it during a rolling deploy.
- **"A migration needs to update 50 million rows."** Don't do it in one transaction inside the deploy. It holds locks and bloats the write-ahead log. Batch it (for example 10,000 rows at a time) in a background job, and keep the schema migration itself fast.
- **"Should the app run migrations at startup, or should CI?"** A separate job (a CI step or a Kubernetes Job before the rollout) is usually safer: one runner, clear logs, and the deploy stops if it fails. Running at startup is simpler but couples every pod's boot to the migration.
- **"What happens if the runner crashes while holding the lock?"** Postgres advisory locks are tied to the session, so they're released when the connection dies. A lock *row* in a table is not, so it needs an expiry time or a manual "repair" command (Flyway and Liquibase both have one).
- **"Is `down` actually used in production?"** Often not. Many teams roll forward with a new fix migration, because `down` scripts are rarely tested and dropping a column loses data. `down` is most useful in development and for undoing a deploy that hasn't written new data yet.
- **"How do you handle a long `CREATE INDEX` on a busy table?"** In Postgres use `CREATE INDEX CONCURRENTLY`, which doesn't block writes but can't run in a transaction, so the migration must opt out of the transaction wrapper.
