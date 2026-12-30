import { describe, it, expect } from 'vitest';
import {
  MigrationRunner,
  ChecksumMismatchError,
  LockError,
  MigrationError,
  checksum,
  type AppliedRecord,
  type Database,
  type Migration,
} from '../src/index';

/** In-memory database with real transaction semantics: writes inside a transaction are buffered. */
class FakeDb implements Database {
  executed: string[] = [];
  applied = new Map<number, AppliedRecord>();
  calls: string[] = [];
  locked = false;
  failOn?: string;
  private tx: { executed: string[]; applied: Map<number, AppliedRecord> } | null = null;

  async exec(sql: string) {
    this.calls.push('exec');
    if (this.failOn && sql.includes(this.failOn)) throw new Error(`syntax error near ${this.failOn}`);
    (this.tx ? this.tx.executed : this.executed).push(sql);
  }
  async getApplied() {
    return [...(this.tx ? this.tx.applied : this.applied).values()];
  }
  async recordApplied(r: AppliedRecord) {
    this.calls.push('record');
    (this.tx ? this.tx.applied : this.applied).set(r.version, r);
  }
  async removeApplied(version: number) {
    this.calls.push('remove');
    (this.tx ? this.tx.applied : this.applied).delete(version);
  }
  async beginTransaction() {
    this.calls.push('begin');
    this.tx = { executed: [...this.executed], applied: new Map(this.applied) };
  }
  async commit() {
    this.calls.push('commit');
    if (this.tx) ({ executed: this.executed, applied: this.applied } = this.tx);
    this.tx = null;
  }
  async rollback() {
    this.calls.push('rollback');
    this.tx = null;
  }
  async tryLock() {
    if (this.locked) return false;
    this.locked = true;
    return true;
  }
  async unlock() {
    this.locked = false;
  }
}

const m1: Migration = { version: 1, name: 'create_users', up: 'CREATE TABLE users', down: 'DROP TABLE users' };
const m2: Migration = { version: 2, name: 'add_email', up: 'ALTER TABLE users ADD email', down: 'ALTER TABLE users DROP email' };
const m3: Migration = { version: 3, name: 'create_orders', up: 'CREATE TABLE orders', down: 'DROP TABLE orders' };

