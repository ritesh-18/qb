import { randomUUID } from 'node:crypto';

/** Workflow data. Must be JSON-serialisable so it can be persisted (L3). */
export type Ctx = Record<string, unknown>;

export type Next = string | null | ((ctx: Ctx) => string | null);

export type StepDef =
  | { type?: 'task'; run: (ctx: Ctx) => void | Promise<void>; next?: Next }
  | { type: 'parallel'; branches: string[]; next?: string | null } // L2
  | { type: 'wait'; ms: number; next?: string | null }; // L3

export interface WorkflowDef {
  id: string;
  version?: number; // L3, default 1
  start: string;
  steps: Record<string, StepDef>;
}

export type RunStatus = 'running' | 'completed' | 'failed' | 'waiting';

export interface RunResult {
  instanceId: string;
  workflowId: string;
  version: number;
  status: RunStatus;
  ctx: Ctx;
  path: string[];
  error?: string;
  failedStep?: string;
  wakeAt?: number; // L3, when status is 'waiting'
}

export class WorkflowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkflowError';
  }
}

/** L3: where instances live between steps. Values are JSON strings. */
export interface WorkflowStore {
  save(instanceId: string, json: string): void;
  load(instanceId: string): string | undefined;
  ids(): string[];
}

export class MemoryStore implements WorkflowStore {
  private readonly data = new Map<string, string>();
  save(id: string, json: string): void {
    this.data.set(id, json);
  }
  load(id: string): string | undefined {
    return this.data.get(id);
  }
  ids(): string[] {
    return [...this.data.keys()];
  }
}

interface Instance extends RunResult {
  current: string | null; // the next step to run
}

export class WorkflowEngine {
  private readonly defs = new Map<string, Map<number, WorkflowDef>>();
  private readonly store: WorkflowStore;
  private readonly now: () => number;
  private readonly maxSteps: number;

  constructor(opts: { store?: WorkflowStore; now?: () => number; maxSteps?: number } = {}) {
    this.store = opts.store ?? new MemoryStore();
    this.now = opts.now ?? Date.now;
    this.maxSteps = opts.maxSteps ?? 1000;
  }

  // ---------- L1 ----------

  define(def: WorkflowDef): void {
    const version = def.version ?? 1;
    if (!Number.isInteger(version) || version < 1) throw new WorkflowError('version must be a positive integer');
    const versions = this.defs.get(def.id) ?? new Map<number, WorkflowDef>();
    if (versions.has(version)) throw new WorkflowError(`${def.id} v${version} is already defined`);
    const has = (name: string) => Object.prototype.hasOwnProperty.call(def.steps, name);
    if (!has(def.start)) throw new WorkflowError(`unknown step "${def.start}" (start)`);
    for (const [name, step] of Object.entries(def.steps)) {
      if (typeof step.next === 'string' && !has(step.next)) throw new WorkflowError(`unknown step "${step.next}" after ${name}`);
      if (step.type === 'parallel') {
        if (step.branches.length === 0) throw new WorkflowError(`parallel step ${name} has no branches`);
        for (const b of step.branches) {
          const target = def.steps[b];
          if (!has(b)) throw new WorkflowError(`unknown step "${b}" in ${name}`);
          if (target!.type === 'parallel' || target!.type === 'wait') throw new WorkflowError(`branch ${b} must be a task step`);
        }
      }
      if (step.type === 'wait' && !(step.ms >= 0)) throw new WorkflowError(`wait step ${name} needs ms >= 0`);
    }
    versions.set(version, { ...def, version });
    this.defs.set(def.id, versions);
  }

  /** Starts a new instance of the latest version and runs it until it completes, fails or waits. */
  async start(workflowId: string, input: Ctx = {}): Promise<RunResult> {
    const versions = this.defs.get(workflowId);
    if (!versions) throw new WorkflowError(`unknown workflow ${workflowId}`);
    const version = Math.max(...versions.keys());
    const def = versions.get(version)!;
    const inst: Instance = {
      instanceId: randomUUID(),
      workflowId,
      version,
      status: 'running',
      ctx: structuredClone(input),
      path: [],
      current: def.start,
    };
    return this.drive(inst, def);
  }

  // ---------- L3 ----------

  get(instanceId: string): RunResult | undefined {
    const json = this.store.load(instanceId);
    return json ? publicView(JSON.parse(json) as Instance) : undefined;
  }

  /** Continue every waiting instance whose timer is due. Works after a restart with a fresh engine. */
  async resumeDue(): Promise<RunResult[]> {
    const t = this.now();
    const results: RunResult[] = [];
    for (const id of this.store.ids()) {
      const inst = JSON.parse(this.store.load(id)!) as Instance;
      if (inst.status !== 'waiting' || inst.wakeAt === undefined || inst.wakeAt > t) continue;
      const def = this.defs.get(inst.workflowId)?.get(inst.version);
      if (!def) throw new WorkflowError(`${inst.workflowId} v${inst.version} is not defined`);
      delete inst.wakeAt;
      inst.status = 'running';
      results.push(await this.drive(inst, def));
    }
    return results;
  }

  // ---------- the interpreter ----------

  private async drive(inst: Instance, def: WorkflowDef): Promise<RunResult> {
    let steps = 0;
    while (inst.current !== null) {
      const name = inst.current;
      const step = def.steps[name];
      if (!step) return this.fail(inst, name, `unknown step "${name}"`);
      if (++steps > this.maxSteps) return this.fail(inst, name, `step limit of ${this.maxSteps} exceeded`);
      inst.path.push(name);

      if (step.type === 'wait') {
        inst.current = step.next ?? null;
        inst.status = 'waiting';
        inst.wakeAt = this.now() + step.ms;
        this.persist(inst);
        return publicView(inst);
      }

      try {
        if (step.type === 'parallel') {
          const results = await Promise.allSettled(
            step.branches.map(async (b) => {
              const branch = def.steps[b] as { run: (ctx: Ctx) => void | Promise<void> };
              await branch.run(inst.ctx);
            }),
          );
          inst.path.push(...step.branches);
          const failedAt = results.findIndex((r) => r.status === 'rejected');
          if (failedAt !== -1) {
            const reason = (results[failedAt] as PromiseRejectedResult).reason;
            return this.fail(inst, step.branches[failedAt]!, messageOf(reason));
          }
          inst.current = step.next ?? null;
        } else {
          await step.run(inst.ctx);
          inst.current = typeof step.next === 'function' ? step.next(inst.ctx) : (step.next ?? null);
        }
      } catch (err) {
        return this.fail(inst, name, messageOf(err));
      }
      this.persist(inst); // checkpoint after every step
    }
    inst.status = 'completed';
    this.persist(inst);
    return publicView(inst);
  }

  private fail(inst: Instance, step: string, error: string): RunResult {
    inst.status = 'failed';
    inst.failedStep = step;
    inst.error = error;
    inst.current = null;
    this.persist(inst);
    return publicView(inst);
  }

  private persist(inst: Instance): void {
    this.store.save(inst.instanceId, JSON.stringify(inst));
  }
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function publicView(inst: Instance): RunResult {
  const { current: _current, ...rest } = inst;
  return structuredClone(rest);
}
