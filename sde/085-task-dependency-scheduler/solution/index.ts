export interface Task {
  id: string;
  deps?: string[];
  duration?: number; // L2/L3, default 1
}

export class CycleError extends Error {
  constructor(readonly ids: string[]) {
    super(`dependency cycle among: ${ids.join(', ')}`);
    this.name = 'CycleError';
  }
}

export interface ScheduledTask {
  id: string;
  start: number;
  end: number;
  worker: number;
}

export type TaskStatus = 'succeeded' | 'failed' | 'skipped';

interface Graph {
  ids: string[]; // input order
  index: Map<string, number>;
  deps: Map<string, string[]>;
  dependents: Map<string, string[]>;
  duration: Map<string, number>;
}

function buildGraph(tasks: Task[]): Graph {
  const ids: string[] = [];
  const index = new Map<string, number>();
  const deps = new Map<string, string[]>();
  const dependents = new Map<string, string[]>();
  const duration = new Map<string, number>();
  for (const t of tasks) {
    if (index.has(t.id)) throw new Error(`duplicate task id: ${t.id}`);
    const d = t.duration ?? 1;
    if (!Number.isFinite(d) || d < 0) throw new RangeError(`invalid duration for ${t.id}`);
    index.set(t.id, ids.length);
    ids.push(t.id);
    deps.set(t.id, [...new Set(t.deps ?? [])]);
    dependents.set(t.id, []);
    duration.set(t.id, d);
  }
  for (const id of ids) {
    for (const dep of deps.get(id)!) {
      if (!index.has(dep)) throw new Error(`unknown dependency "${dep}" in task ${id}`);
      dependents.get(dep)!.push(id);
    }
  }
  return { ids, index, deps, dependents, duration };
}

/** A tiny "ready set" that always hands out the task that came first in the input. */
class ReadyQueue {
  private items: number[] = [];
  constructor(private readonly g: Graph) {}
  push(id: string): void {
    const i = this.g.index.get(id)!;
    let lo = 0, hi = this.items.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.items[mid]! < i) lo = mid + 1;
      else hi = mid;
    }
    this.items.splice(lo, 0, i);
  }
  shift(): string | undefined {
    const i = this.items.shift();
    return i === undefined ? undefined : this.g.ids[i];
  }
  get size(): number {
    return this.items.length;
  }
}

// ---------- L1 ----------

/** Kahn's algorithm. Among tasks that are ready at the same time, input order wins. */
export function topoOrder(tasks: Task[]): string[] {
  const g = buildGraph(tasks);
  const indegree = new Map(g.ids.map((id) => [id, g.deps.get(id)!.length]));
  const ready = new ReadyQueue(g);
  for (const id of g.ids) if (indegree.get(id) === 0) ready.push(id);
  const order: string[] = [];
  for (let id = ready.shift(); id !== undefined; id = ready.shift()) {
    order.push(id);
    for (const next of g.dependents.get(id)!) {
      const left = indegree.get(next)! - 1;
      indegree.set(next, left);
      if (left === 0) ready.push(next);
    }
  }
  if (order.length !== g.ids.length) {
    throw new CycleError(g.ids.filter((id) => indegree.get(id)! > 0));
  }
  return order;
}

// ---------- L2 ----------

/** Level = length of the longest chain of dependencies before the task. */
export function levels(tasks: Task[]): string[][] {
  const g = buildGraph(tasks);
  const level = new Map<string, number>();
  for (const id of topoOrder(tasks)) {
    let l = 0;
    for (const d of g.deps.get(id)!) l = Math.max(l, level.get(d)! + 1);
    level.set(id, l);
  }
  const out: string[][] = [];
  for (const id of g.ids) (out[level.get(id)!] ??= []).push(id);
  return out;
}

/**
 * Discrete-event simulation. At each moment: finish every task ending now, then start
 * ready tasks (input order) on free workers (lowest number first), then jump to the next end time.
 */
