// Write your solution here. Keep exported names and signatures.
// node:crypto is available (for example createHash('sha256')).

export type Rating = 'up' | 'down';

export interface ResponseRecord {
  id: string;
  promptVersion: string;
  input: string;
  output: string;
}

export interface FeedbackInput {
  responseId: string;
  userId: string;
  rating: Rating;
  comment?: string;
}

export interface VersionStats {
  promptVersion: string;
  responses: number;
  up: number;
  down: number;
  approvalRate: number | null;
}

export interface EvalCase {
  id: string;
  input: string;
  badOutputs: string[];
  comments: string[];
  promptVersions: string[];
  responseIds: string[];
  downvotes: number;
}

// L3
export function normalizeInput(s: string): string {
  throw new Error('TODO');
}

export class FeedbackStore {
  constructor(opts: { now: () => number }) {
    throw new Error('TODO: implement FeedbackStore');
  }

  // L1
  registerResponse(r: ResponseRecord): void {
    throw new Error('TODO');
  }

  record(f: FeedbackInput): void {
    throw new Error('TODO');
  }

  counts(responseId: string): { up: number; down: number } {
    throw new Error('TODO');
  }

  // L2
  byPromptVersion(opts: { since?: number } = {}): VersionStats[] {
    throw new Error('TODO');
  }

  // L3
  evalCases(): EvalCase[] {
    throw new Error('TODO');
  }

  createEvalCases(): EvalCase[] {
    throw new Error('TODO');
  }
}
