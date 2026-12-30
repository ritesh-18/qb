# 043 · Database migration runner

**Topic:** databases, deployment safety, concurrency · **Asked at:** platform and backend teams at Swiggy, Atlassian, Freshworks, Stripe, and anywhere that runs Flyway, Liquibase, Knex or Prisma migrations in CI/CD

Build the tool that brings a database schema up to date: it knows the list of migrations in your code, reads which ones the database has already applied, and runs the rest in order. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 043                # your code
npm run test:solution -- 043   # the reference solution
```

The runner talks to the database only through the `Database` interface in `src/index.ts`. The tests pass an in-memory fake that records every call, so you never need a real database.

---

## L1 · Apply pending migrations in order

```ts
const runner = new MigrationRunner(db, [
  { version: 2, name: 'add_email', up: 'ALTER TABLE users ADD email', down: 'ALTER TABLE users DROP email' },
  { version: 1, name: 'create_users', up: 'CREATE TABLE users', down: 'DROP TABLE users' },
]);
await runner.migrate();   // [1, 2]  (versions applied, in order)
await runner.migrate();   // []      (nothing left to do)
await runner.status();    // { applied: [1, 2], pending: [] }
```

- `new MigrationRunner(db, migrations, { now? })`. Migrations can be given in any order; they always run in ascending `version` order. Two migrations with the same version throw an `Error` containing `duplicate` from the constructor.
- `migrate()` reads `db.getApplied()`, runs `db.exec(m.up)` for each pending migration, then calls `db.recordApplied({ version, name, checksum, appliedAt })`. It resolves to the versions it applied.
- `checksum(sql)` returns the SHA-256 hex digest of a string (use `node:crypto`). Record `checksum(m.up)`.
- `appliedAt` comes from the injected `now()` (default `Date.now`).
- `status()` resolves to `{ applied, pending }`, both sorted ascending.

## L2 · Rollback and history checks

- `rollback(steps = 1)` undoes the last `steps` applied migrations, **newest first**: `db.exec(m.down)` then `db.removeApplied(version)`. It resolves to the versions rolled back. If fewer are applied than asked for, roll back what there is. `steps` below 1 or not an integer rejects with a `RangeError`.
- If any migration in the rollback set has no `down`, reject with an `Error` containing `irreversible` **before running anything**.
- Before applying anything, `migrate()` checks the history in the database against the code:
  - An applied version that no longer exists in the code: reject with an `Error` containing `unknown`.
  - An applied migration whose current `up` has a different checksum: reject with `ChecksumMismatchError` (its `version` property says which).
  - A pending migration with a **lower** version than the highest applied one: reject with an `Error` containing `out of order`.

## L3 · Locking, dry runs, transactions

- **Lock:** `migrate()` and `rollback()` first call `db.tryLock()`. If it resolves `false`, reject with `LockError` and do nothing else. Always call `db.unlock()` when finished, even after a failure.
- **Transaction per migration:** for each migration, call `beginTransaction()`, then `exec` and `recordApplied` (or `removeApplied` for a rollback), then `commit()`. The exact call order for two migrations is `begin, exec, record, commit, begin, exec, record, commit`.
- **Halt on failure:** if a step throws, call `rollback()` on the transaction, stop, and reject with `MigrationError` (with `version`, the original error as `cause`, and the migration name in the message). Migrations that finished earlier stay applied.
- **Dry run:** `migrate({ dryRun: true })` and `rollback(n, { dryRun: true })` run the same validation and resolve to the versions that *would* run, without taking the lock, opening transactions or executing anything.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