export function simulate(tasks: Task[], opts: { maxWorkers: number }): { makespan: number; schedule: ScheduledTask[] } {
  if (!Number.isInteger(opts.maxWorkers) || opts.maxWorkers < 1) throw new RangeError('maxWorkers must be >= 1');
  topoOrder(tasks); // validates, throws CycleError
  const g = buildGraph(tasks);
  const indegree = new Map(g.ids.map((id) => [id, g.deps.get(id)!.length]));
  const ready = new ReadyQueue(g);
  for (const id of g.ids) if (indegree.get(id) === 0) ready.push(id);

  const freeWorkers = Array.from({ length: opts.maxWorkers }, (_, i) => i);
  const running: ScheduledTask[] = [];
  const schedule: ScheduledTask[] = [];
  let now = 0;

  while (schedule.length < g.ids.length || running.length > 0) {
    // finish everything that ends at `now`
    for (let i = running.length - 1; i >= 0; i--) {
      const r = running[i]!;
      if (r.end > now) continue;
      running.splice(i, 1);
      freeWorkers.push(r.worker);
      for (const next of g.dependents.get(r.id)!) {
        const left = indegree.get(next)! - 1;
        indegree.set(next, left);
        if (left === 0) ready.push(next);
      }
    }
    freeWorkers.sort((a, b) => a - b);
    // start as much as we can
    while (ready.size > 0 && freeWorkers.length > 0) {
      const id = ready.shift()!;
      const s = { id, start: now, end: now + g.duration.get(id)!, worker: freeWorkers.shift()! };
      running.push(s);
      schedule.push(s);
    }
    if (running.length === 0) break;
    now = Math.min(...running.map((r) => r.end));
  }
  const makespan = schedule.reduce((m, s) => Math.max(m, s.end), 0);
  return { makespan, schedule };
}

// ---------- L3 ----------

/** Longest path by total duration, i.e. the minimum finish time with unlimited workers. */
export function criticalPath(tasks: Task[]): { length: number; path: string[] } {
  const g = buildGraph(tasks);
  const finish = new Map<string, number>();
  const via = new Map<string, string | null>();
  for (const id of topoOrder(tasks)) {
    let best = 0;
    let from: string | null = null;
    for (const d of g.deps.get(id)!) {
      if (from === null || finish.get(d)! > best) {
        best = finish.get(d)!;
        from = d;
      }
    }
    finish.set(id, best + g.duration.get(id)!);
    via.set(id, from);
  }
  let end: string | null = null;
  for (const id of g.ids) if (end === null || finish.get(id)! > finish.get(end)!) end = id;
  const path: string[] = [];
  for (let cur = end; cur !== null; cur = via.get(cur)!) path.unshift(cur);
  return { length: end === null ? 0 : finish.get(end)!, path };
}

/**
 * Run every task with `run(id)`, at most `concurrency` at once, respecting dependencies.
 * A task that rejects is 'failed'; everything downstream of it is 'skipped' and never run.
 */
export async function runAll(
  tasks: Task[],
  run: (id: string) => Promise<void>,
  opts: { concurrency?: number } = {},
): Promise<{ status: Record<string, TaskStatus>; errors: Record<string, unknown> }> {
  const concurrency = opts.concurrency ?? Infinity;
  if (!(concurrency >= 1)) throw new RangeError('concurrency must be >= 1');
  topoOrder(tasks);
  const g = buildGraph(tasks);
  const indegree = new Map(g.ids.map((id) => [id, g.deps.get(id)!.length]));
  const ready = new ReadyQueue(g);
  for (const id of g.ids) if (indegree.get(id) === 0) ready.push(id);

  const status: Record<string, TaskStatus> = {};
  const errors: Record<string, unknown> = {};
  let active = 0;
  let settled = 0;

  const skipDownstream = (id: string) => {
    const stack = [...g.dependents.get(id)!];
    while (stack.length) {
      const d = stack.pop()!;
      if (status[d]) continue;
      status[d] = 'skipped';
      settled++;
      stack.push(...g.dependents.get(d)!);
    }
  };

  return new Promise((resolve) => {
    const pump = () => {
      while (active < concurrency && ready.size > 0) {
        const id = ready.shift()!;
        if (status[id]) continue; // skipped while it was waiting
        active++;
        Promise.resolve()
          .then(() => run(id))
          .then(
            () => {
              status[id] = 'succeeded';
              for (const next of g.dependents.get(id)!) {
                const left = indegree.get(next)! - 1;
                indegree.set(next, left);
                if (left === 0 && !status[next]) ready.push(next);
              }
            },
            (err: unknown) => {
              status[id] = 'failed';
              errors[id] = err;
              skipDownstream(id);
            },
          )
          .finally(() => {
            active--;
            settled++;
            pump();
          });
      }
      if (settled === g.ids.length) resolve({ status, errors });
    };
    pump();
  });
}
