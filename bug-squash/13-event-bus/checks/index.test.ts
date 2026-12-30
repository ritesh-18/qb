import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventBus, TimeoutError } from '../src/index';

type Events = Record<string, { orderId: string }>;

describe('checks: unsubscribed events are forgotten', () => {
  it('per-order events leave nothing behind once everyone unsubscribes', () => {
    const bus = new EventBus<Events>();
    for (let i = 0; i < 1000; i++) {
      const stop = bus.on(`order:${i}:status`, () => {});
      stop();
    }
    expect(bus.eventNames()).toEqual([]);
  });

  it('a once handler that has fired leaves nothing behind', async () => {
    const bus = new EventBus<Events>();
    bus.once('order:7:delivered', () => {});
    await bus.emit('order:7:delivered', { orderId: '7' });
    expect(bus.eventNames()).toEqual([]);
  });
});

describe('checks: waitFor cleans up after a timeout', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('removes its listener when it times out', async () => {
    const bus = new EventBus<Events>();
    const p = bus.waitFor('payment:confirmed', 1000).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await p).toBeInstanceOf(TimeoutError);
    expect(bus.listenerCount('payment:confirmed')).toBe(0);
  });

  it('many timed-out waits never trigger a leak warning', async () => {
    const onWarning = vi.fn();
    const bus = new EventBus<Events>({ maxListeners: 10, onWarning });
    for (let i = 0; i < 20; i++) {
      const p = bus.waitFor('payment:confirmed', 1000).catch(() => undefined);
      await vi.advanceTimersByTimeAsync(1000);
      await p;
    }
    expect(onWarning).not.toHaveBeenCalled();
  });

  it('clears its timer when the event arrives', async () => {
    const bus = new EventBus<Events>();
    const p = bus.waitFor('payment:confirmed', 1000);
    await bus.emit('payment:confirmed', { orderId: '1' });
    await p;
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('checks: earlier fixes hold up', () => {
  it('a handler added during emit does not run in that same emit', async () => {
    const bus = new EventBus<Events>();
    const late = vi.fn();
    bus.on('order:paid', () => {
      bus.on('order:paid', late);
    });
    await bus.emit('order:paid', { orderId: '1' });
    expect(late).not.toHaveBeenCalled();
  });

  it('equal priorities keep registration order, around higher and lower ones', async () => {
    const bus = new EventBus<Events>();
    const log: string[] = [];
    bus.on('x', () => void log.push('a0'));
    bus.on('x', () => void log.push('b5'), { priority: 5 });
    bus.on('x', () => void log.push('c0'));
    bus.on('x', () => void log.push('d5'), { priority: 5 });
    bus.on('x', () => void log.push('e-1'), { priority: -1 });
    await bus.emit('x', { orderId: '1' });
    expect(log).toEqual(['b5', 'd5', 'a0', 'c0', 'e-1']);
  });

  it('a once handler among normal handlers: overlapping emits, each runs the right number of times', async () => {
    const bus = new EventBus<Events>();
    const onceH = vi.fn(async () => {
      await Promise.resolve();
    });
    const always = vi.fn();
    bus.once('x', onceH);
    bus.on('x', always);
    await Promise.all([bus.emit('x', { orderId: '1' }), bus.emit('x', { orderId: '2' })]);
    expect(onceH).toHaveBeenCalledTimes(1);
    expect(always).toHaveBeenCalledTimes(2);
  });

  it('rejected promises and sync throws both reach onError', async () => {
    const onError = vi.fn();
    const bus = new EventBus<Events>({ onError });
    bus.on('x', () => {
      throw new Error('sync');
    });
    bus.on('x', () => Promise.reject(new Error('async')));
    const res = await bus.emit('x', { orderId: '1' });
    expect(res.failed).toBe(2);
    expect(onError).toHaveBeenCalledTimes(2);
  });
});