describe('L1 · apply pending migrations', () => {
  it('applies all migrations in version order, whatever order they were given in', async () => {
    const db = new FakeDb();
    const runner = new MigrationRunner(db, [m3, m1, m2]);
    expect(await runner.migrate()).toEqual([1, 2, 3]);
    expect(db.executed).toEqual(['CREATE TABLE users', 'ALTER TABLE users ADD email', 'CREATE TABLE orders']);
  });

  it('records each applied migration with checksum and time', async () => {
    const db = new FakeDb();
    await new MigrationRunner(db, [m1], { now: () => 1234 }).migrate();
    expect(db.applied.get(1)).toEqual({
      version: 1,
      name: 'create_users',
      checksum: checksum('CREATE TABLE users'),
      appliedAt: 1234,
    });
    expect(checksum('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('is idempotent: a second run applies nothing new', async () => {
    const db = new FakeDb();
    await new MigrationRunner(db, [m1, m2]).migrate();
    expect(await new MigrationRunner(db, [m1, m2, m3]).migrate()).toEqual([3]);
    expect(await new MigrationRunner(db, [m1, m2, m3]).migrate()).toEqual([]);
    expect(db.executed).toHaveLength(3);
  });

  it('status lists applied and pending versions', async () => {
    const db = new FakeDb();
    await new MigrationRunner(db, [m1]).migrate();
    expect(await new MigrationRunner(db, [m1, m2, m3]).status()).toEqual({ applied: [1], pending: [2, 3] });
  });

  it('rejects duplicate versions', () => {
    expect(() => new MigrationRunner(new FakeDb(), [m1, { ...m2, version: 1 }])).toThrow(/duplicate/);
  });
});

describe('L2 · rollback and checksums', () => {
  it('rolls back the last N migrations, newest first', async () => {
    const db = new FakeDb();
    const runner = new MigrationRunner(db, [m1, m2, m3]);
    await runner.migrate();
    expect(await runner.rollback(2)).toEqual([3, 2]);
    expect(db.executed.slice(-2)).toEqual(['DROP TABLE orders', 'ALTER TABLE users DROP email']);
    expect(await runner.status()).toEqual({ applied: [1], pending: [2, 3] });
  });

  it('rollback defaults to one step and stops when nothing is left', async () => {
    const db = new FakeDb();
    const runner = new MigrationRunner(db, [m1, m2]);
    await runner.migrate();
    expect(await runner.rollback()).toEqual([2]);
    expect(await runner.rollback(10)).toEqual([1]);
    expect(await runner.rollback()).toEqual([]);
    await expect(runner.rollback(0)).rejects.toThrow(RangeError);
  });

  it('refuses to roll back an irreversible migration, before running anything', async () => {
    const db = new FakeDb();
    const noDown: Migration = { version: 2, name: 'backfill', up: 'UPDATE users SET x = 1' };
    const runner = new MigrationRunner(db, [m1, noDown, m3]);
    await runner.migrate();
    await expect(runner.rollback(2)).rejects.toThrow(/irreversible/);
    expect(db.executed).not.toContain('DROP TABLE orders');
    expect((await runner.status()).applied).toEqual([1, 2, 3]);
  });

  it('detects a migration that was edited after being applied', async () => {
    const db = new FakeDb();
    await new MigrationRunner(db, [m1, m2]).migrate();
    const edited = { ...m1, up: 'CREATE TABLE users (id int)' };
    const err = await new MigrationRunner(db, [edited, m2, m3]).migrate().catch((e) => e);
    expect(err).toBeInstanceOf(ChecksumMismatchError);
    expect(err.version).toBe(1);
    expect(db.executed).not.toContain('CREATE TABLE orders');
  });

  it('rejects history it does not know and out-of-order pending migrations', async () => {
    const db = new FakeDb();
    await new MigrationRunner(db, [m1, m3]).migrate();
    await expect(new MigrationRunner(db, [m1]).migrate()).rejects.toThrow(/unknown/);
    await expect(new MigrationRunner(db, [m1, m2, m3]).migrate()).rejects.toThrow(/out of order/);
  });
});

describe('L3 · locks, dry runs and transactions', () => {
  it('wraps each migration in its own transaction', async () => {
    const db = new FakeDb();
    await new MigrationRunner(db, [m1, m2]).migrate();
    expect(db.calls).toEqual(['begin', 'exec', 'record', 'commit', 'begin', 'exec', 'record', 'commit']);
  });

  it('halts on failure: earlier migrations stay, the failed one is rolled back, later ones do not run', async () => {
    const db = new FakeDb();
    db.failOn = 'ADD email';
    const err = await new MigrationRunner(db, [m1, m2, m3]).migrate().catch((e) => e);
    expect(err).toBeInstanceOf(MigrationError);
    expect(err.version).toBe(2);
    expect(err.message).toMatch(/add_email/);
    expect(db.calls).toContain('rollback');
    expect([...db.applied.keys()]).toEqual([1]);
    expect(db.executed).toEqual(['CREATE TABLE users']);
  });

  it('dry run returns the plan without touching the database', async () => {
    const db = new FakeDb();
    await new MigrationRunner(db, [m1]).migrate();
    db.calls = [];
    const runner = new MigrationRunner(db, [m1, m2, m3]);
    expect(await runner.migrate({ dryRun: true })).toEqual([2, 3]);
    expect(await runner.rollback(1, { dryRun: true })).toEqual([1]);
    expect(db.calls).toEqual([]);
    expect(db.executed).toEqual(['CREATE TABLE users']);
  });

  it('only one of two concurrent runs gets the lock', async () => {
    const db = new FakeDb();
    const results = await Promise.allSettled([
      new MigrationRunner(db, [m1, m2]).migrate(),
      new MigrationRunner(db, [m1, m2]).migrate(),
    ]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    expect(ok).toHaveLength(1);
    expect(failed[0]!.reason).toBeInstanceOf(LockError);
    expect(db.executed).toHaveLength(2);
  });

  it('releases the lock even when a migration fails', async () => {
    const db = new FakeDb();
    db.failOn = 'orders';
    await expect(new MigrationRunner(db, [m1, m3]).migrate()).rejects.toThrow(MigrationError);
    expect(db.locked).toBe(false);
    db.failOn = undefined;
    expect(await new MigrationRunner(db, [m1, m3]).migrate()).toEqual([3]);
  });

  it('fails fast when the lock is already held', async () => {
    const db = new FakeDb();
    db.locked = true;
    await expect(new MigrationRunner(db, [m1]).migrate()).rejects.toThrow(LockError);
    await expect(new MigrationRunner(db, [m1]).rollback()).rejects.toThrow(LockError);
    expect(db.executed).toEqual([]);
  });
});
