import { describe, it, expect, vi } from 'vitest';
import { IngestionQueue, type Doc, type Progress } from '../src/index';

const flush = () => new Promise<void>((r) => setImmediate(r));
const doc = (id: string, content = `content of ${id}`): Doc => ({ id, content });
const noSleep = () => Promise.resolve();

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => { resolve = r; });
  return { promise, resolve };
}

describe('L1 · enqueue and process with concurrency', () => {
  it('processes every doc and drain resolves when done (FIFO with concurrency 1)', async () => {
    const seen: string[] = [];
    const q = new IngestionQueue({ concurrency: 1, process: async (d) => { await flush(); seen.push(d.id); } });
    for (const id of ['a', 'b', 'c']) expect(q.enqueue(doc(id))).toBe('queued');
    await q.drain();
    expect(seen).toEqual(['a', 'b', 'c']);
  });

  it('never runs more than `concurrency` docs at once', async () => {
    let active = 0;
    let peak = 0;
    const q = new IngestionQueue({
      concurrency: 2,
      process: async () => { active++; peak = Math.max(peak, active); await flush(); await flush(); active--; },
    });
    for (let i = 0; i < 7; i++) q.enqueue(doc(`d${i}`));
    await q.drain();
    expect(peak).toBe(2);
  });

  it('starts the next doc as soon as a slot frees up', async () => {
    const gates = new Map<string, ReturnType<typeof deferred>>();
    const started: string[] = [];
    const q = new IngestionQueue({
      concurrency: 2,
      process: (d) => { started.push(d.id); const g = deferred(); gates.set(d.id, g); return g.promise; },
    });
    ['a', 'b', 'c', 'd'].forEach((id) => q.enqueue(doc(id)));
    await flush();
    expect(started).toEqual(['a', 'b']);
    gates.get('b')!.resolve();
    await flush();
    expect(started).toEqual(['a', 'b', 'c']);
    gates.get('a')!.resolve();
    gates.get('c')!.resolve();
    await flush();
    gates.get('d')!.resolve();
    await q.drain();
    expect(started).toEqual(['a', 'b', 'c', 'd']);
  });

  it('drain resolves immediately when idle, and the queue can be reused', async () => {
    const process = vi.fn(async () => {});
    const q = new IngestionQueue({ concurrency: 3, process });
    await q.drain();
    q.enqueue(doc('a'));
    await q.drain();
    q.enqueue(doc('b'));
    await q.drain();
    expect(process).toHaveBeenCalledTimes(2);
  });

  it('rejects a concurrency below 1', () => {
    expect(() => new IngestionQueue({ concurrency: 0, process: async () => {} })).toThrow(RangeError);
  });
});

describe('L2 · retries and dead-letter queue', () => {
  it('retries a flaky doc with backoff and then succeeds', async () => {
    const sleep = vi.fn(noSleep);
    const attempts: number[] = [];
    const q = new IngestionQueue({
      concurrency: 1,
      sleep,
      process: async (_d, attempt) => { attempts.push(attempt); if (attempt < 2) throw new Error('timeout'); },
    });
    q.enqueue(doc('a'));
    await q.drain();
    expect(attempts).toEqual([1, 2]);
    expect(sleep.mock.calls).toEqual([[100]]);
    expect(q.deadLetters()).toEqual([]);
  });

  it('moves a doc to the DLQ after maxAttempts, with the last error', async () => {
    const sleep = vi.fn(noSleep);
    const q = new IngestionQueue({ concurrency: 1, sleep, process: async (_d, a) => { throw new Error(`boom ${a}`); } });
    q.enqueue(doc('bad'));
    await q.drain();
    expect(q.deadLetters()).toEqual([{ doc: doc('bad'), error: 'boom 3', attempts: 3 }]);
    expect(sleep.mock.calls).toEqual([[100], [200]]);
  });

  it('uses a custom backoff and maxAttempts', async () => {
    const sleep = vi.fn(noSleep);
    const q = new IngestionQueue({
      concurrency: 1, sleep, maxAttempts: 4, backoffMs: (a) => a * 10,
      process: async () => { throw new Error('x'); },
    });
    q.enqueue(doc('a'));
    await q.drain();
    expect(sleep.mock.calls).toEqual([[10], [20], [30]]);
    expect(q.deadLetters()[0]!.attempts).toBe(4);
  });

  it('a failing doc does not block the others', async () => {
    const ok: string[] = [];
    const q = new IngestionQueue({
      concurrency: 1, sleep: noSleep, maxAttempts: 2,
      process: async (d) => { if (d.id === 'bad') throw new Error('nope'); ok.push(d.id); },
    });
    ['a', 'bad', 'b'].forEach((id) => q.enqueue(doc(id)));
    await q.drain();
    expect(ok).toEqual(['a', 'b']);
    expect(q.deadLetters().map((d) => d.doc.id)).toEqual(['bad']);
  });

  it('retryDeadLetters puts DLQ docs back with fresh attempts', async () => {
    let broken = true;
    const q = new IngestionQueue({
      concurrency: 2, sleep: noSleep, maxAttempts: 1,
      process: async () => { if (broken) throw new Error('down'); },
    });
    q.enqueue(doc('a'));
    q.enqueue(doc('b'));
    await q.drain();
    expect(q.deadLetters()).toHaveLength(2);
    broken = false;
    expect(q.retryDeadLetters()).toBe(2);
    expect(q.deadLetters()).toEqual([]);
    await q.drain();
    expect(q.deadLetters()).toEqual([]);
    expect(q.retryDeadLetters()).toBe(0);
  });

  it('rejects maxAttempts below 1', () => {
    expect(() => new IngestionQueue({ concurrency: 1, maxAttempts: 0, process: async () => {} })).toThrow(RangeError);
  });
});

