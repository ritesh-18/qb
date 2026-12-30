import { describe, it, expect, vi } from 'vitest';
import { OutboxStore, OutboxRelay, InboxConsumer, type OutboxEvent } from '../src/index';

function placeOrder(store: OutboxStore, orderId: string, amount: number) {
  store.transaction((tx) => {
    tx.save(orderId, { status: 'placed', amount });
    tx.addEvent(orderId, 'OrderPlaced', { amount });
  });
}

describe('L1 · atomic write and relay', () => {
  it('commits the entity and its event together', () => {
    const store = new OutboxStore();
    placeOrder(store, 'order-1', 499);
    expect(store.getEntity('order-1')).toEqual({ status: 'placed', amount: 499 });
    const [rec] = store.outbox();
    expect(rec).toMatchObject({ aggregateId: 'order-1', type: 'OrderPlaced', payload: { amount: 499 }, seq: 1, status: 'pending', attempts: 0 });
    expect(typeof rec!.id).toBe('string');
  });

  it('writes nothing if the transaction throws, and rethrows the error', () => {
    const store = new OutboxStore();
    expect(() =>
      store.transaction((tx) => {
        tx.save('order-1', { status: 'placed' });
        tx.addEvent('order-1', 'OrderPlaced', {});
        throw new Error('payment declined');
      }),
    ).toThrow(/payment declined/);
    expect(store.getEntity('order-1')).toBeUndefined();
    expect(store.outbox()).toEqual([]);
  });

  it('numbers events per aggregate without gaps from rolled-back transactions', () => {
    const store = new OutboxStore();
    placeOrder(store, 'a', 1);
    expect(() =>
      store.transaction((tx) => {
        tx.addEvent('a', 'X', {});
        throw new Error('boom');
      }),
    ).toThrow(/boom/);
    store.transaction((tx) => {
      tx.addEvent('a', 'OrderShipped', {});
      tx.addEvent('b', 'OrderPlaced', {});
    });
    expect(store.outbox().map((r) => [r.aggregateId, r.seq])).toEqual([['a', 1], ['a', 2], ['b', 1]]);
    expect(new Set(store.outbox().map((r) => r.id)).size).toBe(3);
  });

  it('tx.get sees writes made earlier in the same transaction', () => {
    const store = new OutboxStore();
    store.transaction((tx) => {
      tx.save('x', 1);
      expect(tx.get('x')).toBe(1);
    });
    expect(store.transaction((tx) => tx.get('x'))).toBe(1);
  });

  it('relay publishes pending events in order and marks them published', async () => {
    const store = new OutboxStore();
    placeOrder(store, 'o1', 1);
    placeOrder(store, 'o2', 2);
    const sent: string[] = [];
    const relay = new OutboxRelay(store, async (e) => void sent.push(`${e.aggregateId}:${e.type}`));
    expect(await relay.relayOnce()).toEqual({ published: 2, failed: 0 });
    expect(sent).toEqual(['o1:OrderPlaced', 'o2:OrderPlaced']);
    expect(store.pending()).toEqual([]);
    expect(await relay.relayOnce()).toEqual({ published: 0, failed: 0 });
  });
});

