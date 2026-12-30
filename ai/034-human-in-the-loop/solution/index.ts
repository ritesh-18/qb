// Reference solution for 034 · Interrupts and approvals (human in the loop).

export type NodeSpec<S> = {
  name: string;
  run: (state: S) => Partial<S> | Promise<Partial<S>>;
};

export type Decision<S> =
  | { type: 'approve'; actor?: string }
  | { type: 'edit'; patch: Partial<S>; actor?: string }
  | { type: 'reject'; reason?: string; actor?: string };

export type RunResult<S> =
  | { status: 'done'; state: S }
  | { status: 'interrupted'; state: S; node: string }
  | { status: 'rejected'; state: S; node: string; reason?: string }
  | { status: 'expired'; state: S; node: string };

export type AuditAction = 'interrupt' | 'approve' | 'edit' | 'reject' | 'expire';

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
  onReject?: NodeSpec<S>;
  now?: () => number;
  timeoutMs?: number;
};

type Pending<S> = { index: number; state: S; since: number };

export class ApprovalWorkflow<S extends object> {
  private readonly nodes: NodeSpec<S>[];
  private readonly interruptBefore: Set<string>;
  private readonly now: () => number;
  private readonly pending = new Map<string, Pending<S>>();
  private readonly log = new Map<string, AuditEntry[]>();

  constructor(private readonly opts: WorkflowOptions<S>) {
    const names = new Set<string>();
    for (const n of opts.nodes) {
      if (names.has(n.name)) throw new Error(`duplicate node "${n.name}"`);
      names.add(n.name);
    }
    for (const n of opts.interruptBefore ?? []) {
      if (!names.has(n)) throw new Error(`unknown node "${n}" in interruptBefore`);
    }
    this.nodes = [...opts.nodes];
    this.interruptBefore = new Set(opts.interruptBefore ?? []);
    this.now = opts.now ?? Date.now;
  }

  async start(threadId: string, input: S): Promise<RunResult<S>> {
    if (this.pending.has(threadId)) throw new Error(`thread "${threadId}" is already waiting for approval`);
    return this.runFrom(threadId, 0, structuredClone(input), false);
  }

  async resume(threadId: string, decision: Decision<S>): Promise<RunResult<S>> {
    const p = this.pending.get(threadId);
    if (!p) throw new Error(`no pending approval for thread "${threadId}"`);
    const node = this.nodes[p.index]!.name;

    // L3: a late decision is not applied. The request expires instead.
    if (this.isExpired(p)) return this.expire(threadId, p);

    this.pending.delete(threadId);
    const base = { threadId, node, ...(decision.actor !== undefined && { actor: decision.actor }) };

    if (decision.type === 'reject') {
      this.record({ ...base, action: 'reject', ...(decision.reason !== undefined && { reason: decision.reason }) });
      const state = await this.runRejectPath(p.state);
      return decision.reason === undefined
        ? { status: 'rejected', state, node }
        : { status: 'rejected', state, node, reason: decision.reason };
    }

    let state = p.state;
    if (decision.type === 'edit') {
      this.record({ ...base, action: 'edit', patch: structuredClone(decision.patch) });
      state = { ...state, ...decision.patch };
    } else {
      this.record({ ...base, action: 'approve' });
    }
    // `true`: the node at p.index is approved, so don't interrupt before it again.
    return this.runFrom(threadId, p.index, state, true);
  }

  getPending(threadId: string): { node: string; state: S; since: number } | undefined {
    const p = this.pending.get(threadId);
    if (!p) return undefined;
    return { node: this.nodes[p.index]!.name, state: structuredClone(p.state), since: p.since };
  }

  // L3
  async expireStale(): Promise<string[]> {
    const expired: string[] = [];
    for (const [threadId, p] of [...this.pending]) {
      if (this.isExpired(p)) {
        await this.expire(threadId, p);
        expired.push(threadId);
      }
    }
    return expired;
  }

  // L3
  audit(threadId: string): AuditEntry[] {
    return (this.log.get(threadId) ?? []).map((e) => structuredClone(e));
  }

  private async runFrom(threadId: string, start: number, state: S, approvedFirst: boolean): Promise<RunResult<S>> {
    for (let i = start; i < this.nodes.length; i++) {
      const node = this.nodes[i]!;
      const alreadyApproved = approvedFirst && i === start;
      if (this.interruptBefore.has(node.name) && !alreadyApproved) {
        const since = this.now();
        this.pending.set(threadId, { index: i, state, since });
        this.record({ threadId, node: node.name, action: 'interrupt' });
        return { status: 'interrupted', state: structuredClone(state), node: node.name };
      }
      state = { ...state, ...(await node.run(structuredClone(state))) };
    }
    return { status: 'done', state };
  }

  private async runRejectPath(state: S): Promise<S> {
    if (!this.opts.onReject) return state;
    return { ...state, ...(await this.opts.onReject.run(structuredClone(state))) };
  }

  private isExpired(p: Pending<S>): boolean {
    return this.opts.timeoutMs !== undefined && this.now() - p.since > this.opts.timeoutMs;
  }

  private async expire(threadId: string, p: Pending<S>): Promise<RunResult<S>> {
    this.pending.delete(threadId);
    const node = this.nodes[p.index]!.name;
    this.record({ threadId, node, action: 'expire', reason: 'timeout' });
    const state = await this.runRejectPath(p.state);
    return { status: 'expired', state, node };
  }

  private record(entry: Omit<AuditEntry, 'at'>): void {
    const list = this.log.get(entry.threadId) ?? [];
    list.push({ at: this.now(), ...entry });
    this.log.set(entry.threadId, list);
  }
}
