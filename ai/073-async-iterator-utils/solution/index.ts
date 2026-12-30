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

/** Close an iterator without waiting and without surfacing its errors. */
function closeQuietly(it: AsyncIterator<unknown>): void {
  if (!it.return) return;
  Promise.resolve()
    .then(() => it.return!())
    .catch(() => {});
}

// ---------- L1 ----------

export async function* map<T, U>(
  src: AsyncIterable<T>,
  fn: (item: T, index: number) => U | Promise<U>,
): AsyncGenerator<U> {
  let i = 0;
  for await (const item of src) yield await fn(item, i++);
}

export async function* filter<T>(
  src: AsyncIterable<T>,
  pred: (item: T, index: number) => boolean | Promise<boolean>,
): AsyncGenerator<T> {
  let i = 0;
  for await (const item of src) if (await pred(item, i++)) yield item;
}

export function take<T>(src: AsyncIterable<T>, n: number): AsyncGenerator<T> {
  if (!Number.isInteger(n) || n < 0) throw new RangeError('n must be a non-negative integer');
  return (async function* () {
    if (n === 0) return; // don't pull anything
    let count = 0;
    for await (const item of src) {
      yield item;
      // Returning from inside for-await calls src.return(), so the source cleans up.
      if (++count >= n) return;
    }
  })();
}

export async function toArray<T>(src: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const item of src) out.push(item);
  return out;
}

// ---------- L2 ----------

export async function* merge<T>(...sources: AsyncIterable<T>[]): AsyncGenerator<T> {
  const its = sources.map((s) => s[Symbol.asyncIterator]());
  const pending = new Map<number, Promise<{ i: number; r: IteratorResult<T> }>>();
  const finished = new Set<number>();
  const pull = (i: number) => {
    const p = its[i]!.next().then((r) => ({ i, r }));
    p.catch(() => {}); // avoid unhandled rejections from losers of the race
    pending.set(i, p);
  };
  its.forEach((_, i) => pull(i));
  try {
    while (pending.size > 0) {
      const { i, r } = await Promise.race(pending.values());
      pending.delete(i);
      if (r.done) {
        finished.add(i);
        continue;
      }
      pull(i);
      yield r.value;
    }
  } finally {
    // Consumer stopped early or a source failed: close the rest.
    its.forEach((it, i) => {
      if (!finished.has(i)) closeQuietly(it);
    });
  }
}

export function tee<T>(src: AsyncIterable<T>, n = 2): AsyncIterable<T>[] {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be an integer >= 1');
  const it = src[Symbol.asyncIterator]();
  const queues: T[][] = Array.from({ length: n }, () => []);
  const active = new Set<number>(queues.map((_, k) => k));
  let done = false;
  let failed = false;
  let error: unknown;
  let reading: Promise<void> | null = null;

  // Only one pull from the source at a time; every active branch gets the item.
  const readOne = (): Promise<void> =>
    (reading ??= it.next().then(
      (r) => {
        reading = null;
        if (r.done) done = true;
        else for (const k of active) queues[k]!.push(r.value);
      },
      (e) => {
        reading = null;
        failed = true;
        error = e;
      },
    ));

  const branch = async function* (k: number): AsyncGenerator<T> {
    try {
      while (true) {
        const q = queues[k]!;
        if (q.length > 0) {
          yield q.shift() as T;
          continue;
        }
        if (failed) throw error;
        if (done) return;
        await readOne();
      }
    } finally {
      active.delete(k);
      queues[k] = [];
      if (active.size === 0 && !done && !failed) {
        done = true;
        closeQuietly(it);
      }
    }
  };
  return queues.map((_, k) => branch(k));
}

// ---------- L3 ----------

export function withTimeout<T>(src: AsyncIterable<T>, ms: number): AsyncGenerator<T> {
  if (!(ms > 0) || !Number.isFinite(ms)) throw new RangeError('ms must be a positive number');
  return (async function* () {
    const it = src[Symbol.asyncIterator]();
    let finished = false;
    try {
      while (true) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new TimeoutError(ms)), ms);
        });
        const next = it.next();
        next.catch(() => {});
        let r: IteratorResult<T>;
        try {
          r = await Promise.race([next, timeout]);
        } finally {
          clearTimeout(timer);
        }
        if (r.done) {
          finished = true;
          return;
        }
        yield r.value; // the timer is off while the consumer handles the chunk
      }
    } finally {
      if (!finished) closeQuietly(it);
    }
  })();
}

export function withAbort<T>(src: AsyncIterable<T>, signal: AbortSignal): AsyncGenerator<T> {
  return (async function* () {
    const it = src[Symbol.asyncIterator]();
    let finished = false;
    let onAbort = () => {};
    const aborted = new Promise<never>((_, reject) => {
      onAbort = () => reject(new AbortError());
    });
    aborted.catch(() => {});
    signal.addEventListener('abort', onAbort, { once: true });
    try {
      while (true) {
        if (signal.aborted) throw new AbortError();
        const next = it.next();
        next.catch(() => {});
        const r = await Promise.race([next, aborted]);
        if (r.done) {
          finished = true;
          return;
        }
        yield r.value;
      }
    } finally {
      signal.removeEventListener('abort', onAbort);
      if (!finished) closeQuietly(it);
    }
  })();
}
