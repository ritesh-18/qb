// Reference solution for 033 · Mini LangGraph: state graph.

export const START = '__start__';
export const END = '__end__';

export type NodeFn<S> = (state: S) => Partial<S> | Promise<Partial<S>>;
export type Reducer<V> = (current: V, update: V) => V;
export type Reducers<S> = { [K in keyof S]?: Reducer<S[K]> };
export type Router<S> = (state: S) => string;

export class GraphRecursionError extends Error {
  constructor(limit: number) {
    super(`Graph exceeded maxSteps (${limit}) without reaching END`);
    this.name = 'GraphRecursionError';
  }
}

/** Ready-made reducer for list channels such as `messages`. */
export function appendReducer<T>(current: T[] | undefined, update: T[] | undefined): T[] {
  return [...(current ?? []), ...(update ?? [])];
}

// ---------- L3: checkpoints ----------

export type Checkpoint<S> = { step: number; state: S; next: string };

export interface Checkpointer<S> {
  put(threadId: string, cp: Checkpoint<S>): void;
  list(threadId: string): Checkpoint<S>[];
  clear(threadId: string): void;
}

export class MemoryCheckpointer<S> implements Checkpointer<S> {
  private store = new Map<string, Checkpoint<S>[]>();

  put(threadId: string, cp: Checkpoint<S>): void {
    const list = this.store.get(threadId) ?? [];
    list.push(structuredClone(cp)); // a snapshot must not change when the live state does
    this.store.set(threadId, list);
  }

  list(threadId: string): Checkpoint<S>[] {
    return (this.store.get(threadId) ?? []).map((c) => structuredClone(c));
  }

  clear(threadId: string): void {
    this.store.delete(threadId);
  }
}

type Edge<S> =
  | { kind: 'static'; to: string }
  | { kind: 'conditional'; router: Router<S>; pathMap?: Record<string, string> };

export class StateGraph<S extends object> {
  private nodes = new Map<string, NodeFn<S>>();
  private edges = new Map<string, Edge<S>>();

  constructor(private readonly opts: { reducers?: Reducers<S> } = {}) {}

  addNode(name: string, fn: NodeFn<S>): this {
    if (name === START || name === END) throw new Error(`"${name}" is a reserved node name`);
    if (this.nodes.has(name)) throw new Error(`duplicate node "${name}"`);
    this.nodes.set(name, fn);
    return this;
  }

  addEdge(from: string, to: string): this {
    this.setEdge(from, { kind: 'static', to });
    return this;
  }

  // L2
  addConditionalEdges(from: string, router: Router<S>, pathMap?: Record<string, string>): this {
    this.setEdge(from, { kind: 'conditional', router, pathMap });
    return this;
  }

  private setEdge(from: string, edge: Edge<S>): void {
    if (this.edges.has(from)) throw new Error(`node "${from}" already has an outgoing edge`);
    this.edges.set(from, edge);
  }

  compile(opts: { checkpointer?: Checkpointer<S>; maxSteps?: number } = {}): CompiledGraph<S> {
    const known = (n: string) => n === END || this.nodes.has(n);
    if (!this.edges.has(START)) throw new Error('graph has no entry: add an edge from START');
    for (const [from, edge] of this.edges) {
      if (from !== START && !this.nodes.has(from)) throw new Error(`unknown node "${from}"`);
      if (edge.kind === 'static' && !known(edge.to)) throw new Error(`unknown node "${edge.to}"`);
      if (edge.kind === 'conditional' && edge.pathMap) {
        for (const to of Object.values(edge.pathMap)) {
          if (!known(to)) throw new Error(`unknown node "${to}"`);
        }
      }
    }
    return new CompiledGraph(
      new Map(this.nodes),
      new Map(this.edges),
      this.opts.reducers ?? {},
      opts.checkpointer,
      opts.maxSteps ?? 25,
    );
  }
}

export class CompiledGraph<S extends object> {
  constructor(
    private readonly nodes: Map<string, NodeFn<S>>,
    private readonly edges: Map<string, Edge<S>>,
    private readonly reducers: Reducers<S>,
    private readonly checkpointer: Checkpointer<S> | undefined,
    private readonly maxSteps: number,
  ) {}

  async invoke(input: S, opts: { threadId?: string } = {}): Promise<S> {
    const state = structuredClone(input);
    const first = this.nextAfter(START, state);
    if (opts.threadId !== undefined) {
      this.requireCheckpointer().clear(opts.threadId);
      this.checkpointer!.put(opts.threadId, { step: 0, state, next: first });
    }
    return this.run(state, first, 0, opts.threadId);
  }

  // L3
  async resume(threadId: string, opts: { fromStep?: number } = {}): Promise<S> {
    const history = this.requireCheckpointer().list(threadId);
    if (history.length === 0) throw new Error(`no checkpoint for thread "${threadId}"`);
    let cp: Checkpoint<S> | undefined;
    if (opts.fromStep === undefined) {
      cp = history[history.length - 1];
    } else {
      cp = history.find((c) => c.step === opts.fromStep);
      if (!cp) throw new Error(`no checkpoint at step ${opts.fromStep}`);
      // Time travel: drop the later history, the run below rewrites it.
      this.checkpointer!.clear(threadId);
      for (const c of history) if (c.step <= cp.step) this.checkpointer!.put(threadId, c);
    }
    if (cp!.next === END) return cp!.state;
    return this.run(cp!.state, cp!.next, cp!.step, threadId);
  }

  // L3
  getHistory(threadId: string): Checkpoint<S>[] {
    return this.requireCheckpointer().list(threadId);
  }

  private async run(state: S, node: string, step: number, threadId?: string): Promise<S> {
    let current = node;
    while (current !== END) {
      if (step >= this.maxSteps) throw new GraphRecursionError(this.maxSteps);
      const fn = this.nodes.get(current)!;
      const update = await fn(structuredClone(state));
      state = this.merge(state, update ?? {});
      step++;
      const next = this.nextAfter(current, state);
      if (threadId !== undefined) this.checkpointer!.put(threadId, { step, state, next });
      current = next;
    }
    return state;
  }

  private merge(state: S, update: Partial<S>): S {
    const out = { ...state };
    for (const key of Object.keys(update) as Array<keyof S>) {
      const reducer = this.reducers[key];
      const value = update[key] as S[keyof S];
      out[key] = reducer ? reducer(state[key], value) : value;
    }
    return out;
  }

  private nextAfter(node: string, state: S): string {
    const edge = this.edges.get(node);
    if (!edge) throw new Error(`node "${node}" has no outgoing edge`);
    if (edge.kind === 'static') return edge.to;
    const key = edge.router(state);
    const target = edge.pathMap ? edge.pathMap[key] : key;
    if (target === undefined || (target !== END && !this.nodes.has(target))) {
      throw new Error(`router from "${node}" returned unknown node "${key}"`);
    }
    return target;
  }

  private requireCheckpointer(): Checkpointer<S> {
    if (!this.checkpointer) throw new Error('this graph was compiled without a checkpointer');
    return this.checkpointer;
  }
}
