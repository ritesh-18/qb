// Write your solution here. Keep exported names and signatures.

export type PlanStep = { id: string; task: string; dependsOn?: string[] }; // dependsOn: L3

export type PlannerInput = {
  goal: string;
  completed: Record<string, string>;
  failure?: { stepId: string; error: string }; // L2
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

// L2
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

// L1: duplicates. L3: unknown dependencies and cycles.
export function validatePlan(steps: PlanStep[], completed: ReadonlySet<string> = new Set()): void {
  throw new Error('TODO');
}

export async function planAndExecute(opts: PlanOptions): Promise<PlanResult> {
  throw new Error('TODO');
}
