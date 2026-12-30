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

function checkUnique(ids: string[]): void {
  if (new Set(ids).size !== ids.length) throw new Error('duplicate server id');
}

function checkWeight(w: number): void {
  if (!Number.isFinite(w) || w < 0) throw new RangeError('weight must be a finite number >= 0');
}

// ---------- L1 ----------

export class RoundRobin {
  private readonly list: string[];
  private next = 0;

  constructor(servers: string[]) {
    checkUnique(servers);
    this.list = [...servers];
  }

  pick(): string {
    if (this.list.length === 0) throw new NoServersError();
    if (this.next >= this.list.length) this.next = 0;
    const id = this.list[this.next]!;
    this.next = (this.next + 1) % this.list.length;
    return id;
  }

  add(id: string): void {
    if (this.list.includes(id)) throw new Error(`server ${id} already exists`);
    this.list.push(id);
  }

  remove(id: string): boolean {
    const i = this.list.indexOf(id);
    if (i === -1) return false;
    this.list.splice(i, 1);
    // Keep pointing at the same "next" server after the array shifts.
    if (i < this.next) this.next--;
    return true;
  }

  servers(): string[] {
    return [...this.list];
  }
}

// ---------- L2 ----------

/** nginx's smooth weighted round robin: spreads picks evenly instead of in bursts. */
export class SmoothWeightedRoundRobin {
  private readonly servers: { id: string; weight: number; current: number }[];

  constructor(servers: WeightedServer[]) {
    checkUnique(servers.map((s) => s.id));
    servers.forEach((s) => checkWeight(s.weight));
    this.servers = servers.map((s) => ({ id: s.id, weight: s.weight, current: 0 }));
  }

  pick(): string {
    let total = 0;
    let best: { id: string; weight: number; current: number } | null = null;
    for (const s of this.servers) {
      if (s.weight <= 0) continue;
      s.current += s.weight;
      total += s.weight;
      if (!best || s.current > best.current) best = s;
    }
    if (!best) throw new NoServersError();
    best.current -= total;
    return best.id;
  }
}

export class LeastConnections {
  private readonly active = new Map<string, number>();

  constructor(servers: string[]) {
    checkUnique(servers);
    for (const s of servers) this.active.set(s, 0);
  }

  acquire(): Lease {
    let bestId: string | null = null;
    let bestCount = Infinity;
    for (const [id, n] of this.active) {
      if (n < bestCount) {
        bestId = id;
        bestCount = n;
      }
    }
    if (bestId === null) throw new NoServersError();
    const id = bestId;
    this.active.set(id, bestCount + 1);
    let released = false;
    return {
      id,
      release: () => {
        if (released) return; // idempotent: double release must not go negative
        released = true;
        const n = this.active.get(id);
        if (n !== undefined) this.active.set(id, n - 1);
      },
    };
  }

  connections(id: string): number {
    return this.active.get(id) ?? 0;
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

interface ServerState {
  id: string;
  weight: number;
  current: number;
  failures: number;
  ejectedUntil: number; // 0 = never ejected
}

const MIN_SLOW_START_FRACTION = 0.1;

export class HealthAwareBalancer {
  private readonly servers: ServerState[];
  private readonly failureThreshold: number;
  private readonly ejectMs: number;
  private readonly slowStartMs: number;
  private readonly now: () => number;

  constructor(opts: HealthAwareOptions) {
    checkUnique(opts.servers.map((s) => s.id));
    opts.servers.forEach((s) => checkWeight(s.weight));
    this.servers = opts.servers.map((s) => ({ id: s.id, weight: s.weight, current: 0, failures: 0, ejectedUntil: 0 }));
    this.failureThreshold = opts.failureThreshold ?? 3;
    this.ejectMs = opts.ejectMs ?? 30_000;
    this.slowStartMs = opts.slowStartMs ?? 0;
    this.now = opts.now ?? Date.now;
    if (!Number.isInteger(this.failureThreshold) || this.failureThreshold < 1) {
      throw new RangeError('failureThreshold must be an integer >= 1');
    }
  }

  private get(id: string): ServerState {
    const s = this.servers.find((x) => x.id === id);
    if (!s) throw new Error(`unknown server ${id}`);
    return s;
  }

  isEjected(id: string): boolean {
    return this.now() < this.get(id).ejectedUntil;
  }

  effectiveWeight(id: string): number {
    const s = this.get(id);
    const now = this.now();
    if (now < s.ejectedUntil) return 0;
    // Slow start: ramp linearly from 10% to 100% after the server comes back.
    if (this.slowStartMs > 0 && s.ejectedUntil > 0) {
      const elapsed = now - s.ejectedUntil;
      if (elapsed < this.slowStartMs) {
        return s.weight * Math.max(MIN_SLOW_START_FRACTION, elapsed / this.slowStartMs);
      }
    }
    return s.weight;
  }

  pick(): string {
    let candidates = this.servers
      .map((s) => ({ s, w: this.effectiveWeight(s.id) }))
      .filter((c) => c.w > 0);
    if (candidates.length === 0) {
      // Panic mode: every server is ejected. Sending traffic somewhere beats failing every request.
      candidates = this.servers.filter((s) => s.weight > 0).map((s) => ({ s, w: s.weight }));
    }
    if (candidates.length === 0) throw new NoServersError();
    let total = 0;
    let best: { s: ServerState; w: number } | null = null;
    for (const c of candidates) {
      c.s.current += c.w;
      total += c.w;
      if (!best || c.s.current > best.s.current) best = c;
    }
    best!.s.current -= total;
    return best!.s.id;
  }

  reportSuccess(id: string): void {
    this.get(id).failures = 0;
  }

  reportFailure(id: string): void {
    const s = this.get(id);
    if (this.now() < s.ejectedUntil) return; // already out; late failures don't extend it
    s.failures++;
    if (s.failures >= this.failureThreshold) {
      s.failures = 0;
      s.current = 0;
      s.ejectedUntil = this.now() + this.ejectMs;
    }
  }
}
