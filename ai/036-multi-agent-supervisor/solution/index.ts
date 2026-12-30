// Reference solution for 036 · Supervisor multi-agent router.

export const FINISH = 'FINISH';

export type Message = { from: string; content: string };

export type SharedState = {
  task: string;
  messages: Message[];
  data: Record<string, unknown>;
};

export type WorkerOutput = {
  content: string;
  data?: Record<string, unknown>;
  handoff?: string; // L2
  confidence?: number; // L3, default 0.5
};

export type Worker = (state: SharedState) => Promise<WorkerOutput>;
export type Router = (state: SharedState) => Promise<string>;

export type SupervisorOptions = {
  workers: Record<string, Worker>;
  router: Router;
  maxTurns?: number; // default 10
  maxHandoffs?: number; // L2, default 3
};

export type RunResult = { state: SharedState; trace: string[]; handoffs: number };

export type Candidate = { worker: string; value: unknown; confidence: number };
export type Resolver = (key: string, candidates: Candidate[]) => unknown;
export type Strategy = 'highest-confidence' | 'majority' | Resolver;
export type Conflict = { key: string; candidates: Candidate[]; chosen: unknown };

export type FanOutResult = {
  content: string;
  data: Record<string, unknown>;
  conflicts: Conflict[];
  errors: Array<{ worker: string; error: string }>;
};

export class MaxTurnsError extends Error {
  constructor(public readonly trace: string[]) {
    super(`Supervisor did not finish within ${trace.length} turns`);
    this.name = 'MaxTurnsError';
  }
}

export class HandoffLimitError extends Error {
  constructor(public readonly trace: string[]) {
    super(`Too many handoffs: ${trace.join(' -> ')}`);
    this.name = 'HandoffLimitError';
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export class Supervisor {
  private readonly maxTurns: number;
  private readonly maxHandoffs: number;

  constructor(private readonly opts: SupervisorOptions) {
    const names = Object.keys(opts.workers);
    if (names.length === 0) throw new Error('a supervisor needs at least one worker');
    if (names.includes(FINISH)) throw new Error(`"${FINISH}" is a reserved name`);
    this.maxTurns = opts.maxTurns ?? 10;
    this.maxHandoffs = opts.maxHandoffs ?? 3;
  }

  async run(task: string): Promise<RunResult> {
    const state: SharedState = { task, messages: [], data: {} };
    const trace: string[] = [];
    let handoffs = 0;
    let next: string | undefined; // set by a handoff; otherwise ask the router

    for (;;) {
      const name = next ?? (await this.opts.router(structuredClone(state)));
      next = undefined;
      if (name === FINISH) return { state, trace, handoffs };
      const worker = this.worker(name);
      if (trace.length >= this.maxTurns) throw new MaxTurnsError(trace);

      const out = await worker(structuredClone(state));
      trace.push(name);
      state.messages.push({ from: name, content: out.content });
      Object.assign(state.data, out.data ?? {});

      if (out.handoff !== undefined) {
        if (out.handoff !== FINISH) this.worker(out.handoff); // fail fast on a bad name
        handoffs++;
        if (handoffs > this.maxHandoffs) throw new HandoffLimitError(trace);
        next = out.handoff;
      }
    }
  }

  // L3
  async fanOut(task: string, workerNames: string[], opts: { strategy?: Strategy } = {}): Promise<FanOutResult> {
    if (workerNames.length === 0) throw new Error('fanOut needs at least one worker');
    const workers = workerNames.map((n) => this.worker(n));
    const base: SharedState = { task, messages: [], data: {} };
    const settled = await Promise.allSettled(workers.map((w) => w(structuredClone(base))));

    const ok: Array<{ worker: string; out: WorkerOutput }> = [];
    const errors: FanOutResult['errors'] = [];
    settled.forEach((s, i) => {
      const worker = workerNames[i]!;
      if (s.status === 'fulfilled') ok.push({ worker, out: s.value });
      else errors.push({ worker, error: s.reason instanceof Error ? s.reason.message : String(s.reason) });
    });
    if (ok.length === 0) throw new Error(`all workers failed: ${errors.map((e) => e.worker).join(', ')}`);

    // Group every data value by key, in worker order.
    const byKey = new Map<string, Candidate[]>();
    for (const { worker, out } of ok) {
      for (const [key, value] of Object.entries(out.data ?? {})) {
        const list = byKey.get(key) ?? [];
        list.push({ worker, value, confidence: out.confidence ?? 0.5 });
        byKey.set(key, list);
      }
    }

    const data: Record<string, unknown> = {};
    const conflicts: Conflict[] = [];
    const strategy = opts.strategy ?? 'highest-confidence';
    for (const [key, candidates] of byKey) {
      if (candidates.every((c) => same(c.value, candidates[0]!.value))) {
        data[key] = candidates[0]!.value;
        continue;
      }
      const chosen = resolve(strategy, key, candidates);
      data[key] = chosen;
      conflicts.push({ key, candidates, chosen });
    }

    return {
      content: ok.map(({ worker, out }) => `[${worker}] ${out.content}`).join('\n'),
      data,
      conflicts,
      errors,
    };
  }

  private worker(name: string): Worker {
    const w = Object.hasOwn(this.opts.workers, name) ? this.opts.workers[name] : undefined;
    if (!w) throw new Error(`unknown worker "${name}"`);
    return w;
  }
}

function resolve(strategy: Strategy, key: string, candidates: Candidate[]): unknown {
  if (typeof strategy === 'function') return strategy(key, candidates);
  if (strategy === 'highest-confidence') {
    // Strict > keeps the earliest worker on ties.
    return candidates.reduce((best, c) => (c.confidence > best.confidence ? c : best)).value;
  }
  // majority: biggest group of equal values; ties go to the group with the highest
  // single confidence, then to the group seen first.
  const groups: Array<{ value: unknown; count: number; top: number }> = [];
  for (const c of candidates) {
    const g = groups.find((x) => same(x.value, c.value));
    if (g) {
      g.count++;
      g.top = Math.max(g.top, c.confidence);
    } else groups.push({ value: c.value, count: 1, top: c.confidence });
  }
  return groups.reduce((best, g) =>
    g.count > best.count || (g.count === best.count && g.top > best.top) ? g : best,
  ).value;
}
