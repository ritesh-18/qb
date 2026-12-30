import { describe, it, expect, vi } from 'vitest';
import { ServiceRegistry, type InstanceInput, type WatchEvent } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

const inst = (id: string, extra: Partial<InstanceInput> = {}): InstanceInput => ({
  service: 'payments',
  id,
  host: `10.0.0.${id.length}`,
  port: 8080,
  ...extra,
});

describe('L1 · register, deregister, lookup', () => {
  it('registers instances and looks them up sorted by id', () => {
    const clock = fakeClock(100);
    const reg = new ServiceRegistry({ now: clock.now });
    reg.register(inst('p-2'));
    const created = reg.register(inst('p-1', { zone: 'ap-south-1a' }));
    expect(created).toMatchObject({ id: 'p-1', registeredAt: 100, lastHeartbeat: 100, zone: 'ap-south-1a' });
    expect(reg.lookup('payments').map((i) => i.id)).toEqual(['p-1', 'p-2']);
    expect(reg.lookup('unknown')).toEqual([]);
  });

  it('re-registering the same id updates it and keeps registeredAt', () => {
    const clock = fakeClock();
    const reg = new ServiceRegistry({ now: clock.now });
    reg.register(inst('p-1', { port: 8080 }));
    clock.advance(50);
    reg.register(inst('p-1', { port: 9090 }));
    const [only] = reg.lookup('payments');
    expect(reg.lookup('payments')).toHaveLength(1);
    expect(only).toMatchObject({ port: 9090, registeredAt: 0, lastHeartbeat: 50 });
  });

  it('deregister removes and reports whether it existed', () => {
    const reg = new ServiceRegistry();
    reg.register(inst('p-1'));
    reg.register(inst('o-1', { service: 'orders' }));
    expect(reg.serviceNames()).toEqual(['orders', 'payments']);
    expect(reg.deregister('payments', 'p-1')).toBe(true);
    expect(reg.deregister('payments', 'p-1')).toBe(false);
    expect(reg.serviceNames()).toEqual(['orders']);
  });

  it('returns copies, so callers cannot corrupt the registry', () => {
    const reg = new ServiceRegistry();
    reg.register(inst('p-1', { metadata: { version: '1.2.0' } }));
    const [a] = reg.lookup('payments');
    a!.port = 1;
    a!.metadata!.version = 'hacked';
    expect(reg.lookup('payments')[0]).toMatchObject({ port: 8080, metadata: { version: '1.2.0' } });
  });

  it('validates input', () => {
    const reg = new ServiceRegistry();
    expect(() => reg.register(inst('p', { port: 0 }))).toThrow(RangeError);
    expect(() => reg.register(inst('p', { port: 70000 }))).toThrow(RangeError);
    expect(() => reg.register(inst('p', { port: 80.5 }))).toThrow(RangeError);
    expect(() => reg.register(inst('', {}))).toThrow(/required/);
  });
});

describe('L2 · heartbeats with TTL expiry', () => {
  it('instances expire when no heartbeat arrives within ttlMs', () => {
    const clock = fakeClock();
    const reg = new ServiceRegistry({ ttlMs: 30_000, now: clock.now });
    reg.register(inst('p-1'));
    clock.advance(29_999);
    expect(reg.lookup('payments')).toHaveLength(1);
    clock.advance(1);
    expect(reg.lookup('payments')).toHaveLength(0);
  });

  it('heartbeats keep an instance alive', () => {
    const clock = fakeClock();
    const reg = new ServiceRegistry({ ttlMs: 1000, now: clock.now });
    reg.register(inst('p-1'));
    for (let i = 0; i < 5; i++) {
      clock.advance(900);
      expect(reg.heartbeat('payments', 'p-1')).toBe(true);
    }
    expect(reg.lookup('payments')[0]?.lastHeartbeat).toBe(4500);
  });

  it('a heartbeat for an expired or unknown instance returns false', () => {
    const clock = fakeClock();
    const reg = new ServiceRegistry({ ttlMs: 1000, now: clock.now });
    reg.register(inst('p-1'));
    clock.advance(1000);
    expect(reg.heartbeat('payments', 'p-1')).toBe(false);
    expect(reg.heartbeat('payments', 'nope')).toBe(false);
    reg.register(inst('p-1'));
    expect(reg.lookup('payments')[0]?.registeredAt).toBe(1000); // a fresh registration
  });

  it('sweep removes expired instances across services and returns them', () => {
    const clock = fakeClock();
    const reg = new ServiceRegistry({ ttlMs: 1000, now: clock.now });
    reg.register(inst('p-1'));
    reg.register(inst('o-1', { service: 'orders' }));
    clock.advance(500);
    reg.register(inst('p-2'));
    clock.advance(500);
    const removed = reg.sweep();
    expect(removed.map((i) => i.id).sort()).toEqual(['o-1', 'p-1']);
    expect(reg.serviceNames()).toEqual(['payments']);
    expect(reg.sweep()).toEqual([]);
  });
});

