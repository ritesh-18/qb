// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface Lease {
  name: string;
  holder: string;
  token: number; // fencing token: strictly increases every time the lease changes hands
  expiresAt: number;
}

export interface LeaseStoreOptions {
  now?: () => number;
}

export class StaleTokenError extends Error {
  constructor(token: number, highest: number) {
    super(`stale fencing token ${token}; highest seen is ${highest}`);
    this.name = 'StaleTokenError';
  }
}

export class NotLeaderError extends Error {
  constructor(id: string) {
    super(`${id} is not the leader`);
    this.name = 'NotLeaderError';
  }
}

// ---------- L1 + L2 ----------

export class LeaseStore {
  constructor(opts: LeaseStoreOptions = {}) {
    throw new Error('TODO: implement LeaseStore');
  }

  tryAcquire(name: string, holder: string, ttlMs: number): Lease | null {
    throw new Error('TODO');
  }

  // L2
  renew(name: string, holder: string, token: number, ttlMs: number): Lease | null {
    throw new Error('TODO');
  }

  release(name: string, holder: string): boolean {
    throw new Error('TODO');
  }

  current(name: string): Lease | null {
    throw new Error('TODO');
  }
}

// ---------- L3 ----------

export class FencedStorage {
  constructor() {
    throw new Error('TODO: implement FencedStorage');
  }

  write(key: string, value: unknown, token: number): void {
    throw new Error('TODO');
  }

  read(key: string): unknown {
    throw new Error('TODO');
  }

  highestToken(): number {
    throw new Error('TODO');
  }
}

export interface CandidateOptions {
  leaseName: string;
  ttlMs: number;
}

export class Candidate {
  constructor(
    readonly id: string,
    store: LeaseStore,
    opts: CandidateOptions,
  ) {
    throw new Error('TODO: implement Candidate');
  }

  tick(): boolean {
    throw new Error('TODO');
  }

  isLeader(): boolean {
    throw new Error('TODO');
  }

  token(): number | null {
    throw new Error('TODO');
  }

  resign(): void {
    throw new Error('TODO');
  }

  write(storage: FencedStorage, key: string, value: unknown): void {
    throw new Error('TODO');
  }
}
