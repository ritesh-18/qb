export interface SagaStep<C> {
  name: string;
  action: (ctx: C) => Promise<void>;
  compensate?: (ctx: C) => Promise<void>;
  retries?: number;
  timeoutMs?: number;
}

export type SagaStatus = 'running' | 'compensating' | 'completed' | 'compensated' | 'failed';

export interface SagaResult {
  status: 'completed' | 'compensated' | 'failed';
  completedSteps: string[];
  compensatedSteps: string[];
  compensationFailures: string[];
  failedStep?: string;
  error?: unknown;
}

export interface SagaState<C> {
  status: SagaStatus;
  ctx: C;
  completed: string[];
  compensated: string[];
  compensationFailures: string[];
  failedStep?: string;
}

export interface SagaStore<C> {
  load(id: string): Promise<SagaState<C> | undefined>;
  save(id: string, state: SagaState<C>): Promise<void>;
}

export interface SagaOptions<C> {
  store?: SagaStore<C>;
  sleep?: (ms: number) => Promise<void>;
  backoffMs?: number;
}

export class StepTimeoutError extends Error {
  constructor(readonly step: string, ms: number) {
    super(`step ${step} timed out after ${ms}ms`);
    this.name = 'StepTimeoutError';
  }
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class Saga<C> {
  private readonly store?: SagaStore<C>;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly backoffMs: number;

  constructor(private readonly steps: SagaStep<C>[], options: SagaOptions<C> = {}) {
    const names = new Set<string>();
    for (const s of steps) {
      if (names.has(s.name)) throw new Error(`duplicate step name ${s.name}`);
      names.add(s.name);
    }
    this.store = options.store;
    this.sleep = options.sleep ?? realSleep;
    this.backoffMs = options.backoffMs ?? 100;
  }

  async run(ctx: C, sagaId?: string): Promise<SagaResult> {
    if (this.store) {
      if (sagaId === undefined) throw new Error('sagaId is required when a store is configured');
      if (await this.store.load(sagaId)) throw new Error(`saga ${sagaId} already exists`);
    }
    const state: SagaState<C> = { status: 'running', ctx, completed: [], compensated: [], compensationFailures: [] };
    await this.persist(sagaId, state);
    return this.drive(state, sagaId);
  }

  async resume(sagaId: string): Promise<SagaResult> {
    if (!this.store) throw new Error('resume needs a store');
    const state = await this.store.load(sagaId);
    if (!state) throw new Error(`unknown saga ${sagaId}`);
    return this.drive(state, sagaId);
  }

  /** Moves the state machine forward from wherever it is. */
  private async drive(state: SagaState<C>, id: string | undefined): Promise<SagaResult> {
    let error: unknown;
    if (state.status === 'running') {
      for (const step of this.steps.slice(state.completed.length)) {
        try {
          await this.runWithRetries(step, state.ctx);
        } catch (err) {
          error = err;
          state.status = 'compensating';
          state.failedStep = step.name;
          await this.persist(id, state);
          break;
        }
        state.completed.push(step.name);
        await this.persist(id, state);
      }
      if (state.status === 'running') {
        state.status = 'completed';
        await this.persist(id, state);
      }
    }
    if (state.status === 'compensating') {
      const todo = state.completed.filter((n) => !state.compensated.includes(n)).reverse();
      for (const name of todo) {
        const step = this.steps.find((s) => s.name === name)!;
        if (step.compensate) {
          try {
            await step.compensate(state.ctx);
          } catch {
            // Keep going: undo as much as possible, then flag for a human.
            state.compensationFailures.push(name);
          }
        }
        state.compensated.push(name);
        await this.persist(id, state);
      }
      state.status = state.compensationFailures.length ? 'failed' : 'compensated';
      await this.persist(id, state);
    }
    return {
      status: state.status as SagaResult['status'],
      completedSteps: [...state.completed],
      compensatedSteps: state.compensated.filter(
        (n) => !state.compensationFailures.includes(n) && this.steps.find((s) => s.name === n)?.compensate,
      ),
      compensationFailures: [...state.compensationFailures],
      ...(state.failedStep !== undefined ? { failedStep: state.failedStep } : {}),
      ...(error !== undefined ? { error } : {}),
    };
  }

  private async runWithRetries(step: SagaStep<C>, ctx: C): Promise<void> {
    const attempts = 1 + (step.retries ?? 0);
    for (let i = 1; ; i++) {
      try {
        await this.withTimeout(step, ctx);
        return;
      } catch (err) {
        if (i >= attempts) throw err;
        await this.sleep(this.backoffMs * 2 ** (i - 1));
      }
    }
  }

  private withTimeout(step: SagaStep<C>, ctx: C): Promise<void> {
    const ms = step.timeoutMs;
    if (ms === undefined) return step.action(ctx);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new StepTimeoutError(step.name, ms)), ms);
    });
    return Promise.race([step.action(ctx), timeout]).finally(() => clearTimeout(timer));
  }

  private async persist(id: string | undefined, state: SagaState<C>): Promise<void> {
    if (!this.store || id === undefined) return;
    // Save a copy so later in-memory changes don't leak into the "database".
    await this.store.save(id, structuredClone(state));
  }
}
