// Write your solution here. Keep exported names and signatures.

export interface Lease {
  id: number;
  at: number;
  estimatedTokens: number;
}

export interface LimiterOptions {
  rpm: number;
  tpm?: number; // L2
  now: () => number;
  windowMs?: number;
}

export class RpmTpmLimiter {
  constructor(opts: LimiterOptions) {
    throw new Error('TODO: implement RpmTpmLimiter');
  }

  // L1 (L2 adds the token check)
  tryAcquire(estimatedTokens = 0): Lease | null {
    throw new Error('TODO');
  }

  usage(): { requests: number; tokens: number } {
    throw new Error('TODO');
  }

  // L2
  reconcile(lease: Lease, actualTokens: number): void {
    throw new Error('TODO');
  }

  waitTimeMs(estimatedTokens = 0): number {
    throw new Error('TODO');
  }
}

// L3
export interface ModelLimits {
  rpm: number;
  tpm?: number;
}

export interface Grant {
  tenant: string;
  model: string;
  lease: Lease;
}

export class FairScheduler {
  constructor(opts: { limits: Record<string, ModelLimits>; now: () => number; windowMs?: number }) {
    throw new Error('TODO: implement FairScheduler');
  }

  submit(tenant: string, model: string, estimatedTokens: number): Promise<Lease> {
    throw new Error('TODO');
  }

  pump(): Grant[] {
    throw new Error('TODO');
  }

  reconcile(model: string, lease: Lease, actualTokens: number): void {
    throw new Error('TODO');
  }

  queueLength(tenant?: string): number {
    throw new Error('TODO');
  }
}
