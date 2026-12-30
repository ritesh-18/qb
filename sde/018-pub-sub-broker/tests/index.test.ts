import { describe, it, expect, vi } from 'vitest';
import { Broker, topicMatches } from '../src/index';

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flush() {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

describe('L1 · exact topics', () => {
  it('delivers a message to every subscriber of the topic, in subscribe order', () => {
    const b = new Broker<string>();
    const seen: string[] = [];
    b.subscribe('orders.created', (m, t) => seen.push(`A ${t} ${m}`));
    b.subscribe('orders.created', (m) => seen.push(`B ${m}`));
    expect(b.publish('orders.created', 'o1')).toBe(2);
    expect(seen).toEqual(['A orders.created o1', 'B o1']);
  });

  it('does not deliver to other topics', () => {
    const b = new Broker<string>();
    const h = vi.fn();
    b.subscribe('orders.created', h);
    expect(b.publish('orders.cancelled', 'x')).toBe(0);
    expect(b.publish('orders', 'x')).toBe(0);
    expect(h).not.toHaveBeenCalled();
  });

  it('unsubscribe stops delivery and is safe to call twice', () => {
    const b = new Broker<number>();
    const h = vi.fn();
    const sub = b.subscribe('a.b', h);
    b.publish('a.b', 1);
    sub.unsubscribe();
    sub.unsubscribe();
    b.publish('a.b', 2);
    expect(h).toHaveBeenCalledTimes(1);
    expect(b.subscriberCount()).toBe(0);
  });

  it('rejects malformed topics with RangeError', () => {
    const b = new Broker();
    expect(() => b.publish('', 1)).toThrow(RangeError);
    expect(() => b.publish('a..b', 1)).toThrow(RangeError);
    expect(() => b.publish('orders.*', 1)).toThrow(RangeError); // no wildcards when publishing
    expect(() => b.subscribe('ord*.x', () => {})).toThrow(RangeError);
  });

  it('a subscriber added during a publish does not get that message', () => {
    const b = new Broker<number>();
    const late = vi.fn();
    b.subscribe('t', () => {
      b.subscribe('t', late);
    });
    b.publish('t', 1);
    expect(late).not.toHaveBeenCalled();
  });
});

describe('L2 · wildcards (* and #)', () => {
  it('* matches exactly one word', () => {
    expect(topicMatches('orders.*', 'orders.created')).toBe(true);
    expect(topicMatches('orders.*', 'orders')).toBe(false);
    expect(topicMatches('orders.*', 'orders.eu.created')).toBe(false);
    expect(topicMatches('*.created', 'payments.created')).toBe(true);
  });

  it('# matches zero or more words', () => {
    expect(topicMatches('orders.#', 'orders')).toBe(true);
    expect(topicMatches('orders.#', 'orders.created')).toBe(true);
    expect(topicMatches('orders.#', 'orders.eu.west.created')).toBe(true);
    expect(topicMatches('orders.#', 'payments.created')).toBe(false);
    expect(topicMatches('#', 'anything.at.all')).toBe(true);
  });

  it('# in the middle, and mixed with *', () => {
    expect(topicMatches('a.#.z', 'a.z')).toBe(true);
    expect(topicMatches('a.#.z', 'a.b.c.z')).toBe(true);
    expect(topicMatches('a.#.z', 'a.b.c')).toBe(false);
    expect(topicMatches('#.*.z', 'z')).toBe(false); // * needs one word before z
    expect(topicMatches('#.*.z', 'y.z')).toBe(true);
  });

  it('the broker routes with wildcards, once per matching subscription', () => {
    const b = new Broker<string>();
    const star = vi.fn();
    const hash = vi.fn();
    const exact = vi.fn();
    b.subscribe('orders.*', star);
    b.subscribe('orders.#', hash);
    b.subscribe('orders.eu.created', exact);
    expect(b.publish('orders.eu.created', 'm')).toBe(2);
    expect(star).not.toHaveBeenCalled();
    expect(hash).toHaveBeenCalledTimes(1);
    expect(exact).toHaveBeenCalledWith('m', 'orders.eu.created');
  });

  it('many # wildcards still match quickly', () => {
    const pattern = Array.from({ length: 20 }, () => '#').join('.') + '.x';
    const topic = Array.from({ length: 30 }, () => 'a').join('.');
    const start = performance.now();
    expect(topicMatches(pattern, topic)).toBe(false);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe('L3 · bounded buffers and backpressure', () => {
  it('an async handler gets one message at a time, in order', async () => {
    const b = new Broker<number>();
    const gates = [deferred(), deferred(), deferred()];
    const started: number[] = [];
    b.subscribe('t', async (m) => {
      started.push(m);
      await gates[m]!.promise;
    });
    b.publish('t', 0);
    b.publish('t', 1);
    b.publish('t', 2);
    expect(started).toEqual([0]);
    gates[0]!.resolve();
    await flush();
    expect(started).toEqual([0, 1]);
    gates[1]!.resolve();
    gates[2]!.resolve();
    await flush();
    expect(started).toEqual([0, 1, 2]);
  });

  it('a full buffer drops the oldest waiting message', async () => {
    const b = new Broker<number>();
    const gate = deferred();
    const got: number[] = [];
    const onDrop = vi.fn();
    const sub = b.subscribe(
      't',
      async (m) => {
        got.push(m);
        if (m === 0) await gate.promise;
      },
      { bufferSize: 2, onDrop },
    );
    for (let i = 0; i < 5; i++) b.publish('t', i); // 0 in flight; 1..4 compete for 2 slots
    expect(sub.stats()).toEqual({ delivered: 1, dropped: 2, failed: 0, pending: 2 });
    expect(onDrop.mock.calls.map((c) => c[0])).toEqual([1, 2]);
    gate.resolve();
    await flush();
    expect(got).toEqual([0, 3, 4]);
    expect(sub.stats().pending).toBe(0);
  });

  it('a slow subscriber does not hold up a fast one', () => {
    const b = new Broker<number>();
    const fast = vi.fn();
    b.subscribe('t', () => new Promise(() => {}), { bufferSize: 1 }); // never finishes
    b.subscribe('t', fast);
    for (let i = 0; i < 10; i++) b.publish('t', i);
    expect(fast).toHaveBeenCalledTimes(10);
  });

  it('handler errors are counted and do not stop delivery', async () => {
    const b = new Broker<number>();
    const sub = b.subscribe('t', async (m) => {
      if (m % 2 === 0) throw new Error('even');
    });
    const syncSub = b.subscribe('t', (m) => {
      if (m === 1) throw new Error('sync');
    });
    for (let i = 0; i < 4; i++) b.publish('t', i);
    await flush();
    expect(sub.stats()).toEqual({ delivered: 4, dropped: 0, failed: 2, pending: 0 });
    expect(syncSub.stats().failed).toBe(1);
  });

  it('rejects an invalid bufferSize, and unsubscribe clears pending messages', () => {
    const b = new Broker<number>();
    expect(() => b.subscribe('t', () => {}, { bufferSize: 0 })).toThrow(RangeError);
    const sub = b.subscribe('t', () => new Promise(() => {}), { bufferSize: 10 });
    b.publish('t', 1);
    b.publish('t', 2);
    expect(sub.stats().pending).toBe(1);
    sub.unsubscribe();
    expect(sub.stats().pending).toBe(0);
  });
});
