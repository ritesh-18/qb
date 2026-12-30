// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type HashFn = (key: string) => number;

/** 32-bit FNV-1a over the UTF-8 bytes of the key. Returns an unsigned integer. */
export function fnv1a(key: string): number {
  throw new Error('TODO');
}

// ---------- L1 ----------

export class HashShardRouter {
  constructor(
    readonly shardCount: number,
    hash: HashFn = fnv1a,
  ) {
    throw new Error('TODO: implement HashShardRouter');
  }

  shardFor(key: string): number {
    throw new Error('TODO');
  }

  distribution(keys: string[]): number[] {
    throw new Error('TODO');
  }
}

// ---------- L2 ----------

export interface RangeShardInfo {
  id: string;
  start: string; // inclusive
  end: string | null; // exclusive, null = no upper bound
  count: number;
}

export class RangeShardRouter {
  constructor(opts: { maxKeysPerShard: number }) {
    throw new Error('TODO: implement RangeShardRouter');
  }

  shardFor(key: string): string {
    throw new Error('TODO');
  }

  insert(key: string): string {
    throw new Error('TODO');
  }

  remove(key: string): boolean {
    throw new Error('TODO');
  }

  shards(): RangeShardInfo[] {
    throw new Error('TODO');
  }
}

// ---------- L3 ----------

export type MigrationPhase = 'idle' | 'migrating' | 'done';

export class ReshardingStore {
  constructor(opts: { from: number; to: number; hash?: HashFn }) {
    throw new Error('TODO: implement ReshardingStore');
  }

  get phase(): MigrationPhase {
    throw new Error('TODO');
  }

  write(key: string, value: string): void {
    throw new Error('TODO');
  }

  read(key: string): string | undefined {
    throw new Error('TODO');
  }

  inspect(key: string): { old?: string; new?: string } {
    throw new Error('TODO');
  }

  plan(): { total: number; moving: number } {
    throw new Error('TODO');
  }

  start(): void {
    throw new Error('TODO');
  }

  backfill(batchSize: number): number {
    throw new Error('TODO');
  }

  progress(): { copied: number; total: number; percent: number } {
    throw new Error('TODO');
  }

  verify(): string[] {
    throw new Error('TODO');
  }

  cutover(): void {
    throw new Error('TODO');
  }
}
