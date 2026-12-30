import { describe, it, expect, vi } from 'vitest';
import { TypedEmitter } from '../src/index';

interface Events {
  login: { userId: string };
  logout: { userId: string };
  tick: number;
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

async function flush() {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

describe('L1 · on, off, emit', () => {
  it('calls listeners with the payload, in the order they were added', () => {
    const em = new TypedEmitter<Events>();
    const order: string[] = [];
    em.on('login', (p) => order.push(`a:${p.userId}`));
    em.on('login', (p) => order.push(`b:${p.userId}`));
    em.emit('login', { userId: 'u1' });
    expect(order).toEqual(['a:u1', 'b:u1']);
  });

  it('emit returns whether anyone was listening', () => {
    const em = new TypedEmitter<Events>();
    expect(em.emit('tick', 1)).toBe(false);
    em.on('tick', () => {});
    expect(em.emit('tick', 2)).toBe(true);
  });

  it('off and the returned unsubscribe both remove a listener', () => {
    const em = new TypedEmitter<Events>();
    const a = vi.fn();
    const b = vi.fn();
    em.on('tick', a);
    const unsubscribeB = em.on('tick', b);
    expect(em.off('tick', a)).toBe(true);
    expect(em.off('tick', a)).toBe(false);
    unsubscribeB();
    em.emit('tick', 1);
    expect(a).not.toHaveBeenCalled();
    expect(b).not.toHaveBeenCalled();
    expect(em.listenerCount('tick')).toBe(0);
  });

  it('events are independent', () => {
    const em = new TypedEmitter<Events>();
    const onLogin = vi.fn();
    em.on('login', onLogin);
    em.emit('logout', { userId: 'x' });
    expect(onLogin).not.toHaveBeenCalled();
    expect(em.listenerCount('login')).toBe(1);
  });

  it('a listener added during emit is not called in that emit', () => {
    const em = new TypedEmitter<Events>();
    const late = vi.fn();
    em.on('tick', () => {
      em.on('tick', late);
    });
    em.emit('tick', 1);
    expect(late).not.toHaveBeenCalled();
    em.emit('tick', 2);
    expect(late).toHaveBeenCalledWith(2);
  });
});

describe('L2 · once, prependListener, wildcard', () => {
  it('once fires a single time', () => {
    const em = new TypedEmitter<Events>();
    const fn = vi.fn();
    em.once('tick', fn);
    em.emit('tick', 1);
    em.emit('tick', 2);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(1);
    expect(em.listenerCount('tick')).toBe(0);
  });

  it('a once listener can be removed with off before it fires', () => {
    const em = new TypedEmitter<Events>();
    const fn = vi.fn();
    em.once('tick', fn);
    expect(em.off('tick', fn)).toBe(true);
    em.emit('tick', 1);
    expect(fn).not.toHaveBeenCalled();
  });

  it('a once listener that re-emits is not called twice', () => {
    const em = new TypedEmitter<Events>();
    const fn = vi.fn((n: number) => {
      if (n === 1) em.emit('tick', 2);
    });
    em.once('tick', fn);
    em.emit('tick', 1);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('prependListener runs before existing listeners', () => {
    const em = new TypedEmitter<Events>();
    const order: string[] = [];
    em.on('tick', () => order.push('normal'));
    em.prependListener('tick', () => order.push('first'));
    em.emit('tick', 0);
    expect(order).toEqual(['first', 'normal']);
  });

  it('onAny receives every event after the specific listeners', () => {
    const em = new TypedEmitter<Events>();
    const seen: string[] = [];
    em.on('login', () => seen.push('login-listener'));
    const stop = em.onAny((event, payload) => seen.push(`any:${String(event)}:${JSON.stringify(payload)}`));
    em.emit('login', { userId: 'u1' });
    expect(em.emit('tick', 5)).toBe(true); // a wildcard counts as a listener
    stop();
    em.emit('tick', 6);
    expect(seen).toEqual(['login-listener', 'any:login:{"userId":"u1"}', 'any:tick:5']);
  });
});

describe('L3 · async emit, error isolation, max listeners', () => {
  it('a throwing listener does not stop the others; errors go to onError', () => {
    const onError = vi.fn();
    const em = new TypedEmitter<Events>({ onError });
    const after = vi.fn();
    const boom = new Error('boom');
    em.on('tick', () => {
      throw boom;
    });
    em.on('tick', after);
    em.emit('tick', 1);
    expect(after).toHaveBeenCalledWith(1);
    expect(onError).toHaveBeenCalledWith(boom, 'tick');
  });

  it('without onError, emit throws AggregateError after running every listener', () => {
    const em = new TypedEmitter<Events>();
    const after = vi.fn();
    em.on('tick', () => {
      throw new Error('one');
    });
    em.on('tick', after);
    expect(() => em.emit('tick', 1)).toThrow(AggregateError);
    expect(after).toHaveBeenCalled();
  });

  it('emitAsync serial waits for each listener before starting the next', async () => {
    const em = new TypedEmitter<Events>();
    const d = deferred();
    const log: string[] = [];
    em.on('tick', async () => {
      log.push('a start');
      await d.promise;
      log.push('a end');
    });
    em.on('tick', () => {
      log.push('b');
    });
    const p = em.emitAsync('tick', 1, { mode: 'serial' });
    await flush();
    expect(log).toEqual(['a start']);
    d.resolve();
    await expect(p).resolves.toBe(true);
    expect(log).toEqual(['a start', 'a end', 'b']);
  });

  it('emitAsync parallel starts all listeners at once and isolates failures', async () => {
    const onError = vi.fn();
    const em = new TypedEmitter<Events>({ onError });
    const d = deferred();
    const log: string[] = [];
    em.on('tick', async () => {
      log.push('a start');
      await d.promise;
      log.push('a end');
    });
    em.on('tick', async () => {
      log.push('b');
      throw new TypeError('b failed');
    });
    const p = em.emitAsync('tick', 1, { mode: 'parallel' });
    await flush();
    expect(log).toEqual(['a start', 'b']);
    d.resolve();
    await p;
    expect(log).toContain('a end');
    expect(onError).toHaveBeenCalledWith(expect.any(TypeError), 'tick');
  });

  it('emitAsync without onError rejects with AggregateError', async () => {
    const em = new TypedEmitter<Events>();
    em.on('tick', async () => {
      throw new Error('x');
    });
    await expect(em.emitAsync('tick', 1)).rejects.toThrow(AggregateError);
  });

  it('warns once when an event has more than maxListeners', () => {
    const onWarning = vi.fn();
    const em = new TypedEmitter<Events>({ maxListeners: 2, onWarning });
    em.on('tick', () => {});
    em.on('tick', () => {});
    expect(onWarning).not.toHaveBeenCalled();
    em.on('tick', () => {});
    em.on('tick', () => {});
    expect(onWarning).toHaveBeenCalledTimes(1);
    expect(onWarning.mock.calls[0]![0]).toMatch(/tick/);
    const unlimited = new TypedEmitter<Events>({ maxListeners: 0, onWarning: vi.fn() });
    for (let i = 0; i < 50; i++) unlimited.on('tick', () => {});
    expect(unlimited.listenerCount('tick')).toBe(50);
  });
});
