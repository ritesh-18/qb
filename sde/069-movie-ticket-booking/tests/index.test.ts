import { describe, it, expect } from 'vitest';
import { BookingService, SeatUnavailableError, HoldExpiredError, type ShowSpec } from '../src/index';

const MIN = 60_000;
const HOUR = 60 * MIN;
const EVENING = Date.UTC(2026, 0, 10, 18, 30); // 18:30 UTC
const MORNING = Date.UTC(2026, 0, 10, 10, 0); // 10:00 UTC, a matinee

function fakeClock(start: number) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; }, set: (ms: number) => { t = ms; } };
}

function setup(spec: Partial<ShowSpec> = {}) {
  const clock = fakeClock(EVENING - 3 * 24 * HOUR);
  const svc = new BookingService({ now: clock.now });
  svc.addShow({ id: 'jawan-1830', rows: 3, seatsPerRow: 4, startsAt: EVENING, basePrice: 200, ...spec });
  return { clock, svc };
}

describe('L1 · seats and bookings', () => {
  it('lists seats row by row, all free at first', () => {
    const { svc } = setup();
    const seats = svc.availableSeats('jawan-1830');
    expect(seats).toHaveLength(12);
    expect(seats.slice(0, 5)).toEqual(['A1', 'A2', 'A3', 'A4', 'B1']);
    expect(svc.seatStatus('jawan-1830', 'C4')).toBe('free');
  });

  it('books seats and charges the base price per seat', () => {
    const { svc } = setup();
    const b = svc.book('jawan-1830', 'asha', ['B2', 'B3']);
    expect(b).toEqual({ id: 'B1', showId: 'jawan-1830', userId: 'asha', seats: ['B2', 'B3'], amount: 400, status: 'confirmed' });
    expect(svc.seatStatus('jawan-1830', 'B2')).toBe('booked');
    expect(svc.availableSeats('jawan-1830')).toHaveLength(10);
    expect(svc.getBooking('B1')?.amount).toBe(400);
  });

  it('is all-or-nothing when any seat is taken', () => {
    const { svc } = setup();
    svc.book('jawan-1830', 'asha', ['A1', 'A2']);
    let error: unknown;
    try {
      svc.book('jawan-1830', 'ravi', ['A2', 'A3']);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(SeatUnavailableError);
    expect((error as SeatUnavailableError).seats).toEqual(['A2']);
    expect(svc.seatStatus('jawan-1830', 'A3')).toBe('free');
  });

  it('validates shows and seat lists', () => {
    const { svc } = setup();
    expect(() => svc.book('jawan-1830', 'u', ['Z1'])).toThrow(/invalid seat/);
    expect(() => svc.book('jawan-1830', 'u', ['A5'])).toThrow(/invalid seat/);
    expect(() => svc.book('jawan-1830', 'u', ['A1', 'A1'])).toThrow(/duplicate/);
    expect(() => svc.book('jawan-1830', 'u', [])).toThrow(RangeError);
    expect(() => svc.book('nope', 'u', ['A1'])).toThrow(/unknown show/);
    expect(() => svc.addShow({ id: 'jawan-1830', rows: 1, seatsPerRow: 1, startsAt: 0, basePrice: 1 })).toThrow(/exists/);
    expect(() => svc.addShow({ id: 'x', rows: 27, seatsPerRow: 1, startsAt: 0, basePrice: 1 })).toThrow(RangeError);
  });
});

describe('L2 · temporary holds and concurrent checkout', () => {
  it('a hold blocks other users until it expires', () => {
    const { svc, clock } = setup();
    const h = svc.hold('jawan-1830', 'asha', ['C1']);
    expect(h.expiresAt).toBe(clock.now() + 5 * MIN);
    expect(svc.seatStatus('jawan-1830', 'C1')).toBe('held');
    expect(() => svc.book('jawan-1830', 'ravi', ['C1'])).toThrow(SeatUnavailableError);
    clock.advance(5 * MIN);
    expect(svc.seatStatus('jawan-1830', 'C1')).toBe('free');
    expect(svc.book('jawan-1830', 'ravi', ['C1']).userId).toBe('ravi');
  });

  it('confirm turns a live hold into a booking, once', () => {
    const { svc, clock } = setup();
    const h = svc.hold('jawan-1830', 'asha', ['A1', 'A2']);
    clock.advance(4 * MIN);
    const b = svc.confirm(h.id);
    expect(b).toMatchObject({ userId: 'asha', seats: ['A1', 'A2'], amount: 400 });
    expect(svc.seatStatus('jawan-1830', 'A1')).toBe('booked');
    expect(() => svc.confirm(h.id)).toThrow(/unknown hold/);
  });

  it('confirming an expired hold fails, even after the seat was resold', () => {
    const { svc, clock } = setup();
    const h = svc.hold('jawan-1830', 'asha', ['A1']);
    clock.advance(6 * MIN);
    svc.book('jawan-1830', 'ravi', ['A1']); // lazy expiry released asha's hold
    expect(() => svc.confirm(h.id)).toThrow(HoldExpiredError);

    const h2 = svc.hold('jawan-1830', 'meera', ['B1']);
    clock.advance(5 * MIN);
    expect(() => svc.confirm(h2.id)).toThrow(HoldExpiredError);
    expect(svc.seatStatus('jawan-1830', 'B1')).toBe('free');
  });

  it('releaseHold frees the seats', () => {
    const { svc } = setup();
    const h = svc.hold('jawan-1830', 'asha', ['A1']);
    svc.releaseHold(h.id);
    expect(svc.seatStatus('jawan-1830', 'A1')).toBe('free');
    expect(() => svc.releaseHold(h.id)).toThrow(/unknown hold/);
  });

  it('two concurrent checkouts for the same seat: exactly one wins', async () => {
    const { svc } = setup();
    const pay = () => new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 1));
    const results = await Promise.allSettled([
      svc.checkout('jawan-1830', 'asha', ['B2', 'B3'], pay),
      svc.checkout('jawan-1830', 'ravi', ['B3', 'B4'], pay),
    ]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
    expect((results[1] as PromiseRejectedResult).reason).toBeInstanceOf(SeatUnavailableError);
    expect(svc.seatStatus('jawan-1830', 'B4')).toBe('free');
  });

  it('a failed payment releases the hold', async () => {
    const { svc } = setup();
    let charged = 0;
    const decline = async (amount: number) => {
      charged = amount;
      return false;
    };
    await expect(svc.checkout('jawan-1830', 'asha', ['A1'], decline)).rejects.toThrow(/payment failed/);
    expect(charged).toBe(200);
    expect(svc.seatStatus('jawan-1830', 'A1')).toBe('free');
  });

  it('a payment that outlives the hold is rejected', async () => {
    const { svc, clock } = setup();
    const slowPay = async () => {
      clock.advance(10 * MIN);
      return true;
    };
    await expect(svc.checkout('jawan-1830', 'asha', ['A1'], slowPay)).rejects.toThrow(HoldExpiredError);
    expect(svc.seatStatus('jawan-1830', 'A1')).toBe('free');
  });
});

