// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface Migration {
  version: number;
  name: string;
  up: string;
  down?: string; // L2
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

// L2
export class ChecksumMismatchError extends Error {
  constructor(readonly version: number) {
    super(`checksum mismatch for migration ${version}`);
    this.name = 'ChecksumMismatchError';
  }
}

// L3
export class LockError extends Error {
  constructor() {
    super('could not acquire migration lock');
    this.name = 'LockError';
  }
}

// L3
export class MigrationError extends Error {
  constructor(readonly version: number, name: string, override readonly cause: unknown) {
    super(`migration ${version} (${name}) failed`);
    this.name = 'MigrationError';
  }
}

/** sha256 hex of the migration's `up` SQL. */
export function checksum(sql: string): string {
  throw new Error('TODO');
}

export class MigrationRunner {
  constructor(db: Database, migrations: Migration[], options: RunnerOptions = {}) {
    throw new Error('TODO');
  }

  status(): Promise<{ applied: number[]; pending: number[] }> {
    throw new Error('TODO');
  }

  migrate(options: RunOptions = {}): Promise<number[]> {
    throw new Error('TODO');
  }

  // L2
  rollback(steps = 1, options: RunOptions = {}): Promise<number[]> {
    throw new Error('TODO');
  }
}
