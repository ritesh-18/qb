// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface SagaStep<C> {
  name: string;
  action: (ctx: C) => Promise<void>;
  compensate?: (ctx: C) => Promise<void>; // L2
  retries?: number; // L3
  timeoutMs?: number; // L3
}

export type SagaStatus = 'running' | 'compensating' | 'completed' | 'compensated' | 'failed';

export interface SagaResult {
  status: 'completed' | 'compensated' | 'failed';
  completedSteps: string[];
  compensatedSteps: string[]; // L2
  compensationFailures: string[]; // L2
  failedStep?: string; // L2
  error?: unknown; // L2
}

// L3: what gets persisted after every transition
export interface SagaState<C> {
  status: SagaStatus;
  ctx: C;
  completed: string[];
  compensated: string[];
  compensationFailures: string[];
  failedStep?: string;
}

// L3
export interface SagaStore<C> {
  load(id: string): Promise<SagaState<C> | undefined>;
  save(id: string, state: SagaState<C>): Promise<void>;
}

export interface SagaOptions<C> {
  store?: SagaStore<C>; // L3
  sleep?: (ms: number) => Promise<void>; // L3
  backoffMs?: number; // L3, default 100
}

// L3
export class StepTimeoutError extends Error {
  constructor(readonly step: string, ms: number) {
    super(`step ${step} timed out after ${ms}ms`);
    this.name = 'StepTimeoutError';
  }
}

export class Saga<C> {
  constructor(steps: SagaStep<C>[], options: SagaOptions<C> = {}) {
    throw new Error('TODO');
  }

  run(ctx: C, sagaId?: string): Promise<SagaResult> {
    throw new Error('TODO');
  }

  // L3
  resume(sagaId: string): Promise<SagaResult> {
    throw new Error('TODO');
  }
}
