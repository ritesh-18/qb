export type RunEntry = [key: string, value: string | null]; // null = tombstone (L2)

export interface LSMOptions {
  memtableLimit: number;
  bloomBitsPerKey?: number; // L3, default 10
}

export interface LSMStats {
  runSearches: number; // binary searches performed inside runs by get()
  bloomSkips: number; // runs skipped by get() because their bloom filter said "definitely not here"
}

// ---- a small bloom filter (see question 029 for the full version) ----

function fnv1a(s: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  // final avalanche so nearby keys spread out
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}

class Bloom {
  private readonly bits: Uint8Array;
  private readonly m: number;
  private readonly k: number;

  constructor(n: number, bitsPerKey: number) {
    this.m = Math.max(8, Math.ceil(n * bitsPerKey));
    this.k = Math.max(1, Math.round(bitsPerKey * Math.LN2));
    this.bits = new Uint8Array(Math.ceil(this.m / 8));
  }

  private *positions(key: string): Generator<number> {
    const h1 = fnv1a(key, 0);
    const h2 = fnv1a(key, 0x9e3779b9) | 1;
    for (let i = 0; i < this.k; i++) yield ((h1 + Math.imul(i, h2)) >>> 0) % this.m; // double hashing
  }

  add(key: string): void {
    for (const p of this.positions(key)) this.bits[p >> 3]! |= 1 << (p & 7);
  }

  mightContain(key: string): boolean {
    for (const p of this.positions(key)) if ((this.bits[p >> 3]! & (1 << (p & 7))) === 0) return false;
    return true;
  }
}

interface Run {
  entries: RunEntry[]; // sorted by key, unique keys
  bloom: Bloom;
}

function lowerBound(entries: RunEntry[], key: string): number {
  let lo = 0;
  let hi = entries.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (entries[mid]![0] < key) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * K-way merge of sorted sources (newest first). For each key, the newest source wins.
 * Yields tombstones too; callers decide whether to keep them.
 */
function* mergeSources(sources: RunEntry[][], start?: string, end?: string): Generator<RunEntry> {
  const pos = sources.map((s) => (start === undefined ? 0 : lowerBound(s, start)));
  while (true) {
    let minKey: string | undefined;
    for (let i = 0; i < sources.length; i++) {
      const e = sources[i]![pos[i]!];
      if (e && (minKey === undefined || e[0] < minKey)) minKey = e[0];
    }
    if (minKey === undefined || (end !== undefined && minKey >= end)) return;
    let winner: RunEntry | undefined;
    for (let i = 0; i < sources.length; i++) {
      const e = sources[i]![pos[i]!];
      if (e && e[0] === minKey) {
        winner ??= e; // first match = newest source
        pos[i]!++;
      }
    }
    yield winner!;
  }
}

export class LSMTree {
  private memtable = new Map<string, string | null>();
  private runList: Run[] = []; // newest first
  private readonly limit: number;
  private readonly bitsPerKey: number;
  private searches = 0;
  private skips = 0;

  constructor(opts: LSMOptions) {
    if (!Number.isInteger(opts.memtableLimit) || opts.memtableLimit < 1) {
      throw new RangeError('memtableLimit must be an integer >= 1');
    }
    this.limit = opts.memtableLimit;
    this.bitsPerKey = opts.bloomBitsPerKey ?? 10;
  }

  get memtableSize(): number {
    return this.memtable.size;
  }

  get runCount(): number {
    return this.runList.length;
  }

  runs(): RunEntry[][] {
    return this.runList.map((r) => r.entries.map((e) => [e[0], e[1]] as RunEntry));
  }

  put(key: string, value: string): void {
    this.write(key, value);
  }

  delete(key: string): void {
    this.write(key, null); // a tombstone: it must shadow older runs, so we can't just remove it
  }

  get(key: string): string | undefined {
    if (this.memtable.has(key)) return this.memtable.get(key) ?? undefined;
    for (const run of this.runList) {
      if (!run.bloom.mightContain(key)) {
        this.skips++;
        continue;
      }
      this.searches++;
      const i = lowerBound(run.entries, key);
      const e = run.entries[i];
      if (e && e[0] === key) return e[1] ?? undefined;
    }
    return undefined;
  }

  flush(): void {
    if (this.memtable.size === 0) return;
    const entries = [...this.memtable].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    this.runList.unshift(this.makeRun(entries));
    this.memtable = new Map();
  }

  /** Live pairs with start <= key < end, ascending. */
  scan(start: string, end: string): Array<[string, string]> {
    const out: Array<[string, string]> = [];
    if (start >= end) return out;
    for (const [k, v] of mergeSources(this.sources(), start, end)) if (v !== null) out.push([k, v]);
    return out;
  }

  /** Full compaction: merge every run into one. With no older data left, tombstones can be dropped. */
  compact(): void {
    const merged: RunEntry[] = [];
    for (const e of mergeSources(this.runList.map((r) => r.entries))) if (e[1] !== null) merged.push(e);
    this.runList = merged.length > 0 ? [this.makeRun(merged)] : [];
  }

  stats(): LSMStats {
    return { runSearches: this.searches, bloomSkips: this.skips };
  }

  // ---- internals ----

  private write(key: string, value: string | null): void {
    this.memtable.set(key, value);
    if (this.memtable.size >= this.limit) this.flush();
  }

  private makeRun(entries: RunEntry[]): Run {
    const bloom = new Bloom(entries.length, this.bitsPerKey);
    for (const [k] of entries) bloom.add(k);
    return { entries, bloom };
  }

  private sources(): RunEntry[][] {
    const mem = [...this.memtable].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    return [mem, ...this.runList.map((r) => r.entries)];
  }
}
