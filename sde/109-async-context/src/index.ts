// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.
// Hint: import { AsyncLocalStorage } from 'node:async_hooks';

export class NoContextError extends Error {
  override name = 'NoContextError';
  constructor() {
    super('no request context: call this inside run()');
  }
}

export class RequestContext<T extends object> {
  run<R>(ctx: T, fn: () => R): R {
    throw new Error('TODO');
  }

  get(): T | undefined {
    throw new Error('TODO');
  }

  require(): T {
    throw new Error('TODO');
  }

  // L2
  bind<F extends (...args: any[]) => any>(fn: F): F {
    throw new Error('TODO');
  }

  // L2
  fork<R>(patch: Partial<T>, fn: () => R): R {
    throw new Error('TODO');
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
  newId?: () => string; // default: crypto.randomUUID
}

export class RequestRuntime {
  constructor(options: RequestRuntimeOptions) {
    throw new Error('TODO: implement RequestRuntime');
  }

  get activeRequests(): number {
    throw new Error('TODO');
  }

  handle<R>(fn: () => Promise<R> | R, options: { requestId?: string } = {}): Promise<R> {
    throw new Error('TODO');
  }

  current(): RequestScope | undefined {
    throw new Error('TODO');
  }

  log(level: LogLevel, msg: string, fields: Record<string, unknown> = {}): void {
    throw new Error('TODO');
  }

  cancel(requestId: string, reason?: unknown): boolean {
    throw new Error('TODO');
  }

  child<R>(fn: (signal: AbortSignal) => Promise<R> | R): Promise<R> {
    throw new Error('TODO');
  }
}
