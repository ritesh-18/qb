// Write your solution here. Keep exported names and signatures.

export type ReActStep =
  | { type: 'action'; thought?: string; action: string; actionInput: string }
  | { type: 'final'; thought?: string; answer: string };

export class ReActParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReActParseError';
  }
}

// L1 (strict format) and L2 (robust to variants): one function.
export function parseReAct(text: string): ReActStep {
  throw new Error('TODO');
}

// ---------- L3 ----------

export type Tool = (input: string) => Promise<string> | string;

export type ReActTraceStep = {
  thought: string;
  action: string;
  actionInput: string;
  observation: string;
};

export type ReActOptions = {
  llm: (prompt: string) => Promise<string>;
  tools: Record<string, Tool>;
  question: string;
  maxSteps?: number; // default 8
  maxObservationChars?: number; // default 2000
};

export class MaxStepsError extends Error {
  constructor(public readonly steps: ReActTraceStep[]) {
    super(`Agent did not finish within ${steps.length} steps`);
    this.name = 'MaxStepsError';
  }
}

export const PARSE_ERROR_OBSERVATION =
  'Error: could not parse your output. Reply with "Action:" and "Action Input:", or with "Final Answer:".';

// L3
export function truncateObservation(obs: string, max: number): string {
  throw new Error('TODO');
}

// L3
export function renderScratchpad(steps: ReActTraceStep[]): string {
  throw new Error('TODO');
}

// L3
export async function runReAct(
  opts: ReActOptions,
): Promise<{ answer: string; steps: ReActTraceStep[] }> {
  throw new Error('TODO');
}
