import { describe, it, expect, beforeEach } from 'vitest';
import { InventoryStore, ReservationService, OutOfStockError, ReservationExpiredError } from '../src/index';

const T0 = Date.UTC(2026, 10, 11, 6, 30);
const MIN = 60_000;

let clock: number;
let store: InventoryStore;
let svc: ReservationService;

beforeEach(() => {
  clock = T0;
  store = new InventoryStore();
  svc = new ReservationService(store, { now: () => clock, holdMs: 10 * MIN });
});

describe('holds that have run out', () => {
  it('confirm after the hold expired fails, even before the sweeper runs', async () => {
    store.addSku('SNEAKER-9', 5);
    const r = await svc.reserve('SNEAKER-9', 1);
    clock = T0 + 14 * MIN;
    await expect(svc.confirm(r.id, 'ORD-1')).rejects.toThrow(ReservationExpiredError);
    expect(svc.get(r.id).status).toBe('expired');
    expect(await svc.stock('SNEAKER-9')).toMatchObject({ onHand: 5, reserved: 0 });
  });

  it('a hold is over at exactly expiresAt', async () => {
    store.addSku('SNEAKER-9', 5);
    const r = await svc.reserve('SNEAKER-9', 1);
    clock = r.expiresAt;
    await expect(svc.confirm(r.id, 'ORD-1')).rejects.toThrow(ReservationExpiredError);
  });

  it('confirm one millisecond before expiry still works', async () => {
    store.addSku('SNEAKER-9', 5);
    const r = await svc.reserve('SNEAKER-9', 1);
    clock = r.expiresAt - 1;
    expect((await svc.confirm(r.id, 'ORD-1')).status).toBe('confirmed');
  });
});

describe('cart checkout', () => {
  it('a cart with an out-of-stock item fails and holds nothing', async () => {
    store.addSku('PHONE-128', 10);
    store.addSku('CHARGER', 0);
    store.addSku('CASE', 10);
    await expect(
      svc.reserveCart([
        { sku: 'PHONE-128', qty: 1 },
        { sku: 'CHARGER', qty: 1 },
        { sku: 'CASE', qty: 1 },
      ]),
    ).rejects.toThrow(OutOfStockError);
    expect(await svc.available('PHONE-128')).toBe(10);
    expect(await svc.available('CASE')).toBe(10);
  });

  it('a cart that fails on the first item holds nothing', async () => {
    store.addSku('CHARGER', 0);
    store.addSku('CASE', 10);
    await expect(svc.reserveCart([{ sku: 'CHARGER', qty: 1 }, { sku: 'CASE', qty: 1 }])).rejects.toThrow(OutOfStockError);
    expect(await svc.available('CASE')).toBe(10);
  });
});

describe('extra edge cases for the visible-test fixes', () => {
  it('ten shoppers, three units: exactly three holds', async () => {
    store.addSku('PS5', 3);
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => svc.reserve('PS5', 1)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    expect(await svc.stock('PS5')).toMatchObject({ onHand: 3, reserved: 3, available: 0 });
  });

  it('the sweeper handles a mix of expired, live, released and confirmed holds', async () => {
    store.addSku('PHONE-128', 50);
    const a = await svc.reserve('PHONE-128', 1); // expires
    clock = T0 + 5 * MIN;
    const b = await svc.reserve('PHONE-128', 2); // still live at the sweep
    clock = T0 + 1 * MIN;
    const c = await svc.reserve('PHONE-128', 3); // released by the shopper
    const d = await svc.reserve('PHONE-128', 4); // confirmed
    const e = await svc.reserve('PHONE-128', 5); // expires
    await svc.release(c.id);
    await svc.confirm(d.id, 'ORD-9');
    clock = T0 + 12 * MIN;
    expect(await svc.sweepExpired()).toBe(2);
    expect([a, b, c, d, e].map((r) => svc.get(r.id).status)).toEqual(['expired', 'active', 'released', 'confirmed', 'expired']);
    expect(await svc.stock('PHONE-128')).toMatchObject({ onHand: 46, reserved: 2 });
  });

  it('release after expiry does not add stock again', async () => {
    store.addSku('PHONE-128', 10);
    const r = await svc.reserve('PHONE-128', 2);
    clock = T0 + 11 * MIN;
    await svc.sweepExpired();
    await svc.release(r.id);
    expect(await svc.stock('PHONE-128')).toMatchObject({ onHand: 10, reserved: 0 });
  });

  it('settings given to one product do not leak to products added later', async () => {
    store.addSku('TV-55', 4, { maxPerOrder: 1 });
    store.addSku('EARBUDS', 200);
    expect((await svc.reserve('EARBUDS', 3)).qty).toBe(3);
  });
});
