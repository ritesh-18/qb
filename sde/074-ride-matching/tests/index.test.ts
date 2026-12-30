import { describe, it, expect, beforeEach } from 'vitest';
import { RideMatcher, InvalidTransitionError, NotFoundError } from '../src/index';

const P = (x: number, y: number) => ({ x, y });

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

describe('L1 · match to the nearest available driver', () => {
  let m: RideMatcher;
  beforeEach(() => {
    m = new RideMatcher();
    m.addDriver('d-far', P(10, 10));
    m.addDriver('d-near', P(1, 1));
    m.addDriver('d-mid', P(3, 0));
  });

  it('assigns the nearest driver and marks them busy', () => {
    const ride = m.requestRide('r1', P(0, 0), P(5, 5));
    expect(ride).toMatchObject({ id: 'R1', riderId: 'r1', driverId: 'd-near', state: 'matched' });
    expect(m.getDriver('d-near').available).toBe(false);
    const second = m.requestRide('r2', P(0, 0), P(5, 5));
    expect(second.driverId).toBe('d-mid'); // d-near is busy now
    expect(second.id).toBe('R2');
  });

  it('skips offline drivers and breaks distance ties by driver id', () => {
    m.setOnline('d-near', false);
    m.addDriver('a-twin', P(3, 0)); // same distance as d-mid
    expect(m.requestRide('r1', P(0, 0), P(1, 1)).driverId).toBe('a-twin');
    expect(m.getDriver('d-near')).toMatchObject({ online: false, available: false });
  });

  it('uses the latest driver location', () => {
    m.updateLocation('d-far', P(0, 0.5));
    expect(m.requestRide('r1', P(0, 0), P(1, 1)).driverId).toBe('d-far');
    expect(m.getDriver('d-far').location).toEqual(P(0, 0.5));
  });

  it('leaves the ride waiting with no driver when nobody is free', () => {
    m.requestRide('r1', P(0, 0), P(1, 1));
    m.requestRide('r2', P(0, 0), P(1, 1));
    m.requestRide('r3', P(0, 0), P(1, 1));
    const r4 = m.requestRide('r4', P(0, 0), P(1, 1));
    expect(r4).toMatchObject({ state: 'waiting', driverId: null });
    expect(m.getRide('R4').state).toBe('waiting');
  });

  it('rejects duplicates and unknown ids', () => {
    expect(() => m.addDriver('d-far', P(0, 0))).toThrow(/exists/);
    expect(() => m.getDriver('nobody')).toThrow(NotFoundError);
    expect(() => m.getRide('R99')).toThrow(NotFoundError);
  });
});

describe('L2 · ride states, cancellations and surge', () => {
  it('walks through the happy path and frees the driver at the drop-off point', () => {
    const m = new RideMatcher();
    m.addDriver('d1', P(0, 0));
    const r = m.requestRide('r1', P(1, 0), P(9, 9));
    expect(m.arrive(r.id).state).toBe('arrived');
    expect(m.start(r.id).state).toBe('in_progress');
    expect(m.complete(r.id).state).toBe('completed');
    expect(m.getDriver('d1')).toMatchObject({ available: true, location: P(9, 9) });
  });

  it('rejects invalid transitions', () => {
    const m = new RideMatcher();
    m.addDriver('d1', P(0, 0));
    const r = m.requestRide('r1', P(1, 0), P(2, 0));
    expect(() => m.start(r.id)).toThrow(InvalidTransitionError); // must arrive first
    expect(() => m.complete(r.id)).toThrow(InvalidTransitionError);
    m.arrive(r.id);
    m.start(r.id);
    expect(() => m.cancel(r.id, 'rider')).toThrow(InvalidTransitionError); // already riding
  });

  it('a rider cancel frees the driver, who then takes the oldest waiting ride', () => {
    const m = new RideMatcher();
    m.addDriver('d1', P(0, 0));
    const a = m.requestRide('ra', P(0, 0), P(1, 1));
    const b = m.requestRide('rb', P(5, 5), P(1, 1));
    const c = m.requestRide('rc', P(0, 0), P(1, 1));
    expect(b.state).toBe('waiting');
    expect(m.cancel(a.id, 'rider').state).toBe('cancelled');
    expect(m.getRide(b.id)).toMatchObject({ state: 'matched', driverId: 'd1' }); // FIFO, not nearest
    expect(m.getRide(c.id).state).toBe('waiting');
  });

  it('a driver cancel puts the ride back and matches someone else, never the same driver', () => {
    const m = new RideMatcher();
    m.addDriver('d1', P(0, 0));
    m.addDriver('d2', P(5, 0));
    const r = m.requestRide('r1', P(0, 0), P(1, 1));
    expect(r.driverId).toBe('d1');
    const after = m.cancel(r.id, 'driver');
    expect(after).toMatchObject({ state: 'matched', driverId: 'd2' });
    expect(m.getDriver('d1').available).toBe(true);
    const r2 = m.requestRide('r2', P(0, 0), P(1, 1));
    expect(m.cancel(r2.id, 'driver')).toMatchObject({ state: 'waiting', driverId: null });
    expect(() => m.cancel(r2.id, 'driver')).toThrow(InvalidTransitionError); // nobody assigned
  });

  it('a driver coming online picks up waiting rides', () => {
    const m = new RideMatcher();
    const r = m.requestRide('r1', P(0, 0), P(1, 1));
    expect(r.state).toBe('waiting');
    m.addDriver('d1', P(2, 2));
    expect(m.getRide(r.id)).toMatchObject({ state: 'matched', driverId: 'd1' });
  });

  it('surge follows recent demand over free supply and is locked into the ride', () => {
    const clock = fakeClock();
    const m = new RideMatcher({ now: clock.now, surgeWindowMs: 1000 });
    expect(m.surgeMultiplier()).toBe(3); // no supply at all
    m.addDriver('d1', P(0, 0));
    m.addDriver('d2', P(0, 0));
    expect(m.surgeMultiplier()).toBe(1);
    const first = m.requestRide('r1', P(0, 0), P(1, 1)); // demand 0 before this request
    expect(first.surge).toBe(1);
    m.addDriver('d3', P(0, 0));
    m.addDriver('d4', P(0, 0));
    for (let i = 0; i < 4; i++) m.requestRide(`x${i}`, P(50, 50), P(1, 1), { minRating: 5.1 }); // never match
    // demand 5 requests, supply 3 free drivers → 5/3 = 1.66… → 1.6
    expect(m.surgeMultiplier()).toBe(1.6);
    expect(m.requestRide('r9', P(0, 0), P(1, 1)).surge).toBe(1.6);
    clock.advance(1000); // all requests leave the window
    expect(m.surgeMultiplier()).toBe(1);
  });
});

