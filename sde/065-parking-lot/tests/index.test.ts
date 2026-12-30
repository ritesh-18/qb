import { describe, it, expect } from 'vitest';
import {
  ParkingLot,
  ParkingFullError,
  nearestStrategy,
  bestFitStrategy,
  HourlyPricing,
  FlatPricing,
  type SpotStrategy,
} from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

const MIN = 60_000;
const HOUR = 60 * MIN;

describe('L1 · park and unpark', () => {
  it('puts each vehicle in the smallest spot that fits', () => {
    const lot = new ParkingLot({ floors: [{ small: 1, medium: 1, large: 1 }] });
    expect(lot.park({ plate: 'KA01', type: 'motorcycle' }).spotId).toBe('F0-S1');
    expect(lot.park({ plate: 'KA02', type: 'car' }).spotId).toBe('F0-M1');
    expect(lot.park({ plate: 'KA03', type: 'car' }).spotId).toBe('F0-L1');
  });

  it('throws ParkingFullError when nothing fits', () => {
    const lot = new ParkingLot({ floors: [{ small: 2, medium: 1 }] });
    expect(() => lot.park({ plate: 'BUS1', type: 'bus' })).toThrow(ParkingFullError);
    lot.park({ plate: 'C1', type: 'car' });
    expect(() => lot.park({ plate: 'C2', type: 'car' })).toThrow(ParkingFullError);
    expect(lot.park({ plate: 'M1', type: 'motorcycle' }).spotId).toBe('F0-S1');
  });

  it('issues sequential tickets and frees the spot on unpark', () => {
    const clock = fakeClock(1000);
    const lot = new ParkingLot({ floors: [{ medium: 1 }], now: clock.now });
    const t = lot.park({ plate: 'MH12', type: 'car' });
    expect(t).toEqual({ id: 'T1', plate: 'MH12', type: 'car', spotId: 'F0-M1', floor: 0, entryTime: 1000 });
    expect(lot.available()).toEqual({ small: 0, medium: 0, large: 0 });
    clock.advance(5 * MIN);
    const r = lot.unpark('T1');
    expect(r).toMatchObject({ ticketId: 'T1', plate: 'MH12', spotId: 'F0-M1', durationMs: 5 * MIN, fee: 0 });
    expect(lot.available()).toEqual({ small: 0, medium: 1, large: 0 });
    expect(lot.park({ plate: 'MH13', type: 'car' }).id).toBe('T2');
  });

  it('rejects a plate that is already parked, and unknown or reused tickets', () => {
    const lot = new ParkingLot({ floors: [{ medium: 3 }] });
    lot.park({ plate: 'DL01', type: 'car' });
    expect(() => lot.park({ plate: 'DL01', type: 'car' })).toThrow(/already parked/);
    expect(() => lot.unpark('T99')).toThrow(/unknown ticket/);
    lot.unpark('T1');
    expect(() => lot.unpark('T1')).toThrow(/unknown ticket/);
  });

  it('rejects an empty lot or negative counts', () => {
    expect(() => new ParkingLot({ floors: [] })).toThrow(RangeError);
    expect(() => new ParkingLot({ floors: [{ small: -1 }] })).toThrow(RangeError);
  });
});

