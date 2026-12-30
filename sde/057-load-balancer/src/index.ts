// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export class NoServersError extends Error {
  constructor(message = 'no servers available') {
    super(message);
    this.name = 'NoServersError';
  }
}

export interface WeightedServer {
  id: string;
  weight: number;
}

export interface Lease {
  id: string;
  release(): void;
}

// ---------- L1 ----------

export class RoundRobin {
  constructor(servers: string[]) {
    throw new Error('TODO: implement RoundRobin');
  }

  pick(): string {
    throw new Error('TODO');
  }

  add(id: string): void {
    throw new Error('TODO');
  }

  remove(id: string): boolean {
    throw new Error('TODO');
  }

  servers(): string[] {
    throw new Error('TODO');
  }
}

// ---------- L2 ----------

export class SmoothWeightedRoundRobin {
  constructor(servers: WeightedServer[]) {
    throw new Error('TODO: implement SmoothWeightedRoundRobin');
  }

  pick(): string {
    throw new Error('TODO');
  }
}

export class LeastConnections {
  constructor(servers: string[]) {
    throw new Error('TODO: implement LeastConnections');
  }

  acquire(): Lease {
    throw new Error('TODO');
  }

  connections(id: string): number {
    throw new Error('TODO');
  }
}

// ---------- L3 ----------

export interface HealthAwareOptions {
  servers: WeightedServer[];
  failureThreshold?: number; // default 3
  ejectMs?: number; // default 30_000
  slowStartMs?: number; // default 0 (off)
  now?: () => number;
}

export class HealthAwareBalancer {
  constructor(opts: HealthAwareOptions) {
    throw new Error('TODO: implement HealthAwareBalancer');
  }

  isEjected(id: string): boolean {
    throw new Error('TODO');
  }

  effectiveWeight(id: string): number {
    throw new Error('TODO');
  }

  pick(): string {
    throw new Error('TODO');
  }

  reportSuccess(id: string): void {
    throw new Error('TODO');
  }

  reportFailure(id: string): void {
    throw new Error('TODO');
  }
}
