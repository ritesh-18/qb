// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// L2
export class BufferClosedError extends Error {
  constructor(message = 'buffer is closed') {
    super(message);
    this.name = 'BufferClosedError';
  }
}

// L3
export class AbortedError extends Error {
  constructor(options?: { cause?: unknown }) {
    super('operation aborted', options);
    this.name = 'AbortedError';
  }
}

export interface PutOptions {
  signal?: AbortSignal; // L3
  priority?: number; // L3, default 0, higher is taken first
}

export interface TakeOptions {
  signal?: AbortSignal; // L3
}

// L3
export interface BufferStats {
  puts: number;
  takes: number;
  blockedPuts: number;
  blockedTakes: number;
  highWaterMark: number;
  pendingPuts: number;
  pendingTakes: number;
}

export class BoundedBuffer<T> {
  readonly capacity: number = 0;

  // L1
  constructor(capacity: number) {
    throw new Error('TODO: implement BoundedBuffer');
  }

  get size(): number {
    throw new Error('TODO');
  }

  put(value: T, opts: PutOptions = {}): Promise<void> {
    throw new Error('TODO');
  }

  take(opts: TakeOptions = {}): Promise<T> {
    throw new Error('TODO');
  }

  // L2
  get closed(): boolean {
    throw new Error('TODO');
  }

  close(): void {
    throw new Error('TODO');
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<T, void, undefined> {
    throw new Error('TODO');
  }

  // L3
  stats(): BufferStats {
    throw new Error('TODO');
  }
}
