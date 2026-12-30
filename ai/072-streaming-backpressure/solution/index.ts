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

type State = 'open' | 'ended' | 'failed' | 'cancelled';
type PushWaiter<T> = { item: T; resolve: () => void; reject: (e: unknown) => void };
type PullWaiter<T> = { resolve: (r: IteratorResult<T>) => void; reject: (e: unknown) => void };

export class StreamBuffer<T> implements AsyncIterable<T> {
  private readonly hwm: number;
  private readonly onCancel?: (reason: unknown) => void;
  private readonly controller = new AbortController();
  private buf: T[] = [];
  private pushWaiters: PushWaiter<T>[] = [];
  private pullWaiters: PullWaiter<T>[] = [];
  private _state: State = 'open';
  private error: unknown;
  private errorDelivered = false;
  private iterated = false;
  private pushed = 0;
  private pulled = 0;
  private pauses = 0;

  constructor(opts: StreamOptions = {}) {
    const hwm = opts.highWaterMark ?? Infinity;
    if (hwm !== Infinity && (!Number.isInteger(hwm) || hwm < 1)) {
      throw new RangeError('highWaterMark must be an integer >= 1');
    }
    this.hwm = hwm;
    this.onCancel = opts.onCancel;
  }

  /** L1: run a producer; end on success, fail on error, abort its signal on cancel. */
  static fromProducer<T>(produce: Producer<T>, opts: StreamOptions = {}): StreamBuffer<T> {
    const s = new StreamBuffer<T>(opts);
    (async () => produce((item) => s.push(item), s.signal))().then(
      () => s.end(),
      (e) => {
        if (s._state === 'open') s.fail(e);
      },
    );
    return s;
  }

  get state(): State {
    return this._state;
  }

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  /** L2: true while at least one push() is waiting for room. */
  get paused(): boolean {
    return this.pushWaiters.length > 0;
  }

  stats(): StreamStats {
    return { pushed: this.pushed, pulled: this.pulled, pauses: this.pauses, buffered: this.buf.length };
  }

  push(item: T): Promise<void> {
    if (this._state === 'cancelled') return Promise.reject(new CancelledError(this.controller.signal.reason));
    if (this._state !== 'open') return Promise.reject(new Error('stream already ended'));
    this.pushed++;
    // A consumer is already waiting: hand the item over directly.
    const waiter = this.pullWaiters.shift();
    if (waiter) {
      this.pulled++;
      waiter.resolve({ value: item, done: false });
      return Promise.resolve();
    }
    if (this.buf.length < this.hwm && this.pushWaiters.length === 0) {
      this.buf.push(item);
      return Promise.resolve();
    }
    // Backpressure: the producer waits until the consumer makes room.
    this.pauses++;
    return new Promise<void>((resolve, reject) => this.pushWaiters.push({ item, resolve, reject }));
  }

  end(): void {
    if (this._state !== 'open') return;
    this._state = 'ended';
    this.settlePullers();
  }

  fail(err: unknown): void {
    if (this._state !== 'open') return;
    this._state = 'failed';
    this.error = err;
    this.settlePullers();
  }

  cancel(reason: unknown = 'cancelled'): void {
    if (this._state === 'cancelled') return;
    const wasOpen = this._state === 'open';
    this._state = 'cancelled';
    this.buf = [];
    const err = new CancelledError(reason);
    for (const w of this.pushWaiters.splice(0)) w.reject(err);
    for (const w of this.pullWaiters.splice(0)) w.resolve({ value: undefined, done: true });
    if (wasOpen) {
      // Propagate upstream: abort the producer's signal and tell the owner.
      this.controller.abort(reason);
      this.onCancel?.(reason);
    }
  }

  [Symbol.asyncIterator](): AsyncIterator<T> {
    if (this.iterated) throw new Error('stream already has a consumer');
    this.iterated = true;
    return {
      next: () => this.next(),
      return: async (): Promise<IteratorResult<T>> => {
        if (this._state === 'open') this.cancel('consumer stopped');
        return { value: undefined, done: true };
      },
    };
  }

  private next(): Promise<IteratorResult<T>> {
    if (this.buf.length > 0) {
      const value = this.buf.shift() as T;
      this.pulled++;
      this.refill();
      return Promise.resolve({ value, done: false });
    }
    if (this._state === 'open') {
      return new Promise((resolve, reject) => this.pullWaiters.push({ resolve, reject }));
    }
    return this.finish();
  }

  /** Move waiting pushes into the buffer while there is room. */
  private refill(): void {
    while (this.pushWaiters.length > 0 && this.buf.length < this.hwm) {
      const w = this.pushWaiters.shift()!;
      this.buf.push(w.item);
      w.resolve();
    }
  }

  private finish(): Promise<IteratorResult<T>> {
    if (this._state === 'failed' && !this.errorDelivered) {
      this.errorDelivered = true;
      return Promise.reject(this.error);
    }
    return Promise.resolve({ value: undefined, done: true });
  }

  /** After end/fail, waiting consumers can only be waiting on an empty buffer. */
  private settlePullers(): void {
    for (const w of this.pullWaiters.splice(0)) this.finish().then(w.resolve, w.reject);
  }
}
