import { describe, it, expect } from 'vitest';
import { Inventory, InsufficientStockError, ReservationExpiredError, NotFoundError } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

describe('L1 · reserve and release', () => {
  it('reserving lowers availability and releasing restores it', () => {
    const inv = new Inventory();
    inv.addStock('tshirt-m', 5);
    expect(inv.available('tshirt-m')).toBe(5);
    const id = inv.reserve('tshirt-m', 3);
    expect(id).toBe('RES1');
    expect(inv.available('tshirt-m')).toBe(2);
    expect(inv.release(id)).toBe(true);
    expect(inv.available('tshirt-m')).toBe(5);
    expect(inv.release(id)).toBe(false); // already released
  });

  it('refuses to oversell and changes nothing when it refuses', () => {
    const inv = new Inventory();
    inv.addStock('phone', 2);
    inv.reserve('phone', 2);
    expect(() => inv.reserve('phone', 1)).toThrow(InsufficientStockError);
    expect(inv.available('phone')).toBe(0);
    expect(() => inv.reserve('unknown-sku', 1)).toThrow(InsufficientStockError);
  });

  it('the last units go to exactly as many buyers as there is stock', () => {
    const inv = new Inventory();
    inv.addStock('ps5', 7);
    let ok = 0;
    let sold_out = 0;
    for (let i = 0; i < 10; i++) {
      try { inv.reserve('ps5', 1); ok++; } catch (e) { if (e instanceof InsufficientStockError) sold_out++; }
    }
    expect([ok, sold_out]).toEqual([7, 3]);
  });

  it('validates quantities and ids', () => {
    const inv = new Inventory();
    inv.addStock('a', 1);
    expect(() => inv.reserve('a', 0)).toThrow(RangeError);
    expect(() => inv.reserve('a', 1.5)).toThrow(RangeError);
    expect(() => inv.addStock('a', -2)).toThrow(RangeError);
    expect(() => inv.release('RES404')).toThrow(NotFoundError);
    expect(inv.available('never-stocked')).toBe(0);
  });
});

describe('L2 · expiry, confirm, all-or-nothing', () => {
  it('a reservation expires after the ttl and its stock comes back', () => {
    const clock = fakeClock();
    const inv = new Inventory({ now: clock.now, ttlMs: 1000 });
    inv.addStock('a', 3);
    const id = inv.reserve('a', 2);
    expect(inv.getReservation(id)).toMatchObject({ status: 'active', expiresAt: 1000 });
    clock.advance(999);
    expect(inv.available('a')).toBe(1);
    clock.advance(1);
    expect(inv.available('a')).toBe(3);
    expect(inv.getReservation(id).status).toBe('expired');
    expect(inv.release(id)).toBe(false);
    expect(() => inv.confirm(id)).toThrow(ReservationExpiredError);
  });

  it('confirm takes the stock off the shelf for good, and is idempotent', () => {
    const inv = new Inventory();
    inv.addStock('a', 5);
    const id = inv.reserve('a', 2);
    inv.confirm(id);
    expect(inv.onHand('a')).toBe(3);
    expect(inv.available('a')).toBe(3);
    inv.confirm(id); // a retry must not sell twice
    expect(inv.onHand('a')).toBe(3);
    expect(inv.release(id)).toBe(false);
    expect(inv.getReservation(id).status).toBe('confirmed');
  });

  it('cannot confirm a released reservation', () => {
    const inv = new Inventory();
    inv.addStock('a', 5);
    const id = inv.reserve('a', 2);
    inv.release(id);
    expect(() => inv.confirm(id)).toThrow(/released/);
    expect(inv.onHand('a')).toBe(5);
  });

  it('reserveMany is all-or-nothing and merges duplicate SKUs', () => {
    const inv = new Inventory();
    inv.addStock('shoe', 2);
    inv.addStock('sock', 1);
    expect(() => inv.reserveMany([{ sku: 'shoe', qty: 2 }, { sku: 'sock', qty: 2 }])).toThrow(InsufficientStockError);
    expect(inv.available('shoe')).toBe(2); // the shoes were not held
    expect(() => inv.reserveMany([{ sku: 'shoe', qty: 2 }, { sku: 'shoe', qty: 1 }])).toThrow(InsufficientStockError);
    const id = inv.reserveMany([{ sku: 'shoe', qty: 1 }, { sku: 'sock', qty: 1 }, { sku: 'shoe', qty: 1 }]);
    expect(inv.getReservation(id).lines).toEqual([
      { sku: 'shoe', qty: 2, warehouseId: 'main' },
      { sku: 'sock', qty: 1, warehouseId: 'main' },
    ]);
    expect(() => inv.reserveMany([])).toThrow(RangeError);
  });

  it('getReservation returns a copy', () => {
    const inv = new Inventory();
    inv.addStock('a', 5);
    const id = inv.reserve('a', 2);
    const r = inv.getReservation(id);
    r.status = 'confirmed';
    r.lines[0]!.qty = 99;
    expect(inv.getReservation(id)).toMatchObject({ status: 'active', lines: [{ qty: 2 }] });
  });
});

