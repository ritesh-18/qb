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
  private readonly floors: number;
  private readonly doorTicks: number;
  private current: number;
  private dir: Direction = 'idle';
  private readonly requests = new Set<number>();
  private readonly log: number[] = [];
  private doorTimer = 0;
  private ticks = 0;
  private moved = 0;

  constructor(opts: ElevatorOptions) {
    if (!Number.isInteger(opts.floors) || opts.floors < 2) throw new RangeError('need at least 2 floors');
    const start = opts.start ?? 0;
    if (!Number.isInteger(start) || start < 0 || start >= opts.floors) throw new RangeError('start out of range');
    const doorTicks = opts.doorTicks ?? 0;
    if (!Number.isInteger(doorTicks) || doorTicks < 0) throw new RangeError('doorTicks must be >= 0');
    this.floors = opts.floors;
    this.current = start;
    this.doorTicks = doorTicks;
  }

  get floor(): number {
    return this.current;
  }

  get direction(): Direction {
    return this.dir;
  }

  request(floor: number): void {
    if (!Number.isInteger(floor) || floor < 0 || floor >= this.floors) throw new RangeError(`no floor ${floor}`);
    this.requests.add(floor);
  }

  pending(): number[] {
    return [...this.requests].sort((a, b) => a - b);
  }

  served(): number[] {
    return [...this.log];
  }

  isIdle(): boolean {
    return this.requests.size === 0 && this.doorTimer === 0;
  }

  /** One time step. Returns the floor served during this tick, or null. */
  tick(): number | null {
    this.ticks++;
    if (this.doorTimer > 0) {
      this.doorTimer--;
      return null;
    }
    if (this.requests.has(this.current)) return this.serve();
    if (this.requests.size === 0) {
      this.dir = 'idle';
      return null;
    }
    this.dir = this.chooseDirection();
    this.current += this.dir === 'up' ? 1 : -1;
    this.moved++;
    return this.requests.has(this.current) ? this.serve() : null;
  }

  runUntilIdle(maxTicks = 10_000): number {
    let n = 0;
    while (!this.isIdle()) {
      if (n >= maxTicks) throw new Error(`not idle after ${maxTicks} ticks`);
      this.tick();
      n++;
    }
    return n;
  }

  stats(): ElevatorStats {
    return { ticks: this.ticks, floorsMoved: this.moved, stopsServed: this.log.length };
  }

  private serve(): number {
    this.requests.delete(this.current);
    this.log.push(this.current);
    this.doorTimer = this.doorTicks;
    if (this.requests.size === 0) this.dir = 'idle';
    return this.current;
  }

  // LOOK: keep going while there are requests ahead, otherwise turn around.
  private chooseDirection(): 'up' | 'down' {
    let above = false;
    let below = false;
    let nearest = Infinity;
    let nearestDir: 'up' | 'down' = 'up';
    for (const f of this.requests) {
      if (f > this.current) above = true;
      if (f < this.current) below = true;
      const d = Math.abs(f - this.current);
      // Ties go up: only replace on a strictly closer floor, or an equally close floor above.
      if (d < nearest || (d === nearest && f > this.current)) {
        nearest = d;
        nearestDir = f > this.current ? 'up' : 'down';
      }
    }
    if (this.dir === 'up') return above ? 'up' : 'down';
    if (this.dir === 'down') return below ? 'down' : 'up';
    return nearestDir;
  }
}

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

interface HallCall {
  floor: number;
  elevator: number;
  calledAt: number;
}

export class ElevatorSystem {
  private readonly cars: Elevator[];
  private readonly loads: number[];
  private readonly capacity: number;
  private readonly floors: number;
  private openCalls: HallCall[] = [];
  private clock = 0;
  private callsServed = 0;
  private totalWait = 0;

  constructor(opts: ElevatorSystemOptions) {
    if (!Number.isInteger(opts.elevators) || opts.elevators < 1) throw new RangeError('need at least 1 elevator');
    const capacity = opts.capacity ?? Infinity;
    if (!(capacity >= 1)) throw new RangeError('capacity must be >= 1');
    this.floors = opts.floors;
    this.capacity = capacity;
    this.cars = Array.from(
      { length: opts.elevators },
      (_, i) => new Elevator({ floors: opts.floors, start: opts.starts?.[i] ?? 0, doorTicks: opts.doorTicks ?? 0 }),
    );
    this.loads = new Array<number>(opts.elevators).fill(0);
  }

  elevator(id: number): Elevator {
    const car = this.cars[id];
    if (!car) throw new RangeError(`no elevator ${id}`);
    return car;
  }

  /** A hall call. Returns the id of the elevator that was assigned. */
  call(floor: number, direction?: 'up' | 'down'): number {
    if (!Number.isInteger(floor) || floor < 0 || floor >= this.floors) throw new RangeError(`no floor ${floor}`);
    let best = -1;
    let bestCost = Infinity;
    this.cars.forEach((car, id) => {
      if (this.loads[id]! >= this.capacity) return; // full cars skip hall calls
      const cost = direction ? this.directionalCost(car, floor, direction) : Math.abs(car.floor - floor);
      if (cost < bestCost) {
        bestCost = cost;
        best = id;
      }
    });
    if (best === -1) throw new Error('all elevators are full');
    this.cars[best]!.request(floor);
    this.openCalls.push({ floor, elevator: best, calledAt: this.clock });
    return best;
  }

  /** A button pressed inside elevator `id`. */
  press(id: number, floor: number): void {
    this.elevator(id).request(floor);
  }

  setLoad(id: number, people: number): void {
    this.elevator(id);
    if (!Number.isInteger(people) || people < 0 || people > this.capacity) throw new RangeError('invalid load');
    this.loads[id] = people;
  }

  tick(): void {
    this.clock++;
    this.cars.forEach((car, id) => {
      const servedFloor = car.tick();
      if (servedFloor === null) return;
      this.openCalls = this.openCalls.filter((c) => {
        if (c.elevator !== id || c.floor !== servedFloor) return true;
        this.callsServed++;
        this.totalWait += this.clock - c.calledAt;
        return false;
      });
    });
  }

  runUntilIdle(maxTicks = 10_000): number {
    let n = 0;
    while (this.cars.some((c) => !c.isIdle())) {
      if (n >= maxTicks) throw new Error(`not idle after ${maxTicks} ticks`);
      this.tick();
      n++;
    }
    return n;
  }

  stats(): SystemStats {
    return {
      ticks: this.clock,
      callsServed: this.callsServed,
      averageWaitTicks: this.callsServed === 0 ? 0 : this.totalWait / this.callsServed,
      floorsMoved: this.cars.map((c) => c.stats().floorsMoved),
    };
  }

  // How many floors the car travels before it can pick up this call.
  private directionalCost(car: Elevator, floor: number, want: 'up' | 'down'): number {
    const p = car.floor;
    const pending = car.pending();
    if (car.direction === 'idle') return Math.abs(p - floor);
    if (car.direction === 'up') {
      if (want === 'up' && floor >= p) return floor - p;
      const top = Math.max(p, ...pending);
      return top - p + Math.abs(top - floor);
    }
    if (want === 'down' && floor <= p) return p - floor;
    const bottom = Math.min(p, ...pending);
    return p - bottom + Math.abs(bottom - floor);
  }
}
