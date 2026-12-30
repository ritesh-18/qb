export type StreamFn = (prompt: string) => AsyncIterable<string>;

export type CacheStats = { hits: number; misses: number; shared: number; failures: number };

type Entry = {
  chunks: string[];
  state: 'live' | 'done' | 'error';
  error?: unknown;
  doneAt?: number;
  waiters: Array<() => void>;
};

export class StreamCache {
  private readonly source: StreamFn;
  private readonly key: (prompt: string) => string;
  private readonly now: () => number;
  private readonly ttlMs: number;
  private readonly entries = new Map<string, Entry>();
  private readonly counters: CacheStats = { hits: 0, misses: 0, shared: 0, failures: 0 };

  constructor(opts: { source: StreamFn; key?: (prompt: string) => string; now?: () => number; ttlMs?: number }) {
    this.source = opts.source;
    this.key = opts.key ?? ((p) => p);
    this.now = opts.now ?? Date.now;
    this.ttlMs = opts.ttlMs ?? Infinity;
  }

  stream(prompt: string): AsyncIterable<string> {
    const k = this.key(prompt);
    let entry = this.entries.get(k);
    if (entry && this.isExpired(entry)) {
      this.entries.delete(k);
      entry = undefined;
    }
    if (entry?.state === 'done') this.counters.hits++;
    else if (entry?.state === 'live') this.counters.shared++;
    else {
      this.counters.misses++;
      entry = { chunks: [], state: 'live', waiters: [] };
      this.entries.set(k, entry);
      void this.pump(k, prompt, entry);
    }
    return this.read(entry);
  }

  stats(): CacheStats {
    return { ...this.counters };
  }

  size(): number {
    for (const [k, e] of this.entries) if (this.isExpired(e)) this.entries.delete(k);
    return [...this.entries.values()].filter((e) => e.state === 'done').length;
  }

  clear(): void {
    // Live streams keep running for their current readers; they just won't be found any more.
    this.entries.clear();
  }

  private isExpired(e: Entry): boolean {
    return e.state === 'done' && this.now() - e.doneAt! >= this.ttlMs;
  }

  /** Reads the upstream once, for everyone. Runs to the end even if every reader stops early. */
  private async pump(k: string, prompt: string, entry: Entry) {
    try {
      for await (const chunk of this.source(prompt)) {
        entry.chunks.push(chunk);
        this.wake(entry);
      }
      entry.state = 'done';
      entry.doneAt = this.now();
    } catch (e) {
      entry.state = 'error';
      entry.error = e;
      this.counters.failures++;
      // Never cache a partial answer: the next request starts fresh.
      if (this.entries.get(k) === entry) this.entries.delete(k);
    }
    this.wake(entry);
  }

  private wake(entry: Entry) {
    const ws = entry.waiters;
    entry.waiters = [];
    ws.forEach((w) => w());
  }

  /** Each reader has its own position in the shared chunk buffer. */
  private async *read(entry: Entry): AsyncGenerator<string> {
    let i = 0;
    for (;;) {
      while (i < entry.chunks.length) yield entry.chunks[i++]!;
      if (entry.state === 'done') return;
      if (entry.state === 'error') throw entry.error;
      await new Promise<void>((r) => entry.waiters.push(r));
    }
  }
}
