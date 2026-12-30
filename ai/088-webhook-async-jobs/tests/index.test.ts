import { describe, it, expect, vi, beforeEach } from 'vitest';
import { JobApi, sign, verifySignature, type Deliver } from '../src/index';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

let t: number;
const now = () => t;
beforeEach(() => { t = 1_000; });

describe('L1 · submit and poll', () => {
  it('submit returns an id right away and the job is running', () => {
    const d = deferred<string>();
    const api = new JobApi({ run: () => d.promise, now });
    const id = api.submit('summarise this');
    expect(id).toBe('job_1');
    expect(api.get(id)).toEqual({ id, status: 'running', createdAt: 1000 });
  });

  it('a finished job has its result and finish time', async () => {
    const d = deferred<string>();
    const api = new JobApi({ run: () => d.promise, now });
    const id = api.submit('hi');
    t = 1500;
    d.resolve('summary');
    expect(await api.wait(id)).toEqual({ id, status: 'succeeded', result: 'summary', createdAt: 1000, finishedAt: 1500 });
    expect(api.get(id)!.status).toBe('succeeded');
  });

  it('a failing run (sync throw or rejection) gives status failed with the message', async () => {
    const api = new JobApi({ run: async () => { throw new Error('model overloaded'); }, now });
    const id = api.submit('x');
    expect(await api.wait(id)).toMatchObject({ status: 'failed', error: 'model overloaded' });
    const api2 = new JobApi({ run: () => { throw new Error('sync'); }, now });
    expect(await api2.wait(api2.submit('x'))).toMatchObject({ status: 'failed', error: 'sync' });
  });

  it('uses newId and passes the input to run', async () => {
    const run = vi.fn(async (input: string) => input.toUpperCase());
    const api = new JobApi({ run, now, newId: () => 'abc' });
    expect(api.submit('hello')).toBe('abc');
    expect((await api.wait('abc')).result).toBe('HELLO');
  });

  it('unknown ids and empty input', async () => {
    const api = new JobApi({ run: async () => 'x', now });
    expect(api.get('nope')).toBeUndefined();
    await expect(api.wait('nope')).rejects.toThrow(/unknown job/);
    expect(() => api.submit('  ')).toThrow(/input/);
  });
});

describe('L2 · webhook callback with signature', () => {
  it('sign and verifySignature agree, and reject tampering, wrong secrets and old timestamps', () => {
    const body = '{"id":"job_1"}';
    const headers = { 'x-webhook-timestamp': '1000', 'x-webhook-signature': sign('s3cret', 1000, body) };
    expect(headers['x-webhook-signature']).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(verifySignature('s3cret', body, headers, 1000)).toBe(true);
    expect(verifySignature('s3cret', body + ' ', headers, 1000)).toBe(false);
    expect(verifySignature('other', body, headers, 1000)).toBe(false);
    expect(verifySignature('s3cret', body, headers, 1000 + 300_001)).toBe(false);
    expect(verifySignature('s3cret', body, { 'x-webhook-timestamp': '1000' }, 1000)).toBe(false);
  });

  it('delivers a signed JSON body when the job finishes', async () => {
    const deliver = vi.fn<Deliver>(async () => ({ status: 200 }));
    const api = new JobApi({ run: async () => 'done!', now, deliver, secret: 'k' });
    const id = api.submit('x', { webhookUrl: 'https://client.example/hook' });
    await api.wait(id);
    expect(deliver).toHaveBeenCalledTimes(1);
    const [url, body, headers] = deliver.mock.calls[0]!;
    expect(url).toBe('https://client.example/hook');
    expect(JSON.parse(body)).toEqual({ id, status: 'succeeded', result: 'done!' });
    expect(headers['content-type']).toBe('application/json');
    expect(verifySignature('k', body, headers, t)).toBe(true);
    expect(api.deliveries(id)).toEqual([{ attempt: 1, status: 200 }]);
  });

  it('retries on 5xx and network errors with backoff, then gives up', async () => {
    const sleep = vi.fn(async () => {});
    const deliver = vi.fn<Deliver>()
      .mockResolvedValueOnce({ status: 503 })
      .mockRejectedValueOnce(new Error('ECONNRESET'))
      .mockResolvedValueOnce({ status: 500 });
    const api = new JobApi({ run: async () => 'r', now, deliver, secret: 'k', sleep });
    const id = api.submit('x', { webhookUrl: 'https://h' });
    await api.wait(id);
    expect(api.deliveries(id)).toEqual([
      { attempt: 1, status: 503 },
      { attempt: 2, error: 'ECONNRESET' },
      { attempt: 3, status: 500 },
    ]);
    expect(sleep.mock.calls).toEqual([[1000], [2000]]);
  });

  it('does not retry a 4xx (other than 429)', async () => {
    const deliver = vi.fn<Deliver>(async () => ({ status: 410 }));
    const api = new JobApi({ run: async () => 'r', now, deliver, secret: 'k', sleep: async () => {} });
    const id = api.submit('x', { webhookUrl: 'https://h' });
    await api.wait(id);
    expect(deliver).toHaveBeenCalledTimes(1);
  });

  it('a webhook needs deliver and secret to be configured', () => {
    const api = new JobApi({ run: async () => 'r', now });
    expect(() => api.submit('x', { webhookUrl: 'https://h' })).toThrow(/webhook/);
  });
});

