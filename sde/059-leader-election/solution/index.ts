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

function checkTtl(ttlMs: number): void {
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new RangeError('ttlMs must be a positive finite number');
}

// ---------- L1 + L2 ----------

/** Plays the role of etcd / ZooKeeper / a DynamoDB table with conditional writes. */
export class LeaseStore {
  private readonly leases = new Map<string, Lease>();
  private readonly counters = new Map<string, number>();
  private readonly now: () => number;

  constructor(opts: LeaseStoreOptions = {}) {
    this.now = opts.now ?? Date.now;
  }

  private live(name: string): Lease | null {
    const l = this.leases.get(name);
    if (!l) return null;
    if (this.now() >= l.expiresAt) {
      this.leases.delete(name);
      return null;
    }
    return l;
  }

  tryAcquire(name: string, holder: string, ttlMs: number): Lease | null {
    checkTtl(ttlMs);
    const current = this.live(name);
    if (current) {
      if (current.holder !== holder) return null;
      current.expiresAt = this.now() + ttlMs; // re-acquire by the holder acts as a renew
      return { ...current };
    }
    const token = (this.counters.get(name) ?? 0) + 1;
    this.counters.set(name, token);
    const lease: Lease = { name, holder, token, expiresAt: this.now() + ttlMs };
    this.leases.set(name, lease);
    return { ...lease };
  }

  renew(name: string, holder: string, token: number, ttlMs: number): Lease | null {
    checkTtl(ttlMs);
    const current = this.live(name);
    // Once a lease has expired it is gone, even if nobody else took it yet.
    if (!current || current.holder !== holder || current.token !== token) return null;
    current.expiresAt = this.now() + ttlMs;
    return { ...current };
  }

  release(name: string, holder: string): boolean {
    const current = this.live(name);
    if (!current || current.holder !== holder) return false;
    this.leases.delete(name);
    return true;
  }

  current(name: string): Lease | null {
    const l = this.live(name);
    return l ? { ...l } : null;
  }
}

// ---------- L3 ----------

/** A storage service that refuses writes carrying an older fencing token than it has already seen. */
export class FencedStorage {
  private readonly data = new Map<string, unknown>();
  private highest = 0;

  write(key: string, value: unknown, token: number): void {
    if (!Number.isInteger(token) || token < 1) throw new RangeError('token must be a positive integer');
    if (token < this.highest) throw new StaleTokenError(token, this.highest);
    this.highest = token;
    this.data.set(key, value);
  }

  read(key: string): unknown {
    return this.data.get(key);
  }

  highestToken(): number {
    return this.highest;
  }
}

export interface CandidateOptions {
  leaseName: string;
  ttlMs: number;
}

export class Candidate {
  private lease: Lease | null = null;

  constructor(
    readonly id: string,
    private readonly store: LeaseStore,
    private readonly opts: CandidateOptions,
  ) {
    checkTtl(opts.ttlMs);
  }

  /** Called periodically (e.g. every ttl/3). Renews if leader, otherwise tries to become leader. */
  tick(): boolean {
    if (this.lease) {
      this.lease = this.store.renew(this.opts.leaseName, this.id, this.lease.token, this.opts.ttlMs);
    }
    if (!this.lease) {
      this.lease = this.store.tryAcquire(this.opts.leaseName, this.id, this.opts.ttlMs);
    }
    return this.lease !== null;
  }

  /** What this node BELIEVES. After a long pause this can be wrong, which is why fencing exists. */
  isLeader(): boolean {
    return this.lease !== null;
  }

  token(): number | null {
    return this.lease?.token ?? null;
  }

  resign(): void {
    if (this.lease) this.store.release(this.opts.leaseName, this.id);
    this.lease = null;
  }

  write(storage: FencedStorage, key: string, value: unknown): void {
    if (!this.lease) throw new NotLeaderError(this.id);
    storage.write(key, value, this.lease.token);
  }
}