describe('L3 · pricing and cancellations', () => {
  it('adds row surcharges and the matinee discount', () => {
    const evening = setup({ rowSurcharge: { C: 150 } }).svc;
    expect(evening.quote('jawan-1830', ['A1', 'C1'])).toBe(550);
    const matinee = setup({ startsAt: MORNING, rowSurcharge: { C: 150 } }).svc;
    expect(matinee.quote('jawan-1830', ['A1', 'C1'])).toBe(160 + 280);
    expect(matinee.book('jawan-1830', 'u', ['C2']).amount).toBe(280);
  });

  it('refunds by how long before the show you cancel', () => {
    const { svc, clock } = setup();
    const b1 = svc.book('jawan-1830', 'a', ['A1']);
    const b2 = svc.book('jawan-1830', 'b', ['A2']);
    const b3 = svc.book('jawan-1830', 'c', ['A3']);
    clock.set(EVENING - 24 * HOUR);
    expect(svc.cancel(b1.id)).toEqual({ refund: 200 });
    clock.set(EVENING - 2 * HOUR);
    expect(svc.cancel(b2.id)).toEqual({ refund: 100 });
    clock.set(EVENING - 2 * HOUR + 1);
    expect(svc.cancel(b3.id)).toEqual({ refund: 0 });
  });

  it('cancelled seats become free and the booking is marked', () => {
    const { svc } = setup();
    const b = svc.book('jawan-1830', 'a', ['B1', 'B2']);
    svc.cancel(b.id);
    expect(svc.getBooking(b.id)?.status).toBe('cancelled');
    expect(svc.seatStatus('jawan-1830', 'B1')).toBe('free');
    expect(() => svc.cancel(b.id)).toThrow(/already cancelled/);
  });

  it('cannot cancel after the show starts', () => {
    const { svc, clock } = setup();
    const b = svc.book('jawan-1830', 'a', ['A1']);
    clock.set(EVENING);
    expect(() => svc.cancel(b.id)).toThrow(/started/);
    expect(() => svc.cancel('B99')).toThrow(/unknown booking/);
  });
});
