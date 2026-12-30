import { describe, it, expect, beforeEach } from 'vitest';
import { Hotel, BookingConflictError } from '../src/index';

/** Day offset from 2026-01-01 → 'YYYY-MM-DD'. */
function day(n: number): string {
  return new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);
}

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe('L1 · availability and booking by room', () => {
  let h: Hotel;
  beforeEach(() => {
    h = new Hotel();
    h.addRoom('102');
    h.addRoom('101');
  });

  it('books a room and blocks those nights', () => {
    const b = h.book('101', 'Asha', '2026-01-10', '2026-01-13');
    expect(b).toMatchObject({ id: 'B1', roomId: '101', guest: 'Asha', status: 'confirmed', checkIn: '2026-01-10', checkOut: '2026-01-13' });
    expect(h.isAvailable('101', '2026-01-12', '2026-01-14')).toBe(false);
    expect(h.isAvailable('102', '2026-01-12', '2026-01-14')).toBe(true);
    expect(h.availableRooms('2026-01-11', '2026-01-12')).toEqual(['102']);
    expect(h.availableRooms('2026-01-01', '2026-01-02')).toEqual(['101', '102']); // sorted
  });

  it('allows back-to-back stays: check-out day is not a night', () => {
    h.book('101', 'Asha', '2026-01-10', '2026-01-13');
    expect(h.book('101', 'Ben', '2026-01-13', '2026-01-15').id).toBe('B2');
    expect(h.book('101', 'Cy', '2026-01-08', '2026-01-10').id).toBe('B3');
  });

  it('rejects overlaps of every shape and creates nothing', () => {
    h.book('101', 'Asha', '2026-01-10', '2026-01-20');
    expect(() => h.book('101', 'x', '2026-01-09', '2026-01-11')).toThrow(BookingConflictError); // overlaps start
    expect(() => h.book('101', 'x', '2026-01-19', '2026-01-25')).toThrow(BookingConflictError); // overlaps end
    expect(() => h.book('101', 'x', '2026-01-12', '2026-01-13')).toThrow(BookingConflictError); // inside
    expect(() => h.book('101', 'x', '2026-01-01', '2026-01-31')).toThrow(BookingConflictError); // around
    expect(h.book('102', 'x', '2026-01-12', '2026-01-13').id).toBe('B2'); // no ids were used up
  });

  it('validates dates and rooms', () => {
    expect(() => h.book('101', 'x', '2026-01-10', '2026-01-10')).toThrow(RangeError); // zero nights
    expect(() => h.book('101', 'x', '2026-01-10', '2026-01-09')).toThrow(RangeError);
    expect(() => h.isAvailable('101', '2026-02-30', '2026-03-02')).toThrow(RangeError); // no Feb 30
    expect(() => h.isAvailable('101', '10/01/2026', '2026-03-02')).toThrow(RangeError);
    expect(() => h.book('999', 'x', '2026-01-10', '2026-01-11')).toThrow(/room/);
    expect(() => h.addRoom('101')).toThrow(/exists/);
  });

  it('getBooking returns a copy', () => {
    h.book('101', 'Asha', '2026-01-10', '2026-01-11');
    const b = h.getBooking('B1');
    b.guest = 'changed';
    expect(h.getBooking('B1').guest).toBe('Asha');
  });
});

describe('L2 · room types and fast interval checks', () => {
  let h: Hotel;
  beforeEach(() => {
    h = new Hotel();
    h.addRoom('S2', 'suite');
    h.addRoom('S1', 'suite');
    h.addRoom('D1', 'deluxe');
  });

  it('bookByType picks the lowest free room id of that type', () => {
    expect(h.bookByType('suite', 'a', day(1), day(3)).roomId).toBe('S1');
    expect(h.bookByType('suite', 'b', day(2), day(4)).roomId).toBe('S2');
    expect(h.bookByType('suite', 'c', day(3), day(5)).roomId).toBe('S1'); // S1 is free again from day 3
    expect(h.getBooking('B1').type).toBe('suite');
  });

  it('throws when no room of the type is free for the whole stay', () => {
    h.bookByType('suite', 'a', day(1), day(3));
    h.bookByType('suite', 'b', day(2), day(4));
    expect(() => h.bookByType('suite', 'c', day(2), day(3))).toThrow(BookingConflictError);
    expect(() => h.bookByType('penthouse', 'c', day(2), day(3))).toThrow(/type/);
  });

  it('counts and lists availability by type', () => {
    h.book('S1', 'a', day(5), day(6));
    expect(h.availableCount('suite', day(5), day(6))).toBe(1);
    expect(h.availableCount('suite', day(6), day(7))).toBe(2);
    expect(h.availableRooms(day(5), day(6), 'suite')).toEqual(['S2']);
    expect(h.availableRooms(day(5), day(6), 'deluxe')).toEqual(['D1']);
  });

  it('matches a brute-force overlap check on random bookings', () => {
    const rand = seeded(42);
    const taken: Array<[number, number]> = [];
    for (let i = 0; i < 400; i++) {
      const s = Math.floor(rand() * 300);
      const e = s + 1 + Math.floor(rand() * 5);
      const clash = taken.some(([a, b]) => a < e && s < b);
      expect(h.isAvailable('D1', day(s), day(e))).toBe(!clash);
      if (!clash) {
        h.book('D1', 'g', day(s), day(e));
        taken.push([s, e]);
      }
    }
    expect(taken.length).toBeGreaterThan(20);
  });

  it('handles 40k bookings on one room quickly (binary search, not a scan)', () => {
    const big = new Hotel();
    big.addRoom('R');
    const start = performance.now();
    for (let i = 0; i < 40_000; i++) big.book('R', 'g', day(i), day(i + 1));
    for (let i = 0; i < 40_000; i++) big.isAvailable('R', day(i), day(i + 1));
    expect(performance.now() - start).toBeLessThan(1500);
    expect(big.isAvailable('R', day(40_000), day(40_001))).toBe(true);
  });
});

