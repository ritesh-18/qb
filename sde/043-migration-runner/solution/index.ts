import { createHash } from 'node:crypto';

export interface Migration {
  version: number;
  name: string;
  up: string;
  down?: string;
}

export interface AppliedRecord {
  version: number;
  name: string;
  checksum: string;
  appliedAt: number;
}

/** What the runner needs from the database. Tests pass an in-memory fake. */
export interface Database {
  exec(sql: string): Promise<void>;
  getApplied(): Promise<AppliedRecord[]>;
  recordApplied(record: AppliedRecord): Promise<void>;
  removeApplied(version: number): Promise<void>;
  // L3
  beginTransaction(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  tryLock(): Promise<boolean>;
  unlock(): Promise<void>;
}

export interface RunnerOptions {
  now?: () => number;
}

export interface RunOptions {
  dryRun?: boolean; // L3
}

export class ChecksumMismatchError extends Error {
  constructor(readonly version: number) {
    super(`checksum mismatch for migration ${version}: the file changed after it was applied`);
    this.name = 'ChecksumMismatchError';
  }
}

export class LockError extends Error {
  constructor() {
    super('could not acquire migration lock: another run is in progress');
    this.name = 'LockError';
  }
}

export class MigrationError extends Error {
  constructor(readonly version: number, name: string, override readonly cause: unknown) {
    super(`migration ${version} (${name}) failed: ${cause instanceof Error ? cause.message : String(cause)}`);
    this.name = 'MigrationError';
  }
}

export function checksum(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}

export class MigrationRunner {
  private readonly migrations: Migration[];
  private readonly byVersion = new Map<number, Migration>();
  private readonly now: () => number;

  constructor(private readonly db: Database, migrations: Migration[], options: RunnerOptions = {}) {
    for (const m of migrations) {
      if (this.byVersion.has(m.version)) throw new Error(`duplicate migration version ${m.version}`);
      this.byVersion.set(m.version, m);
    }
    this.migrations = [...migrations].sort((a, b) => a.version - b.version);
    this.now = options.now ?? Date.now;
  }

  async status(): Promise<{ applied: number[]; pending: number[] }> {
    const applied = (await this.db.getApplied()).map((r) => r.version).sort((a, b) => a - b);
    const set = new Set(applied);
    return { applied, pending: this.migrations.filter((m) => !set.has(m.version)).map((m) => m.version) };
  }

  async migrate(options: RunOptions = {}): Promise<number[]> {
    if (options.dryRun) return (await this.pendingAfterValidation()).map((m) => m.version);
    return this.withLock(async () => {
      const pending = await this.pendingAfterValidation();
      const done: number[] = [];
      for (const m of pending) {
        await this.inTransaction(m, async () => {
          await this.db.exec(m.up);
          await this.db.recordApplied({
            version: m.version,
            name: m.name,
            checksum: checksum(m.up),
            appliedAt: this.now(),
          });
        });
        done.push(m.version);
      }
      return done;
    });
  }

  async rollback(steps = 1, options: RunOptions = {}): Promise<number[]> {
    if (!Number.isInteger(steps) || steps < 1) throw new RangeError('steps must be a positive integer');
    if (options.dryRun) return (await this.rollbackTargets(steps)).map((m) => m.version);
    return this.withLock(async () => {
      const targets = await this.rollbackTargets(steps);
      const done: number[] = [];
      for (const m of targets) {
        await this.inTransaction(m, async () => {
          await this.db.exec(m.down!);
          await this.db.removeApplied(m.version);
        });
        done.push(m.version);
      }
      return done;
    });
  }

  // ---- internals ----

  /** Checks history against the code, then returns the pending migrations in order. */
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
    if (early) {
      throw new Error(`migration ${early.version} is out of order: ${maxApplied} is already applied`);
    }
    return pending;
  }

  /** Last `steps` applied migrations, newest first. Validates all before anything runs. */
  private async rollbackTargets(steps: number): Promise<Migration[]> {
    const applied = (await this.db.getApplied()).sort((a, b) => b.version - a.version).slice(0, steps);
    return applied.map((r) => {
      const m = this.byVersion.get(r.version);
      if (!m) throw new Error(`applied migration ${r.version} is unknown to this codebase`);
      if (m.down === undefined) throw new Error(`migration ${m.version} is irreversible (no down)`);
      return m;
    });
  }

  private async withLock<T>(fn: () => Promise<T>): Promise<T> {
    if (!(await this.db.tryLock())) throw new LockError();
    try {
      return await fn();
    } finally {
      await this.db.unlock();
    }
  }

  private async inTransaction(m: Migration, fn: () => Promise<void>): Promise<void> {
    await this.db.beginTransaction();
    try {
      await fn();
      await this.db.commit();
    } catch (err) {
      await this.db.rollback();
      throw new MigrationError(m.version, m.name, err);
    }
  }
}
