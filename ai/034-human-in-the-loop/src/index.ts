// Write your solution here. Keep exported names and signatures.

export type NodeSpec<S> = {
  name: string;
  run: (state: S) => Partial<S> | Promise<Partial<S>>;
};

export type Decision<S> =
  | { type: 'approve'; actor?: string }
  | { type: 'edit'; patch: Partial<S>; actor?: string } // L2
  | { type: 'reject'; reason?: string; actor?: string }; // L2

export type RunResult<S> =
  | { status: 'done'; state: S }
  | { status: 'interrupted'; state: S; node: string }
  | { status: 'rejected'; state: S; node: string; reason?: string } // L2
  | { status: 'expired'; state: S; node: string }; // L3

export type AuditAction = 'interrupt' | 'approve' | 'edit' | 'reject' | 'expire';

// L3
export type AuditEntry = {
  at: number;
  threadId: string;
  node: string;
  action: AuditAction;
  actor?: string;
  reason?: string;
  patch?: unknown;
};

export type WorkflowOptions<S> = {
  nodes: NodeSpec<S>[];
  interruptBefore?: string[];
  onReject?: NodeSpec<S>; // L2
  now?: () => number; // L3, default Date.now
  timeoutMs?: number; // L3
};

export class ApprovalWorkflow<S extends object> {
  constructor(opts: WorkflowOptions<S>) {
    throw new Error('TODO');
  }

  async start(threadId: string, input: S): Promise<RunResult<S>> {
    throw new Error('TODO');
  }

  async resume(threadId: string, decision: Decision<S>): Promise<RunResult<S>> {
    throw new Error('TODO');
  }

  getPending(threadId: string): { node: string; state: S; since: number } | undefined {
    throw new Error('TODO');
  }

  // L3
  async expireStale(): Promise<string[]> {
    throw new Error('TODO');
  }

  // L3
  audit(threadId: string): AuditEntry[] {
    throw new Error('TODO');
  }
}