describe('L3 · multi-warehouse allocation', () => {
  function setup() {
    const inv = new Inventory();
    inv.addWarehouse('BLR', { x: 0, y: 0 });
    inv.addWarehouse('HYD', { x: 5, y: 0 });
    inv.addWarehouse('MUM', { x: -10, y: 0 });
    return inv;
  }

  it('ships from the nearest warehouse that has the whole order', () => {
    const inv = setup();
    inv.addStock('tv', 1, 'BLR'); // nearest, but has only part of the order
    inv.addStock('tv', 5, 'HYD');
    inv.addStock('remote', 5, 'HYD');
    inv.addStock('tv', 5, 'MUM');
    inv.addStock('remote', 5, 'MUM');
    const a = inv.allocate([{ sku: 'tv', qty: 1 }, { sku: 'remote', qty: 1 }], { x: 1, y: 0 });
    expect(a.shipments).toEqual([{ warehouseId: 'HYD', lines: [{ sku: 'tv', qty: 1 }, { sku: 'remote', qty: 1 }] }]);
    expect(inv.available('tv', 'HYD')).toBe(4);
    expect(inv.available('tv', 'BLR')).toBe(1);
  });

  it('splits across warehouses, nearest first, when no single one can fill it', () => {
    const inv = setup();
    inv.addStock('chair', 3, 'BLR');
    inv.addStock('chair', 3, 'HYD');
    inv.addStock('chair', 4, 'MUM'); // MUM alone can't cover 8 chairs
    inv.addStock('table', 1, 'MUM');
    const a = inv.allocate([{ sku: 'chair', qty: 8 }, { sku: 'table', qty: 1 }], { x: 1, y: 0 });
    expect(a.shipments).toEqual([
      { warehouseId: 'BLR', lines: [{ sku: 'chair', qty: 3 }] },
      { warehouseId: 'HYD', lines: [{ sku: 'chair', qty: 3 }] },
      { warehouseId: 'MUM', lines: [{ sku: 'chair', qty: 2 }, { sku: 'table', qty: 1 }] },
    ]);
    expect(inv.available('chair')).toBe(2); // 10 in stock, 8 held
  });

  it('fails as a whole when total stock is short, and holds nothing', () => {
    const inv = setup();
    inv.addStock('lamp', 2, 'BLR');
    inv.addStock('lamp', 2, 'HYD');
    expect(() => inv.allocate([{ sku: 'lamp', qty: 5 }], { x: 0, y: 0 })).toThrow(InsufficientStockError);
    expect(inv.available('lamp')).toBe(4);
  });

  it('an allocation is a normal reservation: it can be released or confirmed', () => {
    const inv = setup();
    inv.addStock('pen', 2, 'BLR');
    inv.addStock('pen', 2, 'HYD');
    const a = inv.allocate([{ sku: 'pen', qty: 3 }], { x: 0, y: 0 });
    expect(inv.release(a.reservationId)).toBe(true);
    expect(inv.available('pen', 'BLR')).toBe(2);
    const b = inv.allocate([{ sku: 'pen', qty: 3 }], { x: 0, y: 0 });
    inv.confirm(b.reservationId);
    expect(inv.onHand('pen', 'BLR')).toBe(0);
    expect(inv.onHand('pen', 'HYD')).toBe(1);
  });

  it('breaks distance ties by the order warehouses were added, and plain reserve uses that order too', () => {
    const inv = new Inventory();
    inv.addWarehouse('W1', { x: 1, y: 0 });
    inv.addWarehouse('W2', { x: -1, y: 0 });
    inv.addStock('x', 5, 'W2');
    inv.addStock('x', 5, 'W1');
    expect(inv.allocate([{ sku: 'x', qty: 1 }], { x: 0, y: 0 }).shipments[0]!.warehouseId).toBe('W1');
    const id = inv.reserve('x', 6);
    expect(inv.getReservation(id).lines).toEqual([
      { sku: 'x', qty: 4, warehouseId: 'W1' },
      { sku: 'x', qty: 2, warehouseId: 'W2' },
    ]);
    expect(() => inv.available('x', 'nowhere')).toThrow(NotFoundError);
  });
});