describe('L3 · dynamic pricing, overbooking and cancellation', () => {
  let h: Hotel;
  beforeEach(() => {
    h = new Hotel();
    for (const id of ['A', 'B', 'C', 'D']) h.addRoom(id, 'std');
    h.setBasePrice('std', 1000);
  });

  it('prices each night by how full it already is', () => {
    expect(h.quote('std', day(0), day(1))).toBe(1000); // 0/4 booked
    h.bookByType('std', 'a', day(0), day(2));
    h.bookByType('std', 'b', day(0), day(1));
    // night 0: 2/4 = 50% → 1250. night 1: 1/4 = 25% → 1000.
    expect(h.quote('std', day(0), day(2))).toBe(2250);
    h.bookByType('std', 'c', day(0), day(1));
    h.bookByType('std', 'd', day(0), day(1)); // night 0 now 100% (and was 75% for this guest)
    expect(h.getBooking('B4').price).toBe(1250); // price is fixed before the booking counts
    expect(h.quote('std', day(0), day(1))).toBe(1500);
    expect(() => h.setBasePrice('std', -1)).toThrow(RangeError);
  });

  it('overbooking allows a few extra bookings without a room', () => {
    h.setOverbooking('std', 1);
    for (const g of ['a', 'b', 'c', 'd']) h.bookByType('std', g, day(10), day(11));
    const extra = h.bookByType('std', 'e', day(10), day(11));
    expect(extra.roomId).toBeNull();
    expect(h.unassignedBookings().map((b) => b.id)).toEqual([extra.id]);
    expect(() => h.bookByType('std', 'f', day(10), day(11))).toThrow(BookingConflictError);
    expect(h.quote('std', day(10), day(11))).toBe(1500); // 5/4 booked
  });

  it('a cancellation gives the freed room to the oldest overbooked guest', () => {
    h.setOverbooking('std', 2);
    for (const g of ['a', 'b', 'c', 'd']) h.bookByType('std', g, day(10), day(12));
    const e = h.bookByType('std', 'e', day(10), day(12));
    const f = h.bookByType('std', 'f', day(10), day(11));
    h.cancel('B2', day(0)); // frees room B
    expect(h.getBooking(e.id).roomId).toBe('B');
    expect(h.getBooking(f.id).roomId).toBeNull();
    expect(h.unassignedBookings().map((b) => b.id)).toEqual([f.id]);
  });

  it('refunds 100% from 7 days out, 50% from 1 to 6 days, 0% on the day', () => {
    const mk = () => h.bookByType('std', 'g', '2026-01-20', '2026-01-21'); // 1000 each (first ones are cheap)
    const a = mk();
    expect(h.cancel(a.id, '2026-01-13')).toEqual({ refund: 1000 });
    const b = mk();
    expect(h.cancel(b.id, '2026-01-14')).toEqual({ refund: 500 });
    const c = mk();
    expect(h.cancel(c.id, '2026-01-20')).toEqual({ refund: 0 });
    expect(h.getBooking(c.id).status).toBe('cancelled');
    expect(() => h.cancel(c.id, '2026-01-20')).toThrow(/already/);
  });

  it('a cancelled stay frees its nights and stops counting towards price', () => {
    const b = h.book('A', 'g', day(3), day(5));
    h.book('B', 'g', day(3), day(5));
    expect(h.quote('std', day(3), day(4))).toBe(1250);
    h.cancel(b.id, day(0));
    expect(h.isAvailable('A', day(3), day(5))).toBe(true);
    expect(h.quote('std', day(3), day(4))).toBe(1000);
  });
});
