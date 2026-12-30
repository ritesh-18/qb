import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

export class NoContextError extends Error {
  override name = 'NoContextError';
  constructor() {
    super('no request context: call this inside run()');
  }
}

/** A typed wrapper around AsyncLocalStorage. */
export class RequestContext<T extends object> {
  private readonly als = new AsyncLocalStorage<T>();

  run<R>(ctx: T, fn: () => R): R {
    return this.als.run(ctx, fn);
  }

  get(): T | undefined {
    return this.als.getStore();
  }

  require(): T {
    const ctx = this.als.getStore();
    if (ctx === undefined) throw new NoContextError();
    return ctx;
  }

  /** Returns a function that always runs in the context that is current *now*. */
  bind<F extends (...args: any[]) => any>(fn: F): F {
    return AsyncLocalStorage.bind(fn);
  }

  /** Runs fn in a copy of the current context with some fields replaced. The parent is never mutated. */
  fork<R>(patch: Partial<T>, fn: () => R): R {
    return this.run({ ...this.require(), ...patch }, fn);
  }
}

// ---------- L3: request runtime ----------

export interface RequestScope {
  requestId: string;
  signal: AbortSignal;
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  level: LogLevel;
  msg: string;
  requestId?: string;
  [field: string]: unknown;
}

export interface RequestRuntimeOptions {
  sink: (entry: LogEntry) => void;
  newId?: () => string;
}

export class RequestRuntime {
  private readonly ctx = new RequestContext<RequestScope>();
  private readonly active = new Map<string, AbortController>();
  private readonly sink: (entry: LogEntry) => void;
  private readonly newId: () => string;

  constructor(options: RequestRuntimeOptions) {
    this.sink = options.sink;
    this.newId = options.newId ?? randomUUID;
  }

  get activeRequests(): number {
    return this.active.size;
  }

  async handle<R>(fn: () => Promise<R> | R, options: { requestId?: string } = {}): Promise<R> {
    const requestId = options.requestId ?? this.newId();
    if (this.active.has(requestId)) throw new Error(`request ${requestId} is already active`);
    const controller = new AbortController();
    this.active.set(requestId, controller);
    try {
      return await this.ctx.run({ requestId, signal: controller.signal }, fn);
    } finally {
      this.active.delete(requestId);
    }
  }

  current(): RequestScope | undefined {
    return this.ctx.get();
  }

  log(level: LogLevel, msg: string, fields: Record<string, unknown> = {}): void {
    const scope = this.ctx.get();
    const entry: LogEntry = { ...fields, level, msg };
    if (scope) entry.requestId = scope.requestId;
    this.sink(entry);
  }

  cancel(requestId: string, reason?: unknown): boolean {
    const controller = this.active.get(requestId);
    if (!controller) return false;
    controller.abort(reason);
    return true;
  }

  /** Runs a child task with its own signal, which aborts when the request's signal aborts. */
  async child<R>(fn: (signal: AbortSignal) => Promise<R> | R): Promise<R> {
    const parent = this.ctx.get();
    if (!parent) throw new NoContextError();
    const controller = new AbortController();
    const onAbort = () => controller.abort(parent.signal.reason);
    if (parent.signal.aborted) onAbort();
    else parent.signal.addEventListener('abort', onAbort, { once: true });
    try {
      return await this.ctx.run({ ...parent, signal: controller.signal }, () => fn(controller.signal));
    } finally {
      parent.signal.removeEventListener('abort', onAbort); // a long request must not collect listeners
    }
  }
}
