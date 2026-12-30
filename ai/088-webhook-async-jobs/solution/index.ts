import { createHmac, timingSafeEqual } from 'node:crypto';

export type JobStatus = 'running' | 'succeeded' | 'failed' | 'cancelled' | 'expired';

export type JobView = {
  id: string;
  status: JobStatus;
  result?: string;
  error?: string;
  createdAt: number;
  finishedAt?: number;
};

export type Delivery = { attempt: number; status?: number; error?: string };

export type Deliver = (url: string, body: string, headers: Record<string, string>) => Promise<{ status: number }>;

export type JobApiOptions = {
  run: (input: string, signal: AbortSignal) => Promise<string>;
  now: () => number;
  newId?: () => string;
  deliver?: Deliver;
  secret?: string;
  sleep?: (ms: number) => Promise<void>;
  maxDeliveryAttempts?: number;
  resultTtlMs?: number;
};

const TS_HEADER = 'x-webhook-timestamp';
const SIG_HEADER = 'x-webhook-signature';

export function sign(secret: string, timestamp: number, body: string): string {
  // Signing the timestamp with the body stops an attacker from replaying an old body with a fresh timestamp.
  return 'sha256=' + createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

export function verifySignature(
  secret: string,
  body: string,
  headers: Record<string, string>,
  now: number,
  toleranceMs = 300_000,
): boolean {
  const ts = Number(headers[TS_HEADER]);
  const sig = headers[SIG_HEADER];
  if (!sig || !Number.isFinite(ts)) return false;
  if (Math.abs(now - ts) > toleranceMs) return false; // too old: possible replay
  const expected = Buffer.from(sign(secret, ts, body));
  const actual = Buffer.from(sig);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

type Job = {
  id: string;
  status: Exclude<JobStatus, 'expired'>;
  result?: string;
  error?: string;
  createdAt: number;
  finishedAt?: number;
  webhookUrl?: string;
  controller: AbortController;
  deliveries: Delivery[];
  done: Promise<void>;
  markDone: () => void;
};

export class JobApi {
  private readonly jobs = new Map<string, Job>();
  private readonly opts: JobApiOptions;
  private seq = 0;

  constructor(opts: JobApiOptions) {
    this.opts = opts;
  }

  submit(input: string, opts: { webhookUrl?: string } = {}): string {
    if (typeof input !== 'string' || input.trim() === '') throw new Error('input must be a non-empty string');
    if (opts.webhookUrl !== undefined && (!this.opts.deliver || !this.opts.secret)) {
      throw new Error('webhooks need deliver and secret to be configured');
    }
    const id = this.opts.newId ? this.opts.newId() : `job_${++this.seq}`;
    let markDone!: () => void;
    const done = new Promise<void>((r) => { markDone = r; });
    const job: Job = {
      id, status: 'running', createdAt: this.opts.now(), webhookUrl: opts.webhookUrl,
      controller: new AbortController(), deliveries: [], done, markDone,
    };
    this.jobs.set(id, job);
    let p: Promise<string>;
    try {
      p = this.opts.run(input, job.controller.signal);
    } catch (e) {
      p = Promise.reject(e);
    }
    p.then(
      (result) => this.finish(job, 'succeeded', { result }),
      (e: unknown) => this.finish(job, 'failed', { error: e instanceof Error ? e.message : String(e) }),
    );
    return id;
  }

  get(id: string): JobView | undefined {
    const job = this.jobs.get(id);
    return job ? this.view(job) : undefined;
  }

  async wait(id: string): Promise<JobView> {
    const job = this.jobs.get(id);
    if (!job) throw new Error(`unknown job: ${id}`);
    await job.done;
    return this.view(job);
  }

  deliveries(id: string): Delivery[] {
    return [...(this.jobs.get(id)?.deliveries ?? [])];
  }

  cancel(id: string): boolean {
    const job = this.jobs.get(id);
    if (!job || job.status !== 'running') return false;
    job.controller.abort();
    void this.finish(job, 'cancelled', {});
    return true;
  }

  sweep(): number {
    let n = 0;
    for (const [id, job] of this.jobs) {
      if (this.isExpired(job)) { this.jobs.delete(id); n++; }
    }
    return n;
  }

  private isExpired(job: Job): boolean {
    const ttl = this.opts.resultTtlMs ?? Infinity;
    return job.finishedAt !== undefined && this.opts.now() - job.finishedAt >= ttl;
  }

  private view(job: Job): JobView {
    if (this.isExpired(job)) return { id: job.id, status: 'expired', createdAt: job.createdAt, finishedAt: job.finishedAt };
    const v: JobView = { id: job.id, status: job.status, createdAt: job.createdAt };
    if (job.result !== undefined) v.result = job.result;
    if (job.error !== undefined) v.error = job.error;
    if (job.finishedAt !== undefined) v.finishedAt = job.finishedAt;
    return v;
  }

  private async finish(job: Job, status: 'succeeded' | 'failed' | 'cancelled', data: { result?: string; error?: string }) {
    if (job.status !== 'running') return; // e.g. run() resolved after a cancel: ignore it
    job.status = status;
    job.result = data.result;
    job.error = data.error;
    job.finishedAt = this.opts.now();
    if (job.webhookUrl) await this.deliverWebhook(job, job.webhookUrl);
    job.markDone();
  }

  private async deliverWebhook(job: Job, url: string) {
    const { deliver, secret } = this.opts;
    const sleep = this.opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const max = this.opts.maxDeliveryAttempts ?? 3;
    const body = JSON.stringify({ id: job.id, status: job.status, result: job.result, error: job.error });
    for (let attempt = 1; attempt <= max; attempt++) {
      const ts = this.opts.now();
      const headers = { 'content-type': 'application/json', [TS_HEADER]: String(ts), [SIG_HEADER]: sign(secret!, ts, body) };
      let retry: boolean;
      try {
        const res = await deliver!(url, body, headers);
        job.deliveries.push({ attempt, status: res.status });
        if (res.status >= 200 && res.status < 300) return;
        retry = res.status >= 500 || res.status === 429; // other 4xx: the receiver rejected it, retrying won't help
      } catch (e) {
        job.deliveries.push({ attempt, error: e instanceof Error ? e.message : String(e) });
        retry = true;
      }
      if (!retry || attempt === max) return;
      await sleep(1000 * 2 ** (attempt - 1));
    }
  }
}
