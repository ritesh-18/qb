import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventBus, TimeoutError, describeError } from '../src/index';

type Events = {
  'order:placed': { orderId: string; amountPaise: number };
  'order:paid': { orderId: string };
  'rider:assigned': { orderId: string; rider: string };
};

const order = { orderId: 'ZMT-1001', amountPaise: 45000 };

describe('subscribing', () => {
  it('delivers the payload to every subscriber', async () => {
    const bus = new EventBus<Events>();
    const seen: string[] = [];
    bus.on('order:placed', (p) => void seen.push(`kitchen:${p.orderId}`));
    bus.on('order:placed', (p) => void seen.push(`sms:${p.orderId}`));
    const res = await bus.emit('order:placed', order);
    expect(seen).toEqual(['kitchen:ZMT-1001', 'sms:ZMT-1001']);
    expect(res).toEqual({ delivered: 2, failed: 0 });
  });

  it('the returned function unsubscribes', async () => {
    const bus = new EventBus<Events>();
    const handler = vi.fn();
    const unsubscribe = bus.on('order:paid', handler);
    unsubscribe();
    await bus.emit('order:paid', { orderId: 'A' });
    expect(handler).not.toHaveBeenCalled();
    expect(bus.listenerCount('order:paid')).toBe(0);
  });

  it('off removes a handler by reference', async () => {
    const bus = new EventBus<Events>();
    const handler = vi.fn();
    bus.on('order:paid', handler);
    expect(bus.off('order:paid', handler)).toBe(true);
    expect(bus.off('order:paid', handler)).toBe(false);
    await bus.emit('order:paid', { orderId: 'A' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('emitting an event nobody listens to is fine', async () => {
    const bus = new EventBus<Events>();
    expect(await bus.emit('rider:assigned', { orderId: 'A', rider: 'Imran' })).toEqual({ delivered: 0, failed: 0 });
  });
});

describe('ordering', () => {
  it('awaits each async handler before starting the next', async () => {
    const bus = new EventBus<Events>();
    const log: string[] = [];
    bus.on('order:paid', async () => {
      await new Promise((r) => setTimeout(r, 5));
      log.push('ledger');
    });
    bus.on('order:paid', () => void log.push('email'));
    await bus.emit('order:paid', { orderId: 'A' });
    expect(log).toEqual(['ledger', 'email']);
  });

  it('runs higher-priority handlers first', async () => {
    const bus = new EventBus<Events>();
    const log: string[] = [];
    bus.on('order:placed', () => void log.push('analytics'), { priority: 0 });
    bus.on('order:placed', () => void log.push('fraud-check'), { priority: 10 });
    bus.on('order:placed', () => void log.push('kitchen'), { priority: 5 });
    await bus.emit('order:placed', order);
    expect(log).toEqual(['fraud-check', 'kitchen', 'analytics']);
  });

  it('a handler that unsubscribes itself does not stop the next handler', async () => {
    const bus = new EventBus<Events>();
    const log: string[] = [];
    const stop = bus.on('order:paid', () => {
      log.push('first');
      stop();
    });
    bus.on('order:paid', () => void log.push('second'));
    bus.on('order:paid', () => void log.push('third'));
    await bus.emit('order:paid', { orderId: 'A' });
    expect(log).toEqual(['first', 'second', 'third']);
  });
});

describe('errors', () => {
  it('a failing handler does not stop the others', async () => {
    const bus = new EventBus<Events>();
    const after = vi.fn();
    bus.on('order:paid', async () => {
      throw new Error('ledger down');
    });
    bus.on('order:paid', after);
    const res = await bus.emit('order:paid', { orderId: 'A' });
    expect(after).toHaveBeenCalledOnce();
    expect(res).toEqual({ delivered: 1, failed: 1 });
  });

  it('reports each failure with the event name', async () => {
    const onError = vi.fn();
    const bus = new EventBus<Events>({ onError });
    bus.on('order:paid', () => {
      throw new Error('sms gateway timeout');
    });
    await bus.emit('order:paid', { orderId: 'A' });
    expect(onError).toHaveBeenCalledOnce();
    const [error, event] = onError.mock.calls[0]!;
    expect(describeError(error)).toBe('Error: sms gateway timeout');
    expect(event).toBe('order:paid');
  });
});

describe('once', () => {
  it('runs once across emits', async () => {
    const bus = new EventBus<Events>();
    const handler = vi.fn();
    bus.once('rider:assigned', handler);
    await bus.emit('rider:assigned', { orderId: 'A', rider: 'Imran' });
    await bus.emit('rider:assigned', { orderId: 'A', rider: 'Suresh' });
    expect(handler).toHaveBeenCalledOnce();
    expect(handler).toHaveBeenCalledWith({ orderId: 'A', rider: 'Imran' });
  });

  it('runs once even when two emits overlap', async () => {
    const bus = new EventBus<Events>();
    const handler = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
    bus.once('rider:assigned', handler);
    await Promise.all([
      bus.emit('rider:assigned', { orderId: 'A', rider: 'Imran' }),
      bus.emit('rider:assigned', { orderId: 'A', rider: 'Suresh' }),
    ]);
    expect(handler).toHaveBeenCalledOnce();
  });
});

describe('waitFor', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('resolves with the next payload', async () => {
    const bus = new EventBus<Events>();
    const paid = bus.waitFor('order:paid', 30_000);
    await bus.emit('order:paid', { orderId: 'ZMT-1001' });
    await expect(paid).resolves.toEqual({ orderId: 'ZMT-1001' });
  });

  it('rejects with TimeoutError when nothing arrives', async () => {
    const bus = new EventBus<Events>();
    const paid = bus.waitFor('order:paid', 30_000);
    const assertion = expect(paid).rejects.toBeInstanceOf(TimeoutError);
    await vi.advanceTimersByTimeAsync(30_000);
    await assertion;
  });
});

describe('leak warnings', () => {
  it('warns when an event has more listeners than the limit', () => {
    const onWarning = vi.fn();
    const bus = new EventBus<Events>({ maxListeners: 2, onWarning });
    bus.on('order:paid', () => {});
    bus.on('order:paid', () => {});
    expect(onWarning).not.toHaveBeenCalled();
    bus.on('order:paid', () => {});
    expect(onWarning).toHaveBeenCalledWith(expect.stringContaining('3 listeners for "order:paid"'));
  });
});