describe('L3 · idempotency by content hash and progress', () => {
  it('skips a doc whose content is already queued, even with a different id', async () => {
    const process = vi.fn(async () => {});
    const q = new IngestionQueue({ concurrency: 1, process });
    expect(q.enqueue({ id: 'a', content: 'same' })).toBe('queued');
    expect(q.enqueue({ id: 'b', content: 'same' })).toBe('duplicate');
    await q.drain();
    expect(process).toHaveBeenCalledTimes(1);
  });

  it('skips content that was already processed successfully', async () => {
    const process = vi.fn(async () => {});
    const q = new IngestionQueue({ concurrency: 1, process });
    q.enqueue({ id: 'a', content: 'x' });
    await q.drain();
    expect(q.enqueue({ id: 'a', content: 'x' })).toBe('duplicate');
    expect(q.enqueue({ id: 'a', content: 'x (edited)' })).toBe('queued');
    await q.drain();
    expect(process).toHaveBeenCalledTimes(2);
  });

  it('content that ended in the DLQ can be enqueued again', async () => {
    const q = new IngestionQueue({ concurrency: 1, sleep: noSleep, maxAttempts: 1, process: async () => { throw new Error('x'); } });
    q.enqueue({ id: 'a', content: 'x' });
    await q.drain();
    expect(q.enqueue({ id: 'a', content: 'x' })).toBe('queued');
    await q.drain();
  });

  it('uses the injected hash function', async () => {
    const q = new IngestionQueue({ concurrency: 1, hash: (s) => s.toLowerCase(), process: async () => {} });
    q.enqueue({ id: '1', content: 'Hello' });
    expect(q.enqueue({ id: '2', content: 'HELLO' })).toBe('duplicate');
    await q.drain();
  });

  it('progress counts every state', async () => {
    const gates: Array<ReturnType<typeof deferred>> = [];
    const q = new IngestionQueue({
      concurrency: 1, sleep: noSleep, maxAttempts: 1,
      process: (d) => {
        if (d.id === 'bad') return Promise.reject(new Error('x'));
        const g = deferred(); gates.push(g); return g.promise;
      },
    });
    q.enqueue(doc('a'));
    q.enqueue(doc('bad'));
    q.enqueue(doc('dup', 'content of a'));
    expect(q.progress()).toEqual({ total: 2, queued: 1, inFlight: 1, succeeded: 0, failed: 0, skipped: 1 });
    gates[0]!.resolve();
    await q.drain();
    expect(q.progress()).toEqual({ total: 2, queued: 0, inFlight: 0, succeeded: 1, failed: 1, skipped: 1 });
  });

  it('onProgress gets a snapshot on every change until unsubscribed', async () => {
    const q = new IngestionQueue({ concurrency: 2, process: async () => { await flush(); } });
    const snaps: Progress[] = [];
    const off = q.onProgress((p) => snaps.push(p));
    q.enqueue(doc('a'));
    q.enqueue(doc('b'));
    await q.drain();
    expect(snaps.length).toBeGreaterThanOrEqual(4);
    expect(snaps.at(-1)).toEqual({ total: 2, queued: 0, inFlight: 0, succeeded: 2, failed: 0, skipped: 0 });
    const count = snaps.length;
    off();
    q.enqueue(doc('c'));
    await q.drain();
    expect(snaps.length).toBe(count);
  });
});
