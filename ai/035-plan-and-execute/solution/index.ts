// Reference solution for 035 · Plan-and-execute agent.

export type PlanStep = { id: string; task: string; dependsOn?: string[] };

export type PlannerInput = {
  goal: string;
  completed: Record<string, string>;
  failure?: { stepId: string; error: string };
};

export type Planner = (input: PlannerInput) => Promise<PlanStep[]>;
export type Executor = (step: PlanStep, results: Record<string, string>) => Promise<string>;

export type PlanOptions = {
  goal: string;
  planner: Planner;
  executor: Executor;
  maxReplans?: number; // L2, default 2
  concurrency?: number; // L3, default 1
};

export type PlanResult = {
  results: Record<string, string>;
  order: string[];
  replans: number;
};

export class PlanFailedError extends Error {
  constructor(
    public readonly stepId: string,
    public readonly reason: string,
    public readonly results: Record<string, string>,
  ) {
    super(`Plan failed at step "${stepId}": ${reason}`);
    this.name = 'PlanFailedError';
  }
}

/**
 * Throws on duplicate ids, unknown dependencies and cycles.
 * Dependencies may point at steps already completed in an earlier plan.
 */
export function validatePlan(steps: PlanStep[], completed: ReadonlySet<string> = new Set()): void {
  const byId = new Map<string, PlanStep>();
  for (const s of steps) {
    if (byId.has(s.id)) throw new Error(`duplicate step id "${s.id}"`);
    byId.set(s.id, s);
  }
  for (const s of steps) {
    for (const d of s.dependsOn ?? []) {
      if (!byId.has(d) && !completed.has(d)) throw new Error(`step "${s.id}" has unknown dependency "${d}"`);
    }
  }
  // Depth-first search with three colours: 0 = new, 1 = on the current path, 2 = finished.
  const colour = new Map<string, 0 | 1 | 2>();
  const visit = (id: string, path: string[]): void => {
    const c = colour.get(id) ?? 0;
    if (c === 2) return;
    if (c === 1) throw new Error(`dependency cycle: ${[...path, id].join(' -> ')}`);
    colour.set(id, 1);
    for (const d of byId.get(id)?.dependsOn ?? []) if (byId.has(d)) visit(d, [...path, id]);
    colour.set(id, 2);
  };
  for (const s of steps) visit(s.id, []);
}

type Outcome = { id: string; ok: true; value: string } | { id: string; ok: false; error: string };

export async function planAndExecute(opts: PlanOptions): Promise<PlanResult> {
  const maxReplans = opts.maxReplans ?? 2;
  const concurrency = Math.max(1, opts.concurrency ?? 1);
  const results: Record<string, string> = {};
  const order: string[] = [];
  let replans = 0;

  let plan = await opts.planner({ goal: opts.goal, completed: {} });
  if (plan.length === 0) throw new Error('planner returned an empty plan');
  validatePlan(plan);

  for (;;) {
    const failure = await runPlan(plan, opts.executor, concurrency, results, order);
    if (!failure) return { results, order, replans };

    if (replans >= maxReplans) throw new PlanFailedError(failure.id, failure.error, { ...results });
    replans++;
    plan = await opts.planner({
      goal: opts.goal,
      completed: { ...results },
      failure: { stepId: failure.id, error: failure.error },
    });
    // Steps already done in an earlier plan are skipped, not re-run.
    validatePlan(plan, new Set(Object.keys(results)));
  }
}

/** Runs one plan. Returns the first failure, or undefined when every step succeeded. */
async function runPlan(
  plan: PlanStep[],
  executor: Executor,
  concurrency: number,
  results: Record<string, string>,
  order: string[],
): Promise<{ id: string; error: string } | undefined> {
  const todo = plan.filter((s) => !(s.id in results));
  const running = new Map<string, Promise<Outcome>>();
  let failure: { id: string; error: string } | undefined;

  const ready = () =>
    todo.filter((s) => !running.has(s.id) && (s.dependsOn ?? []).every((d) => d in results));

  while (todo.length > 0 || running.size > 0) {
    // Stop starting new work after a failure; let running steps finish.
    if (!failure) {
      for (const step of ready()) {
        if (running.size >= concurrency) break;
        order.push(step.id);
        const p = executor(step, { ...results }).then(
          (value): Outcome => ({ id: step.id, ok: true, value }),
          (err): Outcome => ({ id: step.id, ok: false, error: err instanceof Error ? err.message : String(err) }),
        );
        running.set(step.id, p);
      }
    }
    if (running.size === 0) break; // after a failure, nothing left in flight

    const done = await Promise.race(running.values());
    running.delete(done.id);
    todo.splice(todo.findIndex((s) => s.id === done.id), 1);
    if (done.ok) results[done.id] = done.value;
    else failure ??= { id: done.id, error: done.error };
  }
  return failure;
}
