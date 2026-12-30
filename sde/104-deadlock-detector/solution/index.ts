// Reference solution: a lock manager with a wait-for graph and deadlock detection.

export type LockMode = 'S' | 'X';

export class LockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LockError';
  }
}

export class DeadlockError extends Error {
  readonly victim: string;
  readonly cycle: string[];
  constructor(victim: string, cycle: string[]) {
    super(`deadlock: ${[...cycle, cycle[0]].join(' -> ')}; aborted ${victim}`);
    this.name = 'DeadlockError';
    this.victim = victim;
    this.cycle = cycle;
  }
}

export class LockTimeoutError extends Error {
  readonly tx: string;
  readonly resource: string;
  constructor(tx: string, resource: string) {
    super(`${tx} timed out waiting for ${resource}`);
    this.name = 'LockTimeoutError';
    this.tx = tx;
    this.resource = resource;
  }
}

interface Request {
  tx: string;
  resource: string;
  mode: LockMode;
  upgrade: boolean;
  resolve(): void;
  reject(e: Error): void;
  timer?: ReturnType<typeof setTimeout>;
}

interface LockState {
  holders: Map<string, LockMode>;
  queue: Request[];
}

const compatible = (a: LockMode, b: LockMode) => a === 'S' && b === 'S';

export class LockManager {
  private locks = new Map<string, LockState>();
  private waiting = new Map<string, Request>(); // tx -> its one pending request
  private held = new Map<string, Set<string>>(); // tx -> resources it holds
  private birth = new Map<string, number>(); // tx -> age; bigger is younger
  private nextBirth = 0;

  acquire(tx: string, resource: string, mode: LockMode = 'X', opts: { timeoutMs?: number } = {}): Promise<void> {
    if (!this.birth.has(tx)) this.birth.set(tx, this.nextBirth++);
    if (this.waiting.has(tx)) {
      return Promise.reject(new LockError(`${tx} is already waiting for a lock`));
    }
    const st = this.state(resource);
    const current = st.holders.get(tx);

    // Already strong enough: re-entrant no-op.
    if (current === 'X' || (current === 'S' && mode === 'S')) return Promise.resolve();

    const upgrade = current === 'S' && mode === 'X';
    const canGrant = upgrade
      ? st.holders.size === 1
      : st.queue.length === 0 && this.compatibleWithHolders(st, tx, mode); // no barging past waiters
    if (canGrant) {
      this.grant(st, tx, resource, mode);
      return Promise.resolve();
    }

    return new Promise<void>((resolve, reject) => {
      const req: Request = { tx, resource, mode, upgrade, resolve, reject };
      // Upgrades jump the queue: the tx already holds S, so making it wait behind
      // new arrivals would only add more deadlocks.
      if (upgrade) st.queue.unshift(req);
      else st.queue.push(req);
      this.waiting.set(tx, req);
      if (opts.timeoutMs !== undefined) {
        req.timer = setTimeout(() => {
          this.cancel(req, new LockTimeoutError(tx, resource));
          this.pump(resource);
        }, opts.timeoutMs);
      }
      this.resolveDeadlocks(tx);
    });
  }

  release(tx: string, resource: string): void {
    const st = this.locks.get(resource);
    if (!st || !st.holders.has(tx)) throw new LockError(`${tx} does not hold ${resource}`);
    st.holders.delete(tx);
    this.held.get(tx)?.delete(resource);
    this.pump(resource);
  }

  /** Aborts a transaction: cancels its pending request and releases everything it holds. */
  releaseAll(tx: string): void {
    this.abort(tx, new LockError(`${tx} was released`));
  }

  holders(resource: string): string[] {
    return [...(this.locks.get(resource)?.holders.keys() ?? [])].sort();
  }

  queue(resource: string): string[] {
    return (this.locks.get(resource)?.queue ?? []).map((r) => r.tx);
  }

