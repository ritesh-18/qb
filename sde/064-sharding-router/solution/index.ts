export type HashFn = (key: string) => number;

/** 32-bit FNV-1a over the UTF-8 bytes of the key. Returns an unsigned integer. */
export function fnv1a(key: string): number {
  let h = 0x811c9dc5;
  for (const byte of Buffer.from(key, 'utf8')) {
    h ^= byte;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

// ---------- L1 ----------

export class HashShardRouter {
  constructor(
    readonly shardCount: number,
    private readonly hash: HashFn = fnv1a,
  ) {
    if (!Number.isInteger(shardCount) || shardCount < 1) throw new RangeError('shardCount must be >= 1');
  }

  shardFor(key: string): number {
    return this.hash(key) % this.shardCount;
  }

  distribution(keys: string[]): number[] {
    const counts = new Array<number>(this.shardCount).fill(0);
    for (const k of keys) counts[this.shardFor(k)]!++;
    return counts;
  }
}

// ---------- L2 ----------

export interface RangeShardInfo {
  id: string;
  start: string; // inclusive
  end: string | null; // exclusive, null = no upper bound
  count: number;
}

interface RangeShard {
  id: string;
  start: string;
  end: string | null;
  keys: Set<string>;
}

export class RangeShardRouter {
  private readonly shardsList: RangeShard[] = [{ id: 'shard-0', start: '', end: null, keys: new Set() }];
  private nextId = 1;
  private readonly maxKeys: number;

  constructor(opts: { maxKeysPerShard: number }) {
    if (!Number.isInteger(opts.maxKeysPerShard) || opts.maxKeysPerShard < 1) {
      throw new RangeError('maxKeysPerShard must be >= 1');
    }
    this.maxKeys = opts.maxKeysPerShard;
  }

  shardFor(key: string): string {
    return this.find(key).id;
  }

  insert(key: string): string {
    const shard = this.find(key);
    shard.keys.add(key);
    if (shard.keys.size > this.maxKeys) this.split(shard);
    return this.find(key).id;
  }

  remove(key: string): boolean {
    return this.find(key).keys.delete(key);
  }

  shards(): RangeShardInfo[] {
    return this.shardsList.map(({ id, start, end, keys }) => ({ id, start, end, count: keys.size }));
  }

  // Shards are kept sorted by start, so binary search for the last start <= key.
  private find(key: string): RangeShard {
    let lo = 0;
    let hi = this.shardsList.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.shardsList[mid]!.start <= key) lo = mid;
      else hi = mid - 1;
    }
    return this.shardsList[lo]!;
  }

  private split(shard: RangeShard): void {
    const sorted = [...shard.keys].sort();
    const splitKey = sorted[Math.floor(sorted.length / 2)]!;
    const right: RangeShard = { id: `shard-${this.nextId++}`, start: splitKey, end: shard.end, keys: new Set() };
    for (const k of sorted) {
      if (k >= splitKey) {
        shard.keys.delete(k);
        right.keys.add(k);
      }
    }
    shard.end = splitKey;
    this.shardsList.splice(this.shardsList.indexOf(shard) + 1, 0, right);
  }
}

// ---------- L3 ----------

export type MigrationPhase = 'idle' | 'migrating' | 'done';

export class ReshardingStore {
  private readonly oldShards: Map<string, string>[];
  private readonly newShards: Map<string, string>[];
  private readonly hash: HashFn;
  private phaseValue: MigrationPhase = 'idle';
  private snapshot: string[] = [];
  private cursor = 0;

  constructor(opts: { from: number; to: number; hash?: HashFn }) {
    for (const n of [opts.from, opts.to]) {
      if (!Number.isInteger(n) || n < 1) throw new RangeError('shard counts must be >= 1');
    }
    this.hash = opts.hash ?? fnv1a;
    this.oldShards = Array.from({ length: opts.from }, () => new Map());
    this.newShards = Array.from({ length: opts.to }, () => new Map());
  }

  get phase(): MigrationPhase {
    return this.phaseValue;
  }

  write(key: string, value: string): void {
    if (this.phaseValue !== 'done') this.oldShard(key).set(key, value);
    if (this.phaseValue !== 'idle') this.newShard(key).set(key, value); // double-write while migrating
  }

  read(key: string): string | undefined {
    return this.phaseValue === 'done' ? this.newShard(key).get(key) : this.oldShard(key).get(key);
  }

  inspect(key: string): { old?: string; new?: string } {
    const result: { old?: string; new?: string } = {};
    const o = this.oldShard(key).get(key);
    const n = this.newShard(key).get(key);
    if (o !== undefined) result.old = o;
    if (n !== undefined) result.new = n;
    return result;
  }

  plan(): { total: number; moving: number } {
    let total = 0;
    let moving = 0;
    for (const key of this.allOldKeys()) {
      total++;
      const h = this.hash(key);
      if (h % this.oldShards.length !== h % this.newShards.length) moving++;
    }
    return { total, moving };
  }

  start(): void {
    if (this.phaseValue !== 'idle') throw new Error(`cannot start migration in phase ${this.phaseValue}`);
    this.phaseValue = 'migrating';
    this.snapshot = this.allOldKeys().sort();
    this.cursor = 0;
  }

  backfill(batchSize: number): number {
    if (this.phaseValue !== 'migrating') throw new Error('backfill only runs while migrating');
    if (!Number.isInteger(batchSize) || batchSize < 1) throw new RangeError('batchSize must be >= 1');
    const end = Math.min(this.cursor + batchSize, this.snapshot.length);
    const processed = end - this.cursor;
    for (; this.cursor < end; this.cursor++) {
      const key = this.snapshot[this.cursor]!;
      const target = this.newShard(key);
      // A double-write already put the latest value there; never overwrite it with an older copy.
      if (!target.has(key)) {
        const value = this.oldShard(key).get(key);
        if (value !== undefined) target.set(key, value);
      }
    }
    return processed;
  }

  progress(): { copied: number; total: number; percent: number } {
    const total = this.snapshot.length;
    return { copied: this.cursor, total, percent: total === 0 ? 100 : Math.floor((this.cursor * 100) / total) };
  }

  verify(): string[] {
    return this.allOldKeys()
      .filter((key) => this.newShard(key).get(key) !== this.oldShard(key).get(key))
      .sort();
  }

  cutover(): void {
    if (this.phaseValue !== 'migrating') throw new Error(`cannot cut over in phase ${this.phaseValue}`);
    if (this.cursor < this.snapshot.length) throw new Error('backfill is not complete');
    this.phaseValue = 'done';
  }

  private allOldKeys(): string[] {
    return this.oldShards.flatMap((m) => [...m.keys()]);
  }

  private oldShard(key: string): Map<string, string> {
    return this.oldShards[this.hash(key) % this.oldShards.length]!;
  }

  private newShard(key: string): Map<string, string> {
    return this.newShards[this.hash(key) % this.newShards.length]!;
  }
}
