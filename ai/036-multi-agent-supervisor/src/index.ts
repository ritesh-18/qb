// Write your solution here. Keep exported names and signatures.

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

// handoffs: L2
export type RunResult = { state: SharedState; trace: string[]; handoffs: number };

// ---------- L3 ----------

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

// L2
export class HandoffLimitError extends Error {
  constructor(public readonly trace: string[]) {
    super(`Too many handoffs: ${trace.join(' -> ')}`);
    this.name = 'HandoffLimitError';
  }
}

export class Supervisor {
  constructor(opts: SupervisorOptions) {
    throw new Error('TODO');
  }

  async run(task: string): Promise<RunResult> {
    throw new Error('TODO');
  }

  // L3
  async fanOut(task: string, workerNames: string[], opts: { strategy?: Strategy } = {}): Promise<FanOutResult> {
    throw new Error('TODO');
  }
}
