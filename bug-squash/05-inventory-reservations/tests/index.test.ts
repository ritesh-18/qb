import { describe, it, expect, beforeEach } from 'vitest';
import {
  InventoryStore,
  ReservationService,
  OutOfStockError,
  QuantityError,
  ReservationError,
  KeyedMutex,
} from '../src/index';

const T0 = Date.UTC(2026, 10, 11, 6, 30); // 11 Nov 2026, 12:00 IST, the big sale
const MIN = 60_000;

let clock: number;
let store: InventoryStore;
let svc: ReservationService;

beforeEach(() => {
  clock = T0;
  store = new InventoryStore();
  svc = new ReservationService(store, { now: () => clock, holdMs: 10 * MIN });
});

describe('reserving', () => {
  it('a reservation takes units out of available stock', async () => {
    store.addSku('PHONE-128', 10);
    const r = await svc.reserve('PHONE-128', 2);
    expect(r.status).toBe('active');
    expect(r.expiresAt).toBe(T0 + 10 * MIN);
    expect(await svc.available('PHONE-128')).toBe(8);
  });

  it('refuses more than is available', async () => {
    store.addSku('PHONE-128', 1);
    await expect(svc.reserve('PHONE-128', 2)).rejects.toThrow(OutOfStockError);
  });

  it('validates the quantity and the per-order limit', async () => {
    store.addSku('PHONE-128', 50);
    await expect(svc.reserve('PHONE-128', 0)).rejects.toThrow(QuantityError);
    await expect(svc.reserve('PHONE-128', 1.5)).rejects.toThrow(QuantityError);
    await expect(svc.reserve('PHONE-128', 6)).rejects.toThrow(QuantityError);
  });

  it('two shoppers racing for the last unit: exactly one wins', async () => {
    store.addSku('PS5', 1);
    const results = await Promise.allSettled([svc.reserve('PS5', 1), svc.reserve('PS5', 1)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await svc.available('PS5')).toBe(0);
  });
});

describe('confirming', () => {
  it('confirm turns the hold into a sale', async () => {
    store.addSku('PHONE-128', 10);
    const r = await svc.reserve('PHONE-128', 2);
    const c = await svc.confirm(r.id, 'ORD-1001');
    expect(c.status).toBe('confirmed');
    expect(await svc.stock('PHONE-128')).toMatchObject({ onHand: 8, reserved: 0, available: 8 });
  });

  it('cannot confirm the same hold twice', async () => {
    store.addSku('PHONE-128', 10);
    const r = await svc.reserve('PHONE-128', 1);
    await svc.confirm(r.id, 'ORD-1');
    await expect(svc.confirm(r.id, 'ORD-2')).rejects.toThrow(ReservationError);
  });
});

describe('releasing', () => {
  it('release gives the units back', async () => {
    store.addSku('PHONE-128', 10);
    const r = await svc.reserve('PHONE-128', 3);
    await svc.release(r.id);
    expect(await svc.available('PHONE-128')).toBe(10);
    expect(svc.get(r.id).status).toBe('released');
  });

  it('releasing twice gives the units back once', async () => {
    store.addSku('PHONE-128', 10);
    const r = await svc.reserve('PHONE-128', 3);
    await svc.release(r.id);
    await svc.release(r.id);
    expect(await svc.stock('PHONE-128')).toMatchObject({ onHand: 10, reserved: 0, available: 10 });
  });

  it('releasing after confirm does not put sold units back', async () => {
    store.addSku('PHONE-128', 10);
    const r = await svc.reserve('PHONE-128', 2);
    await svc.confirm(r.id, 'ORD-7');
    await svc.release(r.id);
    expect(await svc.available('PHONE-128')).toBe(8);
  });
});

describe('expiry', () => {
  it('the sweeper expires a hold that has run out', async () => {
    store.addSku('PHONE-128', 10);
    const r = await svc.reserve('PHONE-128', 4);
    clock = T0 + 10 * MIN;
    expect(await svc.sweepExpired()).toBe(1);
    expect(svc.get(r.id).status).toBe('expired');
    expect(await svc.available('PHONE-128')).toBe(10);
  });

  it('the sweeper leaves holds that still have time', async () => {
    store.addSku('PHONE-128', 10);
    await svc.reserve('PHONE-128', 4);
    clock = T0 + 9 * MIN;
    expect(await svc.sweepExpired()).toBe(0);
    expect(await svc.available('PHONE-128')).toBe(6);
  });

  it('the sweeper expires every hold that has run out', async () => {
    store.addSku('PHONE-128', 20);
    for (let i = 0; i < 4; i++) await svc.reserve('PHONE-128', 2);
    clock = T0 + 11 * MIN;
    expect(await svc.sweepExpired()).toBe(4);
    expect(await svc.available('PHONE-128')).toBe(20);
  });
});

describe('carts and locks', () => {
  it('reserves every item in a cart', async () => {
    store.addSku('PHONE-128', 10);
    store.addSku('CASE', 10);
    const rs = await svc.reserveCart([{ sku: 'PHONE-128', qty: 1 }, { sku: 'CASE', qty: 2 }]);
    expect(rs.map((r) => r.status)).toEqual(['active', 'active']);
    expect(await svc.available('CASE')).toBe(8);
  });

  it('the mutex runs same-key work one at a time', async () => {
    const m = new KeyedMutex();
    const log: string[] = [];
    const job = (name: string) => async () => {
      log.push(`${name}:start`);
      await Promise.resolve();
      log.push(`${name}:end`);
    };
    await Promise.all([m.run('k', job('a')), m.run('k', job('b'))]);
    expect(log).toEqual(['a:start', 'a:end', 'b:start', 'b:end']);
  });
});

describe('catalogue', () => {
  it('each product has its own stock and settings', async () => {
    store.addSku('TV-55', 4, { maxPerOrder: 1 });
    store.addSku('EARBUDS', 200);
    await svc.reserve('EARBUDS', 3);
    expect(await svc.available('TV-55')).toBe(4);
    expect(await svc.available('EARBUDS')).toBe(197);
    await expect(svc.reserve('TV-55', 2)).rejects.toThrow(QuantityError);
  });
});
