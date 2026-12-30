// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.
// Tip: `import { randomUUID } from 'node:crypto'` gives you instance ids.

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
  save(id: string, json: string): void {
    throw new Error('TODO');
  }
  load(id: string): string | undefined {
    throw new Error('TODO');
  }
  ids(): string[] {
    throw new Error('TODO');
  }
}

export class WorkflowEngine {
  constructor(opts?: { store?: WorkflowStore; now?: () => number; maxSteps?: number }) {
    throw new Error('TODO: implement WorkflowEngine');
  }

  // L1
  define(def: WorkflowDef): void {
    throw new Error('TODO');
  }

  async start(workflowId: string, input?: Ctx): Promise<RunResult> {
    throw new Error('TODO');
  }

  // L3
  get(instanceId: string): RunResult | undefined {
    throw new Error('TODO');
  }

  async resumeDue(): Promise<RunResult[]> {
    throw new Error('TODO');
  }
}
