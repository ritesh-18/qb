// Reference solution: Go-style channels in TypeScript.

export class ChannelClosedError extends Error {
  constructor(message = 'channel is closed') {
    super(message);
    this.name = 'ChannelClosedError';
  }
}

export type RecvResult<T> = { value: T; ok: true } | { value: undefined; ok: false };

// A waiter is "active" until it has been served. Waiters registered by select()
// share one flag, so once one case fires, the others go inactive and are skipped.
interface RecvWaiter<T> {
  active(): boolean;
  fire(r: RecvResult<T>): void;
}
interface SendWaiter<T> {
  value: T;
  active(): boolean;
  fire(): void;
  fail(e: Error): void;
}

export class Channel<T> {
  readonly capacity: number;
  private buf: T[] = [];
  private recvq: RecvWaiter<T>[] = [];
  private sendq: SendWaiter<T>[] = [];
  private _closed = false;

  constructor(capacity = 0) {
    if (!Number.isInteger(capacity) || capacity < 0) {
      throw new RangeError('capacity must be an integer >= 0');
    }
    this.capacity = capacity;
  }

  get length(): number {
    return this.buf.length;
  }

  get closed(): boolean {
    return this._closed;
  }

  send(value: T): Promise<void> {
    try {
      if (this.trySend(value)) return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
    return new Promise<void>((resolve, reject) => {
      let done = false;
      this.sendq.push({
        value,
        active: () => !done,
        fire: () => { done = true; resolve(); },
        fail: (e) => { done = true; reject(e); },
      });
    });
  }

  receive(): Promise<RecvResult<T>> {
    const r = this.tryReceive();
    if (r) return Promise.resolve(r);
    return new Promise((resolve) => {
      let done = false;
      this.recvq.push({ active: () => !done, fire: (res) => { done = true; resolve(res); } });
    });
  }

  close(): void {
    if (this._closed) throw new ChannelClosedError('close of closed channel');
    this._closed = true;
    // If receivers are waiting, the buffer is empty, so they all get "done".
    for (const r of this.recvq.splice(0)) if (r.active()) r.fire({ value: undefined, ok: false });
    // Blocked senders can never deliver now. Go panics; we reject.
    for (const s of this.sendq.splice(0)) if (s.active()) s.fail(new ChannelClosedError('send on closed channel'));
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<T, void, undefined> {
    while (true) {
      const r = await this.receive();
      if (!r.ok) return;
      yield r.value;
    }
  }

  // ---- L3 helpers (non-blocking), also used by select() ----

  /** Delivers now if possible. Returns false if it would block. Throws if closed. */
  trySend(value: T): boolean {
    if (this._closed) throw new ChannelClosedError('send on closed channel');
    const r = this.popActive(this.recvq);
    if (r) {
      r.fire({ value, ok: true });
      return true;
    }
    if (this.buf.length < this.capacity) {
      this.buf.push(value);
      return true;
    }
    return false;
  }

  /** Receives now if possible, or returns undefined if it would block. */
  tryReceive(): RecvResult<T> | undefined {
    if (this.buf.length > 0) {
      const value = this.buf.shift() as T;
      // A slot just opened: move the first blocked sender's value into the buffer.
      const s = this.popActive(this.sendq);
      if (s) {
        this.buf.push(s.value);
        s.fire();
      }
      return { value, ok: true };
    }
    const s = this.popActive(this.sendq);
    if (s) {
      s.fire();
      return { value: s.value, ok: true };
    }
    if (this._closed) return { value: undefined, ok: false };
    return undefined;
  }

  /** @internal readiness checks that do not consume anything. */
  canReceive(): boolean {
    return this.buf.length > 0 || this._closed || this.sendq.some((s) => s.active());
  }

  /** @internal */
  canSend(): boolean {
    return this._closed || this.buf.length < this.capacity || this.recvq.some((r) => r.active());
  }

  /** @internal */
  addRecvWaiter(w: RecvWaiter<T>): () => void {
    this.recvq.push(w);
    return () => { this.recvq = this.recvq.filter((x) => x !== w); };
  }

  /** @internal */
  addSendWaiter(w: SendWaiter<T>): () => void {
    this.sendq.push(w);
    return () => { this.sendq = this.sendq.filter((x) => x !== w); };
  }

  private popActive<W extends { active(): boolean }>(q: W[]): W | undefined {
    while (q.length > 0) {
      const w = q.shift() as W;
      if (w.active()) return w;
    }
    return undefined;
  }
}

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
  const rng = opts.rng ?? Math.random;
  if (cases.length === 0 && !opts.default) {
    return Promise.reject(new RangeError('select needs at least one case or a default'));
  }

  // 1. Which cases could complete right now?
  const ready: number[] = [];
  cases.forEach((c, i) => {
    if ('recv' in c ? c.recv.canReceive() : c.send.canSend()) ready.push(i);
  });

  if (ready.length > 0) {
    // Pick uniformly at random among ready cases, like Go, so no channel starves.
    const index = ready[Math.min(ready.length - 1, Math.floor(rng() * ready.length))] as number;
    const c = cases[index] as SelectCase;
    try {
      if ('recv' in c) {
        const r = c.recv.tryReceive() as RecvResult<unknown>;
        return Promise.resolve({ index, value: r.value, ok: r.ok });
      }
      c.send.trySend(c.value);
      return Promise.resolve({ index });
    } catch (e) {
      return Promise.reject(e);
    }
  }

  if (opts.default) return Promise.resolve({ index: -1 });

  // 2. Nothing ready: park one waiter on every channel. They share `done`,
  // so the first channel to serve us wins and the rest are cancelled.
  return new Promise<SelectResult>((resolve, reject) => {
    let done = false;
    const cleanups: Array<() => void> = [];
    const finish = () => {
      done = true;
      for (const c of cleanups) c();
    };
    cases.forEach((c, index) => {
      if ('recv' in c) {
        cleanups.push(
          c.recv.addRecvWaiter({
            active: () => !done,
            fire: (r) => { finish(); resolve({ index, value: r.value, ok: r.ok }); },
          }),
        );
      } else {
        cleanups.push(
          c.send.addSendWaiter({
            value: c.value,
            active: () => !done,
            fire: () => { finish(); resolve({ index }); },
            fail: (e) => { finish(); reject(e); },
          }),
        );
      }
    });
  });
}

/** Like Go's time.After: a channel that receives one value after `ms`. */
export function after(ms: number): Channel<number> {
  const ch = new Channel<number>(1);
  setTimeout(() => {
    if (!ch.closed) ch.trySend(ms);
  }, ms);
  return ch;
}
