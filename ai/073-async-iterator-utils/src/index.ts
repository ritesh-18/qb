// Write your solution here. Keep exported names and signatures.

export class TimeoutError extends Error {
  constructor(public readonly ms: number) {
    super(`no chunk within ${ms}ms`);
    this.name = 'TimeoutError';
  }
}

export class AbortError extends Error {
  constructor() {
    super('stream aborted');
    this.name = 'AbortError';
  }
}

// ---------- L1 ----------

export function map<T, U>(
  src: AsyncIterable<T>,
  fn: (item: T, index: number) => U | Promise<U>,
): AsyncGenerator<U> {
  throw new Error('TODO');
}

export function filter<T>(
  src: AsyncIterable<T>,
  pred: (item: T, index: number) => boolean | Promise<boolean>,
): AsyncGenerator<T> {
  throw new Error('TODO');
}

export function take<T>(src: AsyncIterable<T>, n: number): AsyncGenerator<T> {
  throw new Error('TODO');
}

export async function toArray<T>(src: AsyncIterable<T>): Promise<T[]> {
  throw new Error('TODO');
}

// ---------- L2 ----------

export function merge<T>(...sources: AsyncIterable<T>[]): AsyncGenerator<T> {
  throw new Error('TODO');
}

export function tee<T>(src: AsyncIterable<T>, n = 2): AsyncIterable<T>[] {
  throw new Error('TODO');
}

// ---------- L3 ----------

export function withTimeout<T>(src: AsyncIterable<T>, ms: number): AsyncGenerator<T> {
  throw new Error('TODO');
}

export function withAbort<T>(src: AsyncIterable<T>, signal: AbortSignal): AsyncGenerator<T> {
  throw new Error('TODO');
}
