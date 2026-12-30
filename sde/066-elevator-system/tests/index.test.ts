import { describe, it, expect } from 'vitest';
import { Elevator, ElevatorSystem } from '../src/index';

function ticks(target: { tick(): unknown }, n: number) {
  for (let i = 0; i < n; i++) target.tick();
}

describe('L1 · one elevator, LOOK scheduling', () => {
  it('moves one floor per tick and serves on arrival', () => {
    const e = new Elevator({ floors: 10 });
    e.request(3);
    expect(e.tick()).toBeNull();
    expect(e.floor).toBe(1);
    expect(e.direction).toBe('up');
    ticks(e, 1);
    expect(e.tick()).toBe(3);
    expect(e.direction).toBe('idle');
    expect(e.isIdle()).toBe(true);
  });

  it('serves requests in sweep order, not request order', () => {
    const e = new Elevator({ floors: 10 });
    e.request(5);
    e.request(2);
    e.request(8);
    expect(e.runUntilIdle()).toBe(8);
    expect(e.served()).toEqual([2, 5, 8]);
  });

  it('finishes the current direction before turning around', () => {
    const e = new Elevator({ floors: 10 });
    e.request(5);
    ticks(e, 3); // at floor 3, going up
    e.request(1);
    e.request(7);
    e.runUntilIdle();
    expect(e.served()).toEqual([5, 7, 1]);
  });

  it('when idle, heads for the nearest request, ties going up', () => {
    const a = new Elevator({ floors: 10, start: 5 });
    a.request(3);
    a.request(8);
    a.runUntilIdle();
    expect(a.served()).toEqual([3, 8]);

    const b = new Elevator({ floors: 10, start: 5 });
    b.request(3);
    b.request(7);
    b.runUntilIdle();
    expect(b.served()).toEqual([7, 3]);
  });

  it('a request for the current floor is served next tick without moving', () => {
    const e = new Elevator({ floors: 5, start: 2 });
    e.request(2);
    e.request(2);
    expect(e.tick()).toBe(2);
    expect(e.floor).toBe(2);
    expect(e.served()).toEqual([2]);
  });

  it('rejects bad floors and configs', () => {
    expect(() => new Elevator({ floors: 1 })).toThrow(RangeError);
    expect(() => new Elevator({ floors: 5, start: 5 })).toThrow(RangeError);
    const e = new Elevator({ floors: 5 });
    expect(() => e.request(5)).toThrow(RangeError);
    expect(() => e.request(-1)).toThrow(RangeError);
  });
});

describe('L2 · several elevators, nearest dispatch', () => {
  it('assigns a hall call to the nearest elevator', () => {
    const s = new ElevatorSystem({ floors: 20, elevators: 3, starts: [0, 10, 19] });
    expect(s.call(8)).toBe(1);
    expect(s.call(17)).toBe(2);
    expect(s.call(2)).toBe(0);
    expect(s.elevator(1).pending()).toEqual([8]);
  });

  it('breaks distance ties with the lowest id', () => {
    const s = new ElevatorSystem({ floors: 10, elevators: 2, starts: [2, 6] });
    expect(s.call(4)).toBe(0);
  });

  it('ticks every elevator and runs until all are idle', () => {
    const s = new ElevatorSystem({ floors: 10, elevators: 2, starts: [0, 9] });
    s.call(2);
    s.call(7);
    s.press(0, 4);
    expect(s.runUntilIdle()).toBe(4);
    expect(s.elevator(0).served()).toEqual([2, 4]);
    expect(s.elevator(1).served()).toEqual([7]);
  });

  it('uses the current position of a moving elevator', () => {
    const s = new ElevatorSystem({ floors: 20, elevators: 2, starts: [0, 0] });
    s.press(1, 15);
    ticks(s, 10); // elevator 1 is now at floor 10
    expect(s.call(12)).toBe(1);
  });

  it('rejects unknown elevators and floors', () => {
    const s = new ElevatorSystem({ floors: 10, elevators: 2 });
    expect(() => s.elevator(2)).toThrow(RangeError);
    expect(() => s.call(10)).toThrow(RangeError);
  });
});

describe('L3 · direction-aware dispatch, capacity, doors, stats', () => {
  it('skips a nearer elevator that is moving away from the caller', () => {
    const plain = new ElevatorSystem({ floors: 10, elevators: 2, starts: [0, 6] });
    plain.press(1, 9);
    plain.tick(); // elevator 1 at 7, going up to 9
    expect(plain.call(5)).toBe(1);

    const aware = new ElevatorSystem({ floors: 10, elevators: 2, starts: [0, 6] });
    aware.press(1, 9);
    aware.tick();
    // Elevator 1 must go to 9 and back to 5: 2 + 4 = 6 floors. Elevator 0 is 5 floors away.
    expect(aware.call(5, 'up')).toBe(0);
  });

  it('prefers an elevator already heading the same way', () => {
    const s = new ElevatorSystem({ floors: 10, elevators: 2, starts: [0, 8] });
    s.press(0, 9);
    s.tick(); // elevator 0 at 1, going up
    expect(s.call(4, 'up')).toBe(0); // 3 floors on its way
    expect(s.call(4, 'down')).toBe(1); // elevator 0 would need 8 + 5 floors
  });

  it('full elevators skip hall calls', () => {
    const s = new ElevatorSystem({ floors: 10, elevators: 2, starts: [3, 9], capacity: 8 });
    s.setLoad(0, 8);
    expect(s.call(3)).toBe(1);
    s.setLoad(1, 8);
    expect(() => s.call(5)).toThrow(/full/);
    expect(() => s.setLoad(0, 9)).toThrow(RangeError);
  });

  it('doors stay open for doorTicks after each stop', () => {
    const e = new Elevator({ floors: 10, doorTicks: 2 });
    e.request(2);
    e.request(3);
    expect(e.runUntilIdle()).toBe(7);
    expect(e.stats()).toEqual({ ticks: 7, floorsMoved: 3, stopsServed: 2 });
  });

  it('tracks average hall-call wait time', () => {
    const s = new ElevatorSystem({ floors: 10, elevators: 1 });
    s.call(3); // called at tick 0, served at tick 3
    ticks(s, 3);
    s.call(1); // called at tick 3, served at tick 5
    s.runUntilIdle();
    expect(s.stats()).toEqual({ ticks: 5, callsServed: 2, averageWaitTicks: 2.5, floorsMoved: [5] });
  });

  it('cabin presses do not count as hall calls', () => {
    const s = new ElevatorSystem({ floors: 10, elevators: 1 });
    s.press(0, 4);
    s.runUntilIdle();
    expect(s.stats().callsServed).toBe(0);
    expect(s.stats().averageWaitTicks).toBe(0);
  });
});
