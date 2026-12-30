// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.
// Tip: EventLoop and NodeEventLoop share a lot. A non-exported base class is a good idea.

export type Callback = () => void;

// L3
export class StarvationError extends Error {
  override name = 'StarvationError';
  constructor(limit: number) {
    super(`more than ${limit} microtasks in one checkpoint: the loop is starved`);
  }
}

export interface LoopOptions {
  microtaskLimit?: number; // L3, default 10_000
}

/** L1/L2: a task queue, a microtask queue and timers. */
export class EventLoop {
  constructor(options: LoopOptions = {}) {}

  get output(): string[] {
    throw new Error('TODO');
  }

  get now(): number {
    throw new Error('TODO'); // L2
  }

  log(line: string): void {
    throw new Error('TODO');
  }

  queueTask(cb: Callback): void {
    throw new Error('TODO');
  }

  queueMicrotask(cb: Callback): void {
    throw new Error('TODO');
  }

  // L2
  setTimeout(cb: Callback, delay = 0): number {
    throw new Error('TODO');
  }

  // L2
  clearTimeout(id: number): void {
    throw new Error('TODO');
  }

  run(main: Callback): string[] {
    throw new Error('TODO');
  }
}

/** L3: Node-style phases (timers → poll → check) plus process.nextTick. */
export class NodeEventLoop {
  constructor(options: LoopOptions = {}) {}

  get output(): string[] {
    throw new Error('TODO');
  }

  get now(): number {
    throw new Error('TODO');
  }

  log(line: string): void {
    throw new Error('TODO');
  }

  queueMicrotask(cb: Callback): void {
    throw new Error('TODO');
  }

  nextTick(cb: Callback): void {
    throw new Error('TODO');
  }

  setTimeout(cb: Callback, delay = 1): number {
    throw new Error('TODO');
  }

  clearTimeout(id: number): void {
    throw new Error('TODO');
  }

  setImmediate(cb: Callback): void {
    throw new Error('TODO');
  }

  addIO(cb: Callback, afterMs = 0): void {
    throw new Error('TODO');
  }

  run(main: Callback): string[] {
    throw new Error('TODO');
  }
}