describe('L3 · watch subscriptions and zone-aware lookup', () => {
  it('watchers get added, updated and removed events for their service only', () => {
    const reg = new ServiceRegistry();
    const events: WatchEvent[] = [];
    reg.watch('payments', (e) => events.push(e));
    reg.register(inst('p-1'));
    reg.register(inst('p-1')); // identical: no event
    reg.register(inst('p-1', { port: 9000 }));
    reg.register(inst('o-1', { service: 'orders' }));
    reg.deregister('payments', 'p-1');
    expect(events.map((e) => [e.type, e.instance.id, e.reason])).toEqual([
      ['added', 'p-1', undefined],
      ['updated', 'p-1', undefined],
      ['removed', 'p-1', 'deregistered'],
    ]);
    expect(events[1]?.instance.port).toBe(9000);
  });

  it('expiry produces a removed event with reason expired', () => {
    const clock = fakeClock();
    const reg = new ServiceRegistry({ ttlMs: 100, now: clock.now });
    const listener = vi.fn();
    reg.register(inst('p-1'));
    reg.watch('payments', listener);
    clock.advance(100);
    reg.lookup('payments');
    reg.sweep(); // already gone: no second event
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ type: 'removed', reason: 'expired' }));
  });

  it('unsubscribe stops events, and a throwing watcher does not break others', () => {
    const onListenerError = vi.fn();
    const reg = new ServiceRegistry({ onListenerError });
    const good = vi.fn();
    reg.watch('payments', () => {
      throw new Error('bad watcher');
    });
    const off = reg.watch('payments', good);
    reg.register(inst('p-1'));
    expect(good).toHaveBeenCalledTimes(1);
    expect(onListenerError).toHaveBeenCalledTimes(1);
    off();
    reg.register(inst('p-2'));
    expect(good).toHaveBeenCalledTimes(1);
  });

  it('zone-aware lookup prefers the caller zone', () => {
    const reg = new ServiceRegistry();
    reg.register(inst('a1', { zone: 'zone-a' }));
    reg.register(inst('a2', { zone: 'zone-a' }));
    reg.register(inst('b1', { zone: 'zone-b' }));
    expect(reg.lookup('payments', { zone: 'zone-a' }).map((i) => i.id)).toEqual(['a1', 'a2']);
    expect(reg.lookup('payments', { zone: 'zone-b' }).map((i) => i.id)).toEqual(['b1']);
    expect(reg.lookup('payments', { zone: 'zone-c' }).map((i) => i.id)).toEqual(['a1', 'a2', 'b1']);
  });

  it('falls back to all zones when the local zone has fewer than minPerZone', () => {
    const reg = new ServiceRegistry({ minPerZone: 2 });
    reg.register(inst('a1', { zone: 'zone-a' }));
    reg.register(inst('a2', { zone: 'zone-a' }));
    reg.register(inst('b1', { zone: 'zone-b' }));
    expect(reg.lookup('payments', { zone: 'zone-a' })).toHaveLength(2);
    expect(reg.lookup('payments', { zone: 'zone-b' })).toHaveLength(3);
  });
});
