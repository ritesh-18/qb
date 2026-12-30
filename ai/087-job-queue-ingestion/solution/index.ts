import { createHash } from 'node:crypto';

export type Doc = { id: string; content: string };
export type DeadLetter = { doc: Doc; error: string; attempts: number };
export type Progress = {
  total: number;
  queued: number;
  inFlight: number;
  succeeded: number;
  failed: number;
  skipped: number;
};

export type QueueOptions = {
  process: (doc: Doc, attempt: number) => Promise<void>;
  concurrency: number;
  maxAttempts?: number;
  backoffMs?: (attempt: number) => number;
  sleep?: (ms: number) => Promise<void>;
  hash?: (content: string) => string;
};

type Job = { doc: Doc; key: string };

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export class IngestionQueue {
  private readonly opts: Required<QueueOptions>;
  private readonly waiting: Job[] = [];
  private inFlight = 0;
  private succeeded = 0;
  private skipped = 0;
  private readonly dlq: Array<DeadLetter & { key: string }> = [];
  private readonly active = new Set<string>(); // hashes queued or in flight
  private readonly done = new Set<string>(); // hashes processed successfully
  private readonly listeners = new Set<(p: Progress) => void>();
  private idleWaiters: Array<() => void> = [];

  constructor(opts: QueueOptions) {
    if (!Number.isInteger(opts.concurrency) || opts.concurrency < 1) throw new RangeError('concurrency must be >= 1');
    const maxAttempts = opts.maxAttempts ?? 3;
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new RangeError('maxAttempts must be >= 1');
    this.opts = {
      process: opts.process,
      concurrency: opts.concurrency,
      maxAttempts,
      backoffMs: opts.backoffMs ?? ((a) => 100 * 2 ** (a - 1)),
      sleep: opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))),
      hash: opts.hash ?? sha256,
    };
  }

  enqueue(doc: Doc): 'queued' | 'duplicate' {
    const key = this.opts.hash(doc.content);
    // Idempotency: same content already waiting, running or done → skip.
    if (this.active.has(key) || this.done.has(key)) {
      this.skipped++;
      this.emit();
      return 'duplicate';
    }
    this.active.add(key);
    this.waiting.push({ doc, key });
    this.emit();
    this.pump();
    return 'queued';
  }

  drain(): Promise<void> {
    if (this.isIdle()) return Promise.resolve();
    return new Promise((resolve) => this.idleWaiters.push(resolve));
  }

  deadLetters(): DeadLetter[] {
    return this.dlq.map(({ doc, error, attempts }) => ({ doc, error, attempts }));
  }

  retryDeadLetters(): number {
    const items = this.dlq.splice(0);
    for (const d of items) {
      this.active.add(d.key);
      this.waiting.push({ doc: d.doc, key: d.key });
    }
    this.emit();
    this.pump();
    return items.length;
  }

  progress(): Progress {
    const queued = this.waiting.length;
    const failed = this.dlq.length;
    return {
      total: queued + this.inFlight + this.succeeded + failed,
      queued,
      inFlight: this.inFlight,
      succeeded: this.succeeded,
      failed,
      skipped: this.skipped,
    };
  }

  onProgress(listener: (p: Progress) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private isIdle() {
    return this.inFlight === 0 && this.waiting.length === 0;
  }

  private emit() {
    if (this.listeners.size === 0) return;
    const p = this.progress();
    for (const l of this.listeners) l(p);
  }

  private pump() {
    while (this.inFlight < this.opts.concurrency && this.waiting.length > 0) {
      const job = this.waiting.shift()!;
      this.inFlight++;
      this.emit();
      void this.run(job);
    }
    if (this.isIdle()) {
      const waiters = this.idleWaiters;
      this.idleWaiters = [];
      waiters.forEach((w) => w());
    }
  }

  private async run(job: Job) {
    for (let attempt = 1; ; attempt++) {
      try {
        await this.opts.process(job.doc, attempt);
        this.succeeded++;
        this.done.add(job.key);
        break;
      } catch (e) {
        if (attempt >= this.opts.maxAttempts) {
          this.dlq.push({ doc: job.doc, error: e instanceof Error ? e.message : String(e), attempts: attempt, key: job.key });
          break;
        }
        // The worker keeps its slot while it backs off. Simple, and it naturally slows down a failing pipeline.
        await this.opts.sleep(this.opts.backoffMs(attempt));
      }
    }
    this.active.delete(job.key);
    this.inFlight--;
    this.emit();
    this.pump();
  }
}