describe('L3 · pooling and driver ratings', () => {
  it('filters drivers by minimum rating, and waiting rides keep their filter', () => {
    const m = new RideMatcher();
    m.addDriver('low', P(0, 0), { rating: 3.9 });
    m.addDriver('high', P(9, 9), { rating: 4.8 });
    expect(m.requestRide('r1', P(0, 0), P(1, 1), { minRating: 4.5 }).driverId).toBe('high');
    const r2 = m.requestRide('r2', P(0, 0), P(1, 1), { minRating: 4.5 });
    expect(r2.state).toBe('waiting'); // 'low' is free but too low
    expect(m.getDriver('low').available).toBe(true);
  });

  it('ratings from completed rides replace the starting rating with an average', () => {
    const m = new RideMatcher();
    m.addDriver('d1', P(0, 0), { rating: 5 });
    const done = (stars: number) => {
      const r = m.requestRide('r', P(0, 0), P(0, 0));
      m.arrive(r.id); m.start(r.id); m.complete(r.id);
      m.rateDriver(r.id, stars);
      return r.id;
    };
    done(4);
    const last = done(3);
    expect(m.getDriver('d1').rating).toBe(3.5);
    expect(() => m.rateDriver(last, 5)).toThrow(/already/);
    expect(() => m.rateDriver(last, 6)).toThrow(RangeError);
    const open = m.requestRide('r', P(0, 0), P(0, 0));
    expect(() => m.rateDriver(open.id, 5)).toThrow(InvalidTransitionError);
  });

  it('pools a compatible rider into an existing pool ride', () => {
    const m = new RideMatcher({ poolRadius: 1 });
    m.addDriver('d1', P(0, 0), { seats: 2 });
    m.addDriver('d2', P(5, 0));
    const a = m.requestRide('ra', P(1, 1), P(10, 10), { pool: true });
    expect(a.driverId).toBe('d1');
    const b = m.requestRide('rb', P(1.5, 1), P(10, 10.5), { pool: true });
    expect(b).toMatchObject({ driverId: 'd1', state: 'matched', pool: true });
    // Seats are full now (2), so a third pool rider gets a normal match.
    const c = m.requestRide('rc', P(1, 1), P(10, 10), { pool: true });
    expect(c.driverId).toBe('d2');
  });

  it('does not pool riders going different ways, non-pool riders, or rides already picked up', () => {
    const m = new RideMatcher({ poolRadius: 1 });
    m.addDriver('d1', P(0, 0));
    m.addDriver('d2', P(20, 20));
    m.addDriver('d3', P(30, 30));
    const a = m.requestRide('ra', P(1, 1), P(10, 10), { pool: true });
    expect(m.requestRide('rb', P(1, 1), P(-10, -10), { pool: true }).driverId).not.toBe(a.driverId);
    expect(m.requestRide('rc', P(1, 1), P(10, 10)).driverId).not.toBe(a.driverId); // didn't ask to pool
    m.arrive(a.id);
    const d = m.requestRide('rd', P(1, 1), P(10, 10), { pool: true });
    expect(d.state).toBe('waiting'); // the only pool car has already arrived; no other free drivers
  });

  it('the pool driver is free only after every pooled ride ends', () => {
    const m = new RideMatcher();
    m.addDriver('d1', P(0, 0));
    const a = m.requestRide('ra', P(0, 0), P(5, 5), { pool: true });
    const b = m.requestRide('rb', P(0, 0), P(5, 5), { pool: true });
    expect(b.driverId).toBe('d1');
    m.cancel(a.id, 'rider');
    expect(m.getDriver('d1').available).toBe(false);
    m.arrive(b.id); m.start(b.id); m.complete(b.id);
    expect(m.getDriver('d1').available).toBe(true);
  });
});
