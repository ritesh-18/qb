// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Direction = 'up' | 'down' | 'idle';

export interface ElevatorOptions {
  floors: number; // floors are 0 .. floors - 1
  start?: number;
  doorTicks?: number; // L3: extra ticks the doors stay open after a stop
}

export interface ElevatorStats {
  ticks: number;
  floorsMoved: number;
  stopsServed: number;
}

export class Elevator {
  constructor(opts: ElevatorOptions) {
    throw new Error('TODO: implement Elevator');
  }

  get floor(): number {
    throw new Error('TODO');
  }

  get direction(): Direction {
    throw new Error('TODO');
  }

  request(floor: number): void {
    throw new Error('TODO');
  }

  pending(): number[] {
    throw new Error('TODO');
  }

  served(): number[] {
    throw new Error('TODO');
  }

  isIdle(): boolean {
    throw new Error('TODO');
  }

  /** One time step. Returns the floor served during this tick, or null. */
  tick(): number | null {
    throw new Error('TODO');
  }

  runUntilIdle(maxTicks = 10_000): number {
    throw new Error('TODO');
  }

  // L3
  stats(): ElevatorStats {
    throw new Error('TODO');
  }
}

// ---------- L2 ----------

export interface ElevatorSystemOptions {
  floors: number;
  elevators: number;
  starts?: number[]; // starting floor per elevator, default 0
  doorTicks?: number; // L3
  capacity?: number; // L3: people per car, default Infinity
}

export interface SystemStats {
  ticks: number;
  callsServed: number;
  averageWaitTicks: number;
  floorsMoved: number[];
}

export class ElevatorSystem {
  constructor(opts: ElevatorSystemOptions) {
    throw new Error('TODO: implement ElevatorSystem');
  }

  elevator(id: number): Elevator {
    throw new Error('TODO');
  }

  /** A hall call. Returns the id of the elevator that was assigned. `direction` is L3. */
  call(floor: number, direction?: 'up' | 'down'): number {
    throw new Error('TODO');
  }

  /** A button pressed inside elevator `id`. */
  press(id: number, floor: number): void {
    throw new Error('TODO');
  }

  tick(): void {
    throw new Error('TODO');
  }

  runUntilIdle(maxTicks = 10_000): number {
    throw new Error('TODO');
  }

  // L3
  setLoad(id: number, people: number): void {
    throw new Error('TODO');
  }

  stats(): SystemStats {
    throw new Error('TODO');
  }
}
