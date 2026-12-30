// Write your solution here. Keep exported names and signatures.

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
  deliver?: Deliver; // L2
  secret?: string; // L2
  sleep?: (ms: number) => Promise<void>; // L2
  maxDeliveryAttempts?: number; // L2, default 3
  resultTtlMs?: number; // L3, default Infinity
};

// L2
export function sign(secret: string, timestamp: number, body: string): string {
  throw new Error('TODO');
}

export function verifySignature(
  secret: string,
  body: string,
  headers: Record<string, string>,
  now: number,
  toleranceMs?: number,
): boolean {
  throw new Error('TODO');
}

export class JobApi {
  constructor(opts: JobApiOptions) {
    throw new Error('TODO: implement JobApi');
  }

  // L1 (L2 adds opts.webhookUrl)
  submit(input: string, opts?: { webhookUrl?: string }): string {
    throw new Error('TODO');
  }

  get(id: string): JobView | undefined {
    throw new Error('TODO');
  }

  wait(id: string): Promise<JobView> {
    throw new Error('TODO');
  }

  // L2
  deliveries(id: string): Delivery[] {
    throw new Error('TODO');
  }

  // L3
  cancel(id: string): boolean {
    throw new Error('TODO');
  }

  sweep(): number {
    throw new Error('TODO');
  }
}
