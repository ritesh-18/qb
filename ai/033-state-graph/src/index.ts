// Write your solution here. Keep exported names and signatures.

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

// L2
export function appendReducer<T>(current: T[] | undefined, update: T[] | undefined): T[] {
  throw new Error('TODO');
}

// ---------- L3: checkpoints ----------

export type Checkpoint<S> = { step: number; state: S; next: string };

export interface Checkpointer<S> {
  put(threadId: string, cp: Checkpoint<S>): void;
  list(threadId: string): Checkpoint<S>[];
  clear(threadId: string): void;
}

// L3
export class MemoryCheckpointer<S> implements Checkpointer<S> {
  put(threadId: string, cp: Checkpoint<S>): void {
    throw new Error('TODO');
  }

  list(threadId: string): Checkpoint<S>[] {
    throw new Error('TODO');
  }

  clear(threadId: string): void {
    throw new Error('TODO');
  }
}

export class StateGraph<S extends object> {
  constructor(opts: { reducers?: Reducers<S> } = {}) { // reducers: L2
    throw new Error('TODO');
  }

  addNode(name: string, fn: NodeFn<S>): this {
    throw new Error('TODO');
  }

  addEdge(from: string, to: string): this {
    throw new Error('TODO');
  }

  // L2
  addConditionalEdges(from: string, router: Router<S>, pathMap?: Record<string, string>): this {
    throw new Error('TODO');
  }

  // checkpointer: L3
  compile(opts: { checkpointer?: Checkpointer<S>; maxSteps?: number } = {}): CompiledGraph<S> {
    throw new Error('TODO');
  }
}

export class CompiledGraph<S extends object> {
  // threadId: L3
  async invoke(input: S, opts: { threadId?: string } = {}): Promise<S> {
    throw new Error('TODO');
  }

  // L3
  async resume(threadId: string, opts: { fromStep?: number } = {}): Promise<S> {
    throw new Error('TODO');
  }

  // L3
  getHistory(threadId: string): Checkpoint<S>[] {
    throw new Error('TODO');
  }
}
