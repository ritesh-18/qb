// Write your solution here. Keep exported names and signatures.

export class CancelledError extends Error {
  constructor(public readonly reason?: unknown) {
    super('stream cancelled');
    this.name = 'CancelledError';
  }
}

export interface StreamOptions {
  /** L2: max items held in the buffer before push() waits. Default: Infinity. */
  highWaterMark?: number;
  /** L3: called once when the consumer cancels an open stream. */
  onCancel?: (reason: unknown) => void;
}

export interface StreamStats {
  pushed: number;
  pulled: number;
  pauses: number;
  buffered: number;
}

export type Producer<T> = (push: (item: T) => Promise<void>, signal: AbortSignal) => Promise<void>;

export class StreamBuffer<T> implements AsyncIterable<T> {
  constructor(opts: StreamOptions = {}) {
    throw new Error('TODO: implement StreamBuffer');
  }

  // L1
  static fromProducer<T>(produce: Producer<T>, opts: StreamOptions = {}): StreamBuffer<T> {
    throw new Error('TODO');
  }

  get state(): 'open' | 'ended' | 'failed' | 'cancelled' {
    throw new Error('TODO');
  }

  push(item: T): Promise<void> {
    throw new Error('TODO');
  }

  end(): void {
    throw new Error('TODO');
  }

  [Symbol.asyncIterator](): AsyncIterator<T> {
    throw new Error('TODO');
  }

  // L2
  get paused(): boolean {
    throw new Error('TODO');
  }

  stats(): StreamStats {
    throw new Error('TODO');
  }

  // L3
  get signal(): AbortSignal {
    throw new Error('TODO');
  }

  fail(err: unknown): void {
    throw new Error('TODO');
  }

  cancel(reason: unknown = 'cancelled'): void {
    throw new Error('TODO');
  }
}
