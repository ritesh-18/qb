export type ItemResult = number[] | Error;
export type EmbedBatchFn = (texts: string[]) => Promise<ItemResult[]>;

export interface BatcherOptions {
  embedBatch: EmbedBatchFn;
  maxBatchSize: number;
  maxWaitMs: number;
  maxBatchTokens?: number;
  countTokens?: (text: string) => number;
  maxRetries?: number;
}

/** Greedy, order-preserving split of items into batches. Returns index groups. */
export function planBatches(tokenCounts: number[], maxBatchSize: number, maxBatchTokens = Infinity): number[][] {
  const batches: number[][] = [];
  let current: number[] = [];
  let tokens = 0;
  tokenCounts.forEach((t, i) => {
    if (t > maxBatchTokens) throw new RangeError(`item ${i} has ${t} tokens, more than maxBatchTokens ${maxBatchTokens}`);
    if (current.length > 0 && (current.length >= maxBatchSize || tokens + t > maxBatchTokens)) {
      batches.push(current);
      current = [];
      tokens = 0;
    }
    current.push(i);
    tokens += t;
  });
  if (current.length) batches.push(current);
  return batches;
}

interface Item {
  text: string;
  tokens: number;
  resolve: (v: number[]) => void;
  reject: (e: Error) => void;
}

const toError = (e: unknown) => (e instanceof Error ? e : new Error(String(e)));

export class EmbedBatcher {
  private queue: Item[] = [];
  private queuedTokens = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly inFlight = new Set<Promise<void>>();
  private batches = 0;
  private items = 0;
  private readonly embedBatch: EmbedBatchFn;
  private readonly maxBatchSize: number;
  private readonly maxWaitMs: number;
  private readonly maxBatchTokens: number;
  private readonly countTokens: (text: string) => number;
  private readonly maxRetries: number;

  constructor(opts: BatcherOptions) {
    if (!(opts.maxBatchSize >= 1)) throw new RangeError('maxBatchSize must be >= 1');
    this.embedBatch = opts.embedBatch;
    this.maxBatchSize = opts.maxBatchSize;
    this.maxWaitMs = opts.maxWaitMs;
    this.maxBatchTokens = opts.maxBatchTokens ?? Infinity;
    this.countTokens = opts.countTokens ?? ((t) => Math.ceil(t.length / 4));
    this.maxRetries = opts.maxRetries ?? 0;
  }

  embed(text: string): Promise<number[]> {
    const tokens = this.countTokens(text);
    if (tokens > this.maxBatchTokens) {
      return Promise.reject(new RangeError(`text has ${tokens} tokens, more than maxBatchTokens ${this.maxBatchTokens}`));
    }
    return new Promise((resolve, reject) => {
      this.queue.push({ text, tokens, resolve, reject });
      this.queuedTokens += tokens;
      if (this.queue.length >= this.maxBatchSize || this.queuedTokens >= this.maxBatchTokens) {
        this.dispatch();
      } else if (!this.timer) {
        // The wait is measured from the first queued item, so no item waits longer than maxWaitMs.
        this.timer = setTimeout(() => this.dispatch(), this.maxWaitMs);
      }
    });
  }

  /** Sends everything queued now and resolves when all in-flight work has settled. */
  async flush(): Promise<void> {
    this.dispatch();
    while (this.inFlight.size) await Promise.all([...this.inFlight]);
  }

  stats(): { batches: number; items: number } {
    return { batches: this.batches, items: this.items };
  }

  private dispatch(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const items = this.queue;
    this.queue = [];
    this.queuedTokens = 0;
    if (!items.length) return;
    for (const group of planBatches(items.map((i) => i.tokens), this.maxBatchSize, this.maxBatchTokens)) {
      const p = this.run(group.map((i) => items[i]!), 0);
      this.inFlight.add(p);
      void p.finally(() => this.inFlight.delete(p));
    }
  }

  private async run(items: Item[], attempt: number): Promise<void> {
    this.batches++;
    this.items += items.length;
    let results: ItemResult[];
    try {
      results = await this.embedBatch(items.map((i) => i.text));
      if (results.length !== items.length) {
        throw new Error(`embedBatch returned ${results.length} results for ${items.length} inputs (length mismatch)`);
      }
    } catch (e) {
      const err = toError(e);
      results = items.map(() => err); // a whole-batch failure fails every item
    }

    const failed: Array<{ item: Item; error: Error }> = [];
    results.forEach((r, i) => {
      const item = items[i]!;
      if (r instanceof Error) failed.push({ item, error: r });
      else item.resolve(r); // successes don't wait for retries of their neighbours
    });
    if (!failed.length) return;
    if (attempt < this.maxRetries) return this.run(failed.map((f) => f.item), attempt + 1);
    for (const { item, error } of failed) item.reject(error);
  }
}
