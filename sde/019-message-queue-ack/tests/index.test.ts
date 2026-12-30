import { describe, it, expect } from 'vitest';
import { MessageQueue } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

describe('L1 · enqueue, receive, ack', () => {
  it('receives messages in FIFO order', () => {
    const q = new MessageQueue<string>();
    q.enqueue('a');
    q.enqueue('b');
    q.enqueue('c');
    expect(q.receive(2).map((m) => m.body)).toEqual(['a', 'b']);
    expect(q.receive(5).map((m) => m.body)).toEqual(['c']);
  });

  it('a received message is hidden from other consumers', () => {
    const q = new MessageQueue<string>();
    q.enqueue('job');
    expect(q.receive()).toHaveLength(1);
    expect(q.receive()).toEqual([]);
  });

  it('ack deletes the message and returns true once', () => {
    const q = new MessageQueue<string>();
    const id = q.enqueue('job');
    const [m] = q.receive();
    expect(m!.id).toBe(id);
    expect(q.ack(m!.receiptHandle)).toBe(true);
    expect(q.ack(m!.receiptHandle)).toBe(false);
    expect(q.ack('no-such-handle')).toBe(false);
  });

  it('receive on an empty queue returns an empty array', () => {
    const q = new MessageQueue<number>();
    expect(q.receive(10)).toEqual([]);
  });

  it('rejects an invalid batch size', () => {
    const q = new MessageQueue<number>();
    expect(() => q.receive(0)).toThrow(RangeError);
  });
});

describe('L2 · visibility timeout and redelivery', () => {
  it('an unacked message becomes visible again after the timeout', () => {
    const clock = fakeClock();
    const q = new MessageQueue<string>({ now: clock.now, visibilityTimeoutMs: 1000 });
    q.enqueue('job');
    q.receive();
    clock.advance(999);
    expect(q.receive()).toEqual([]);
    clock.advance(1);
    const [again] = q.receive();
    expect(again!.body).toBe('job');
    expect(again!.receiveCount).toBe(2);
  });

  it('a stale receipt handle cannot ack after redelivery', () => {
    const clock = fakeClock();
    const q = new MessageQueue<string>({ now: clock.now, visibilityTimeoutMs: 100 });
    q.enqueue('job');
    const [first] = q.receive();
    clock.advance(100);
    const [second] = q.receive();
    expect(q.ack(first!.receiptHandle)).toBe(false); // consumer 1 was too slow
    expect(q.ack(second!.receiptHandle)).toBe(true);
    expect(q.stats()).toEqual({ visible: 0, inFlight: 0, delayed: 0 });
  });

  it('a redelivered message keeps its place at the front', () => {
    const clock = fakeClock();
    const q = new MessageQueue<string>({ now: clock.now, visibilityTimeoutMs: 100 });
    q.enqueue('a');
    q.enqueue('b');
    q.receive(); // a in flight
    clock.advance(100);
    expect(q.receive(2).map((m) => m.body)).toEqual(['a', 'b']);
  });

  it('per-receive visibility timeout overrides the default', () => {
    const clock = fakeClock();
    const q = new MessageQueue<string>({ now: clock.now, visibilityTimeoutMs: 10_000 });
    q.enqueue('job');
    q.receive(1, { visibilityTimeoutMs: 50 });
    clock.advance(50);
    expect(q.receive()).toHaveLength(1);
  });

  it('nack makes the message visible straight away', () => {
    const clock = fakeClock();
    const q = new MessageQueue<string>({ now: clock.now });
    q.enqueue('job');
    const [m] = q.receive();
    expect(q.stats()).toEqual({ visible: 0, inFlight: 1, delayed: 0 });
    expect(q.nack(m!.receiptHandle)).toBe(true);
    expect(q.stats()).toEqual({ visible: 1, inFlight: 0, delayed: 0 });
    expect(q.receive()[0]!.receiveCount).toBe(2);
    expect(q.nack(m!.receiptHandle)).toBe(false);
  });
});

describe('L3 · dead-letter queue, delays, FIFO groups', () => {
  it('moves a message to the DLQ after maxReceives failed receives', () => {
    const clock = fakeClock();
    const dlq = new MessageQueue<string>({ now: clock.now });
    const q = new MessageQueue<string>({ now: clock.now, visibilityTimeoutMs: 10, maxReceives: 2, deadLetterQueue: dlq });
    q.enqueue('poison');
    q.enqueue('good');
    expect(q.receive()[0]!.body).toBe('poison'); // receive 1
    clock.advance(10);
    expect(q.receive()[0]!.body).toBe('poison'); // receive 2
    clock.advance(10);
    expect(q.receive().map((m) => m.body)).toEqual(['good']); // poison skipped and moved
    expect(dlq.receive().map((m) => m.body)).toEqual(['poison']);
  });

  it('requires maxReceives and deadLetterQueue together', () => {
    expect(() => new MessageQueue({ maxReceives: 3 })).toThrow(RangeError);
    expect(() => new MessageQueue({ maxReceives: 0, deadLetterQueue: new MessageQueue() })).toThrow(RangeError);
  });

  it('delayed messages stay hidden until their delay passes', () => {
    const clock = fakeClock();
    const q = new MessageQueue<string>({ now: clock.now });
    q.enqueue('later', { delayMs: 500 });
    q.enqueue('now');
    expect(q.receive(10).map((m) => m.body)).toEqual(['now']);
    expect(q.stats().delayed).toBe(1);
    clock.advance(500);
    expect(q.receive(10).map((m) => m.body)).toEqual(['later']);
  });

  it('only one message per FIFO group is in flight at a time', () => {
    const clock = fakeClock();
    const q = new MessageQueue<string>({ now: clock.now });
    q.enqueue('u1-step1', { groupId: 'user1' });
    q.enqueue('u1-step2', { groupId: 'user1' });
    q.enqueue('u2-step1', { groupId: 'user2' });
    q.enqueue('loose');
    const batch = q.receive(10);
    expect(batch.map((m) => m.body)).toEqual(['u1-step1', 'u2-step1', 'loose']);
    expect(q.receive(10)).toEqual([]); // u1-step2 waits for u1-step1
    q.ack(batch[0]!.receiptHandle);
    expect(q.receive(10).map((m) => m.body)).toEqual(['u1-step2']);
  });

  it('a timed-out group message is redelivered before the rest of its group', () => {
    const clock = fakeClock();
    const q = new MessageQueue<string>({ now: clock.now, visibilityTimeoutMs: 100 });
    q.enqueue('first', { groupId: 'g' });
    q.enqueue('second', { groupId: 'g' });
    q.receive();
    clock.advance(100);
    expect(q.receive(10).map((m) => m.body)).toEqual(['first']);
  });
});