describe('L2 · retries, at-least-once, per-aggregate order', () => {
  it('keeps a failed event pending and retries it on the next run', async () => {
    const store = new OutboxStore();
    placeOrder(store, 'o1', 1);
    const publish = vi.fn().mockRejectedValueOnce(new Error('broker down')).mockResolvedValue(undefined);
    const relay = new OutboxRelay(store, publish);
    expect(await relay.relayOnce()).toEqual({ published: 0, failed: 1 });
    expect(store.pending()[0]).toMatchObject({ attempts: 1, lastError: 'broker down' });
    expect(await relay.relayOnce()).toEqual({ published: 1, failed: 0 });
    expect(publish).toHaveBeenCalledTimes(2);
  });

  it('a failed event blocks later events of the same aggregate but not other aggregates', async () => {
    const store = new OutboxStore();
    placeOrder(store, 'a', 1);
    store.transaction((tx) => void tx.addEvent('a', 'OrderShipped', {}));
    placeOrder(store, 'b', 2);
    const sent: string[] = [];
    let failA = true;
    const relay = new OutboxRelay(store, async (e) => {
      if (e.aggregateId === 'a' && failA) throw new Error('timeout');
      sent.push(`${e.aggregateId}#${e.seq}`);
    });
    expect(await relay.relayOnce()).toEqual({ published: 1, failed: 1 });
    expect(sent).toEqual(['b#1']);
    failA = false;
    await relay.relayOnce();
    expect(sent).toEqual(['b#1', 'a#1', 'a#2']);
  });

  it('moves an event to dead letters after maxAttempts and stops blocking', async () => {
    const store = new OutboxStore();
    placeOrder(store, 'a', 1);
    store.transaction((tx) => void tx.addEvent('a', 'OrderShipped', {}));
    const sent: number[] = [];
    const relay = new OutboxRelay(
      store,
      async (e) => {
        if (e.seq === 1) throw new Error('poison');
        sent.push(e.seq);
      },
      { maxAttempts: 2 },
    );
    await relay.relayOnce();
    expect(sent).toEqual([]);
    await relay.relayOnce(); // second failure: now dead, and seq 2 may go
    expect(store.deadLetters()).toHaveLength(1);
    expect(store.deadLetters()[0]).toMatchObject({ seq: 1, attempts: 2, status: 'dead' });
    expect(sent).toEqual([2]);
  });

  it('is at-least-once: a lost acknowledgement causes a duplicate delivery', async () => {
    const store = new OutboxStore();
    placeOrder(store, 'o1', 1);
    const delivered: string[] = [];
    let first = true;
    const relay = new OutboxRelay(store, async (e) => {
      delivered.push(e.id); // the broker got it...
      if (first) {
        first = false;
        throw new Error('ack timeout'); // ...but the relay never heard back
      }
    });
    await relay.relayOnce();
    await relay.relayOnce();
    expect(delivered).toHaveLength(2);
    expect(delivered[0]).toBe(delivered[1]);
  });
});

describe('L3 · inbox dedupe for effectively-once', () => {
  const evt = (id: string): OutboxEvent => ({ id, aggregateId: 'o1', type: 'OrderPlaced', payload: {}, seq: 1 });

  it('runs the handler once per event id', async () => {
    const handler = vi.fn();
    const inbox = new InboxConsumer(handler);
    expect(await inbox.handle(evt('e1'))).toBe(true);
    expect(await inbox.handle(evt('e1'))).toBe(false);
    expect(await inbox.handle(evt('e2'))).toBe(true);
    expect(handler).toHaveBeenCalledTimes(2);
    expect(inbox.hasProcessed('e1')).toBe(true);
  });

  it('does not mark an event processed when the handler fails, so it can be retried', async () => {
    const handler = vi.fn().mockRejectedValueOnce(new Error('db busy')).mockResolvedValue(undefined);
    const inbox = new InboxConsumer(handler);
    await expect(inbox.handle(evt('e1'))).rejects.toThrow(/db busy/);
    expect(inbox.hasProcessed('e1')).toBe(false);
    expect(await inbox.handle(evt('e1'))).toBe(true);
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('handles two concurrent deliveries of the same event only once', async () => {
    let release!: () => void;
    const handler = vi.fn(() => new Promise<void>((r) => (release = r)));
    const inbox = new InboxConsumer(handler);
    const a = inbox.handle(evt('e1'));
    const b = inbox.handle(evt('e1'));
    release();
    expect(await Promise.all([a, b])).toEqual([true, false]);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('end to end: duplicates from the relay do not double-charge', async () => {
    const store = new OutboxStore();
    placeOrder(store, 'o1', 499);
    let charged = 0;
    const inbox = new InboxConsumer((e) => {
      charged += (e.payload as { amount: number }).amount;
    });
    let lostAck = true;
    const relay = new OutboxRelay(store, async (e) => {
      await inbox.handle(e);
      if (lostAck) {
        lostAck = false;
        throw new Error('ack timeout');
      }
    });
    await relay.relayOnce();
    await relay.relayOnce();
    expect(store.pending()).toEqual([]);
    expect(charged).toBe(499);
  });
});