describe('L3 · cancellation and result expiry', () => {
  it('cancel aborts the signal, marks the job cancelled and ignores the late result', async () => {
    const d = deferred<string>();
    let signal: AbortSignal | undefined;
    const api = new JobApi({ run: (_i, s) => { signal = s; return d.promise; }, now });
    const id = api.submit('x');
    t = 1200;
    expect(api.cancel(id)).toBe(true);
    expect(signal!.aborted).toBe(true);
    d.resolve('too late');
    await Promise.resolve();
    expect(await api.wait(id)).toEqual({ id, status: 'cancelled', createdAt: 1000, finishedAt: 1200 });
  });

  it('cancel returns false for finished and unknown jobs', async () => {
    const api = new JobApi({ run: async () => 'r', now });
    const id = api.submit('x');
    await api.wait(id);
    expect(api.cancel(id)).toBe(false);
    expect(api.cancel('nope')).toBe(false);
    expect(api.get(id)!.status).toBe('succeeded');
  });

  it('a cancelled job with a webhook sends a cancelled event', async () => {
    const deliver = vi.fn<Deliver>(async () => ({ status: 204 }));
    const api = new JobApi({ run: () => new Promise<string>(() => {}), now, deliver, secret: 'k' });
    const id = api.submit('x', { webhookUrl: 'https://h' });
    api.cancel(id);
    await api.wait(id);
    expect(JSON.parse(deliver.mock.calls[0]![1])).toEqual({ id, status: 'cancelled' });
  });

  it('results expire after resultTtlMs and are hidden', async () => {
    const api = new JobApi({ run: async () => 'secret summary', now, resultTtlMs: 60_000 });
    const id = api.submit('x');
    await api.wait(id);
    t = 1000 + 59_999;
    expect(api.get(id)!.result).toBe('secret summary');
    t = 1000 + 60_000;
    expect(api.get(id)).toEqual({ id, status: 'expired', createdAt: 1000, finishedAt: 1000 });
  });

  it('sweep deletes expired jobs but never running ones', async () => {
    const api = new JobApi({ run: (i) => (i === 'slow' ? new Promise<string>(() => {}) : Promise.resolve('ok')), now, resultTtlMs: 10 });
    const a = api.submit('fast');
    const b = api.submit('slow');
    await api.wait(a);
    t += 100;
    expect(api.sweep()).toBe(1);
    expect(api.get(a)).toBeUndefined();
    expect(api.get(b)!.status).toBe('running');
    expect(api.sweep()).toBe(0);
  });
});