describe('L2 · floors and spot strategies', () => {
  it('nearest fills the lowest floor first', () => {
    const lot = new ParkingLot({ floors: [{ medium: 1 }, { medium: 2, large: 1 }] });
    expect(lot.park({ plate: 'A', type: 'car' }).spotId).toBe('F0-M1');
    expect(lot.park({ plate: 'B', type: 'car' }).spotId).toBe('F1-M1');
    expect(lot.park({ plate: 'C', type: 'bus' })).toMatchObject({ spotId: 'F1-L1', floor: 1 });
  });

  it('nearest and best-fit disagree when the closest spot is too big', () => {
    const floors = [{ medium: 1 }, { small: 1 }];
    const near = new ParkingLot({ floors, strategy: nearestStrategy });
    const fit = new ParkingLot({ floors, strategy: bestFitStrategy });
    expect(near.park({ plate: 'M', type: 'motorcycle' }).spotId).toBe('F0-M1');
    expect(fit.park({ plate: 'M', type: 'motorcycle' }).spotId).toBe('F1-S1');
  });

  it('strategies are plain functions over candidate spots', () => {
    const c = [
      { id: 'F1-S1', floor: 1, size: 'small' as const, number: 1 },
      { id: 'F0-L1', floor: 0, size: 'large' as const, number: 1 },
    ];
    const v = { plate: 'X', type: 'motorcycle' as const };
    expect(nearestStrategy(c, v)?.id).toBe('F0-L1');
    expect(bestFitStrategy(c, v)?.id).toBe('F1-S1');
  });

  it('accepts a custom strategy and only offers free spots that fit', () => {
    const seen: string[][] = [];
    const topFloorFirst: SpotStrategy = (candidates) => {
      seen.push(candidates.map((s) => s.id));
      return [...candidates].sort((a, b) => b.floor - a.floor)[0];
    };
    const lot = new ParkingLot({ floors: [{ small: 1, medium: 1 }, { medium: 1 }], strategy: topFloorFirst });
    expect(lot.park({ plate: 'A', type: 'car' }).spotId).toBe('F1-M1');
    expect(lot.park({ plate: 'B', type: 'car' }).spotId).toBe('F0-M1');
    expect(seen[1]).toEqual(['F0-M1']);
  });

  it('a strategy that returns nothing means the lot is full', () => {
    const lot = new ParkingLot({ floors: [{ medium: 2 }], strategy: () => undefined });
    expect(() => lot.park({ plate: 'A', type: 'car' })).toThrow(ParkingFullError);
  });

  it('findVehicle returns the ticket for a parked plate', () => {
    const lot = new ParkingLot({ floors: [{ medium: 1 }, { medium: 1 }] });
    lot.park({ plate: 'A', type: 'car' });
    lot.park({ plate: 'B', type: 'car' });
    expect(lot.findVehicle('B')).toMatchObject({ spotId: 'F1-M1', floor: 1 });
    lot.unpark('T2');
    expect(lot.findVehicle('B')).toBeUndefined();
  });
});

describe('L3 · pricing and availability display', () => {
  const rates = { motorcycle: 20, car: 40, bus: 100 };

  it('hourly pricing charges every started hour, minimum one', () => {
    const p = new HourlyPricing(rates);
    expect(p.fee('car', 0)).toBe(40);
    expect(p.fee('car', 30 * MIN)).toBe(40);
    expect(p.fee('car', HOUR)).toBe(40);
    expect(p.fee('car', HOUR + 1)).toBe(80);
    expect(p.fee('bus', 3 * HOUR)).toBe(300);
  });

  it('flat pricing ignores the duration', () => {
    const p = new FlatPricing({ motorcycle: 10, car: 30, bus: 150 });
    expect(p.fee('motorcycle', 10 * HOUR)).toBe(10);
    expect(p.fee('bus', 1)).toBe(150);
  });

  it('the lot charges with its pricing strategy and tracks revenue', () => {
    const clock = fakeClock();
    const lot = new ParkingLot({ floors: [{ small: 1, medium: 1 }], now: clock.now, pricing: new HourlyPricing(rates) });
    lot.park({ plate: 'BIKE', type: 'motorcycle' });
    lot.park({ plate: 'CAR', type: 'car' });
    clock.advance(2 * HOUR + 10 * MIN);
    expect(lot.unpark('T2').fee).toBe(120);
    expect(lot.unpark('T1').fee).toBe(60);
    expect(lot.revenue()).toBe(180);
  });

  it('shows free spots per floor, including empty floors', () => {
    const lot = new ParkingLot({ floors: [{ small: 1, medium: 2 }, {}, { large: 1 }] });
    lot.park({ plate: 'A', type: 'car' });
    lot.park({ plate: 'B', type: 'bus' });
    expect(lot.availabilityByFloor()).toEqual([
      { floor: 0, small: 1, medium: 1, large: 0 },
      { floor: 1, small: 0, medium: 0, large: 0 },
      { floor: 2, small: 0, medium: 0, large: 0 },
    ]);
  });
});
