// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// L2
export class ChannelClosedError extends Error {
  constructor(message = 'channel is closed') {
    super(message);
    this.name = 'ChannelClosedError';
  }
}

export type RecvResult<T> = { value: T; ok: true } | { value: undefined; ok: false };

export class Channel<T> {
  readonly capacity: number = 0;

  constructor(capacity = 0) {
    throw new Error('TODO: implement Channel');
  }

  /** Number of values sitting in the buffer. */
  get length(): number {
    throw new Error('TODO');
  }

  send(value: T): Promise<void> {
    throw new Error('TODO');
  }

  receive(): Promise<RecvResult<T>> {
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

  // L3: non-blocking versions, handy for select()
  trySend(value: T): boolean {
    throw new Error('TODO');
  }

  tryReceive(): RecvResult<T> | undefined {
    throw new Error('TODO');
  }
}

// L3
export type SelectCase =
  | { recv: Channel<any> }
  | { send: Channel<any>; value: unknown };

export interface SelectResult {
  index: number;
  value?: unknown;
  ok?: boolean;
}

export interface SelectOptions {
  default?: boolean;
  rng?: () => number;
}

export function select(cases: SelectCase[], opts: SelectOptions = {}): Promise<SelectResult> {
  throw new Error('TODO');
}

export function after(ms: number): Channel<number> {
  throw new Error('TODO');
}
