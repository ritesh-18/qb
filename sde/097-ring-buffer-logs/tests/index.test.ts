import { describe, it, expect } from 'vitest';
import { RingBuffer, BufferFullError, LogBuffer, SequenceGapError } from '../src/index';

describe('L1 · fixed-size ring buffer', () => {
  it('keeps items in insertion order up to capacity', () => {
    const b = new RingBuffer<string>(3);
    b.push('a');
    b.push('b');
    expect(b.toArray()).toEqual(['a', 'b']);
    expect(b.size).toBe(2);
    expect(b.capacity).toBe(3);
    expect(b.isFull).toBe(false);
  });

  it('overwrites the oldest item when full', () => {
    const b = new RingBuffer<number>(3);
    for (let i = 1; i <= 5; i++) expect(b.push(i)).toBe(true);
    expect(b.toArray()).toEqual([3, 4, 5]);
    expect(b.isFull).toBe(true);
    expect(b.size).toBe(3);
  });

  it('shift removes the oldest item, and returns undefined when empty', () => {
    const b = new RingBuffer<number>(2);
    expect(b.shift()).toBeUndefined();
    b.push(1);
    b.push(2);
    b.push(3); // overwrites 1
    expect(b.shift()).toBe(2);
    expect(b.shift()).toBe(3);
    expect(b.shift()).toBeUndefined();
    expect(b.size).toBe(0);
  });

  it('wraps around correctly after mixed push and shift', () => {
    const b = new RingBuffer<number>(3);
    b.push(1); b.push(2); b.push(3);
    b.shift(); b.shift();
    b.push(4); b.push(5);
    expect(b.toArray()).toEqual([3, 4, 5]);
  });

  it('works with capacity 1 and rejects invalid capacity', () => {
    const b = new RingBuffer<string>(1);
    b.push('x');
    b.push('y');
    expect(b.toArray()).toEqual(['y']);
    expect(() => new RingBuffer(0)).toThrow(RangeError);
    expect(() => new RingBuffer(1.5)).toThrow(RangeError);
  });

  it('is O(1) per push: 500k pushes finish quickly', () => {
    const b = new RingBuffer<number>(1000);
    const start = performance.now();
    for (let i = 0; i < 500_000; i++) b.push(i);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(b.tail(1)).toEqual([499_999]);
  });
});

describe('L2 · tail, iterator and overflow policy', () => {
  it('tail(n) returns the newest n items, oldest first', () => {
    const b = new RingBuffer<number>(5);
    for (let i = 1; i <= 7; i++) b.push(i);
    expect(b.tail(2)).toEqual([6, 7]);
    expect(b.tail(10)).toEqual([3, 4, 5, 6, 7]);
    expect(b.tail(0)).toEqual([]);
    expect(() => b.tail(-1)).toThrow(RangeError);
  });

  it('is iterable from oldest to newest', () => {
    const b = new RingBuffer<string>(3);
    ['a', 'b', 'c', 'd'].forEach((x) => b.push(x));
    expect([...b]).toEqual(['b', 'c', 'd']);
    const seen: string[] = [];
    for (const x of b) seen.push(x);
    expect(seen).toEqual(['b', 'c', 'd']);
  });

  it("'reject' policy keeps old items and returns false", () => {
    const b = new RingBuffer<number>(2, { policy: 'reject' });
    expect(b.push(1)).toBe(true);
    expect(b.push(2)).toBe(true);
    expect(b.push(3)).toBe(false);
    expect(b.toArray()).toEqual([1, 2]);
    expect(b.dropped).toBe(1);
  });

  it("'throw' policy throws BufferFullError and keeps old items", () => {
    const b = new RingBuffer<number>(1, { policy: 'throw' });
    b.push(1);
    expect(() => b.push(2)).toThrow(BufferFullError);
    expect(b.toArray()).toEqual([1]);
    b.shift();
    expect(b.push(3)).toBe(true);
  });

  it('dropped counts overwritten items too', () => {
    const b = new RingBuffer<number>(2);
    for (let i = 0; i < 5; i++) b.push(i);
    expect(b.dropped).toBe(3);
  });
});

describe('L3 · multi-producer log with reader cursors', () => {
  it('assigns global sequence numbers across producers', () => {
    const log = new LogBuffer(10);
    const a = log.append('api', 1, 'start');
    const b = log.append('worker', 1, 'job');
    const c = log.append('api', 2, 'done');
    expect([a?.seq, b?.seq, c?.seq]).toEqual([1, 2, 3]);
    expect(log.lastSeq).toBe(3);
    expect(c).toEqual({ seq: 3, producer: 'api', producerSeq: 2, message: 'done' });
  });

  it('ignores duplicate producer sequence numbers (retries)', () => {
    const log = new LogBuffer(10);
    log.append('api', 1, 'a');
    log.append('api', 2, 'b');
    expect(log.append('api', 2, 'b again')).toBeNull();
    expect(log.append('api', 1, 'a again')).toBeNull();
    expect(log.lastSeq).toBe(2);
  });

  it('throws SequenceGapError when a producer skips a number', () => {
    const log = new LogBuffer(10);
    log.append('api', 1, 'a');
    let err: unknown;
    try { log.append('api', 3, 'c'); } catch (e) { err = e; }
    expect(err).toBeInstanceOf(SequenceGapError);
    expect(err).toMatchObject({ producer: 'api', expected: 2, got: 3 });
    expect(() => log.append('db', 2, 'x')).toThrow(SequenceGapError);
    expect(log.lastSeq).toBe(1);
  });

  it('readers have independent cursors and poll in batches', () => {
    const log = new LogBuffer(10);
    for (let i = 1; i <= 5; i++) log.append('p', i, `m${i}`);
    const fast = log.reader();
    const slow = log.reader();
    expect(fast.poll(3).entries.map((e) => e.seq)).toEqual([1, 2, 3]);
    expect(fast.lag).toBe(2);
    expect(fast.poll().entries.map((e) => e.seq)).toEqual([4, 5]);
    expect(fast.poll()).toEqual({ entries: [], missed: 0 });
    expect(slow.lag).toBe(5);
    expect(slow.poll(1).entries[0]?.message).toBe('m1');
  });

  it('a reader that falls behind is told how many entries it missed', () => {
    const log = new LogBuffer(3);
    const r = log.reader();
    for (let i = 1; i <= 7; i++) log.append('p', i, `m${i}`);
    expect(r.lag).toBe(7);
    expect(log.oldestSeq).toBe(5);
    const res = r.poll();
    expect(res.missed).toBe(4);
    expect(res.entries.map((e) => e.seq)).toEqual([5, 6, 7]);
    expect(r.lag).toBe(0);
  });

  it("a 'latest' reader only sees new entries", () => {
    const log = new LogBuffer(5);
    log.append('p', 1, 'old');
    const r = log.reader('latest');
    expect(r.lag).toBe(0);
    log.append('p', 2, 'new');
    expect(r.poll()).toEqual({
      entries: [{ seq: 2, producer: 'p', producerSeq: 2, message: 'new' }],
      missed: 0,
    });
  });
});
