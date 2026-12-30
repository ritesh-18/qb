export type EventMap<E> = Record<keyof E, unknown>;
export type Listener<P> = (payload: P) => unknown; // may be async
export type AnyListener<E> = (event: keyof E, payload: E[keyof E]) => unknown; // may be async

export interface EmitterOptions {
  maxListeners?: number;
  onWarning?: (message: string) => void;
  onError?: (error: unknown, event: PropertyKey) => void;
}

interface Entry {
  fn: (...args: never[]) => unknown;
  once: boolean;
}

export class TypedEmitter<E extends EventMap<E>> {
  private readonly listeners = new Map<keyof E, Entry[]>();
  private anyListeners: Entry[] = [];
  private readonly warned = new Set<keyof E>();
  private readonly maxListeners: number;
  private readonly onWarning: (message: string) => void;
  private readonly onError?: (error: unknown, event: PropertyKey) => void;

  constructor(options: EmitterOptions = {}) {
    this.maxListeners = options.maxListeners ?? 10;
    this.onWarning = options.onWarning ?? ((m) => console.warn(m));
    this.onError = options.onError;
  }

  on<K extends keyof E>(event: K, listener: Listener<E[K]>): () => void {
    return this.add(event, { fn: listener, once: false }, false);
  }

  once<K extends keyof E>(event: K, listener: Listener<E[K]>): () => void {
    return this.add(event, { fn: listener, once: true }, false);
  }

  prependListener<K extends keyof E>(event: K, listener: Listener<E[K]>): () => void {
    return this.add(event, { fn: listener, once: false }, true);
  }

  off<K extends keyof E>(event: K, listener: Listener<E[K]>): boolean {
    const list = this.listeners.get(event);
    if (!list) return false;
    const i = list.findIndex((e) => e.fn === listener);
    if (i === -1) return false;
    list.splice(i, 1);
    if (list.length === 0) this.listeners.delete(event);
    return true;
  }

  onAny(listener: AnyListener<E>): () => void {
    const entry: Entry = { fn: listener, once: false };
    this.anyListeners.push(entry);
    return () => {
      this.anyListeners = this.anyListeners.filter((e) => e !== entry);
    };
  }

  listenerCount<K extends keyof E>(event: K): number {
    return this.listeners.get(event)?.length ?? 0;
  }

  emit<K extends keyof E>(event: K, payload: E[K]): boolean {
    const calls = this.prepare(event, payload);
    const errors: unknown[] = [];
    for (const call of calls) {
      try {
        const r = call();
        // An async listener called from sync emit: still report its failure.
        if (r instanceof Promise) r.catch((err) => this.report([err], event));
      } catch (err) {
        errors.push(err);
      }
    }
    this.report(errors, event);
    return calls.length > 0;
  }

  async emitAsync<K extends keyof E>(
    event: K,
    payload: E[K],
    options: { mode?: 'serial' | 'parallel' } = {},
  ): Promise<boolean> {
    const calls = this.prepare(event, payload);
    const errors: unknown[] = [];
    if ((options.mode ?? 'serial') === 'serial') {
      for (const call of calls) {
        try {
          await call();
        } catch (err) {
          errors.push(err);
        }
      }
    } else {
      const settled = await Promise.allSettled(calls.map(async (call) => call()));
      for (const s of settled) if (s.status === 'rejected') errors.push(s.reason);
    }
    this.report(errors, event);
    return calls.length > 0;
  }

  /** Snapshot of the calls to make, so listeners added or removed mid-emit don't affect this emit. */
  private prepare<K extends keyof E>(event: K, payload: E[K]): (() => unknown)[] {
    const list = this.listeners.get(event) ?? [];
    const snapshot = [...list];
    // Remove `once` listeners before calling them, so a re-entrant emit can't call them twice.
    const remaining = list.filter((e) => !e.once);
    if (remaining.length === 0) this.listeners.delete(event);
    else if (remaining.length !== list.length) this.listeners.set(event, remaining);

    const calls: (() => unknown)[] = snapshot.map((e) => () => (e.fn as Listener<E[K]>)(payload));
    for (const e of [...this.anyListeners]) calls.push(() => (e.fn as AnyListener<E>)(event, payload));
    return calls;
  }

  private report(errors: unknown[], event: keyof E): void {
    if (errors.length === 0) return;
    if (this.onError) {
      for (const err of errors) this.onError(err, event);
      return;
    }
    throw new AggregateError(errors, `${errors.length} listener(s) failed for "${String(event)}"`);
  }

  private add<K extends keyof E>(event: K, entry: Entry, prepend: boolean): () => void {
    let list = this.listeners.get(event);
    if (!list) {
      list = [];
      this.listeners.set(event, list);
    }
    if (prepend) list.unshift(entry);
    else list.push(entry);

    if (this.maxListeners > 0 && list.length > this.maxListeners && !this.warned.has(event)) {
      this.warned.add(event); // warn once per event, like Node
      this.onWarning(
        `Possible memory leak: ${list.length} listeners for "${String(event)}" (max ${this.maxListeners})`,
      );
    }

    return () => {
      const current = this.listeners.get(event);
      if (!current) return;
      const i = current.indexOf(entry);
      if (i !== -1) current.splice(i, 1);
      if (current.length === 0) this.listeners.delete(event);
    };
  }
}