  /** L2: tx -> sorted list of txs it waits for. Only waiting txs appear. */
  waitForGraph(): Record<string, string[]> {
    const g: Record<string, string[]> = {};
    for (const tx of [...this.waiting.keys()].sort()) g[tx] = this.edges(tx);
    return g;
  }

  // ---- internals ----

  private state(resource: string): LockState {
    let st = this.locks.get(resource);
    if (!st) {
      st = { holders: new Map(), queue: [] };
      this.locks.set(resource, st);
    }
    return st;
  }

  private compatibleWithHolders(st: LockState, tx: string, mode: LockMode): boolean {
    for (const [h, m] of st.holders) if (h !== tx && !compatible(m, mode)) return false;
    return true;
  }

  private grant(st: LockState, tx: string, resource: string, mode: LockMode): void {
    st.holders.set(tx, mode);
    let set = this.held.get(tx);
    if (!set) this.held.set(tx, (set = new Set()));
    set.add(resource);
  }

  /** Grants queued requests from the head, as long as they are compatible. */
  private pump(resource: string): void {
    const st = this.locks.get(resource);
    if (!st) return;
    while (st.queue.length > 0) {
      const head = st.queue[0] as Request;
      const ok = head.upgrade
        ? st.holders.size === 1 && st.holders.has(head.tx)
        : this.compatibleWithHolders(st, head.tx, head.mode);
      if (!ok) break;
      st.queue.shift();
      this.waiting.delete(head.tx);
      if (head.timer !== undefined) clearTimeout(head.timer);
      this.grant(st, head.tx, resource, head.mode);
      head.resolve();
    }
    if (st.holders.size === 0 && st.queue.length === 0) this.locks.delete(resource);
  }

  /** Removes a pending request from its queue and rejects it. Does not pump. */
  private cancel(req: Request, err: Error): void {
    const st = this.locks.get(req.resource);
    if (st) st.queue = st.queue.filter((r) => r !== req);
    this.waiting.delete(req.tx);
    if (req.timer !== undefined) clearTimeout(req.timer);
    req.reject(err);
  }

  private abort(tx: string, err: Error): void {
    const req = this.waiting.get(tx);
    if (req) {
      this.cancel(req, err);
      this.pump(req.resource); // others queued behind it may now be grantable
    }
    for (const resource of [...(this.held.get(tx) ?? [])]) {
      this.locks.get(resource)?.holders.delete(tx);
      this.pump(resource);
    }
    this.held.delete(tx);
  }

  /** Who `tx` waits for: incompatible holders, plus incompatible requests ahead of it (FIFO). */
  private edges(tx: string): string[] {
    const req = this.waiting.get(tx);
    if (!req) return [];
    const st = this.locks.get(req.resource);
    if (!st) return [];
    const out = new Set<string>();
    for (const [h, m] of st.holders) if (h !== tx && !compatible(m, req.mode)) out.add(h);
    for (const r of st.queue) {
      if (r === req) break;
      if (r.tx !== tx && !compatible(r.mode, req.mode)) out.add(r.tx);
    }
    return [...out].sort();
  }

  /** DFS from `start`. Returns the cycle through `start` as [start, ..., last] where last waits for start. */
  private findCycle(start: string): string[] | null {
    const path: string[] = [];
    const visited = new Set<string>();
    const dfs = (node: string): boolean => {
      path.push(node);
      visited.add(node);
      for (const next of this.edges(node)) {
        if (next === start) return true;
        if (!visited.has(next) && dfs(next)) return true;
      }
      path.pop();
      return false;
    };
    return dfs(start) ? path : null;
  }

  // A new wait only adds edges out of `tx`, so any new cycle must pass through `tx`.
  private resolveDeadlocks(tx: string): void {
    while (this.waiting.has(tx)) {
      const cycle = this.findCycle(tx);
      if (!cycle) return;
      const victim = cycle.reduce((a, b) => ((this.birth.get(b) ?? 0) > (this.birth.get(a) ?? 0) ? b : a));
      this.abort(victim, new DeadlockError(victim, cycle));
    }
  }
}
