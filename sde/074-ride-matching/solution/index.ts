export interface Point {
  x: number;
  y: number;
}

export type RideState = 'waiting' | 'matched' | 'arrived' | 'in_progress' | 'completed' | 'cancelled';

export interface Ride {
  id: string;
  riderId: string;
  driverId: string | null;
  pickup: Point;
  dropoff: Point;
  state: RideState;
  surge: number;
  pool: boolean;
  minRating: number;
}

export interface DriverInfo {
  id: string;
  location: Point;
  online: boolean;
  available: boolean;
  rating: number;
  seats: number;
}

export interface RideMatcherOptions {
  now?: () => number;
  surgeWindowMs?: number;
  maxSurge?: number;
  poolRadius?: number;
}

export interface RideRequestOptions {
  minRating?: number;
  pool?: boolean;
}

export class InvalidTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidTransitionError';
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

interface Driver {
  id: string;
  location: Point;
  online: boolean;
  initialRating: number;
  ratingSum: number;
  ratingCount: number;
  seats: number;
  active: Set<string>; // ride ids currently assigned
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export class RideMatcher {
  private readonly drivers = new Map<string, Driver>();
  private readonly rides = new Map<string, Ride>();
  private readonly declined = new Map<string, Set<string>>(); // rideId -> drivers who cancelled it
  private readonly rated = new Set<string>();
  private waiting: string[] = []; // ride ids, oldest first
  private requestTimes: number[] = [];
  private nextId = 1;
  private readonly now: () => number;
  private readonly surgeWindowMs: number;
  private readonly maxSurge: number;
  private readonly poolRadius: number;

  constructor(options: RideMatcherOptions = {}) {
    this.now = options.now ?? Date.now;
    this.surgeWindowMs = options.surgeWindowMs ?? 5 * 60_000;
    this.maxSurge = options.maxSurge ?? 3;
    this.poolRadius = options.poolRadius ?? 1;
  }

  // ------------------------------------------------------------ drivers

  addDriver(id: string, location: Point, opts: { rating?: number; seats?: number } = {}): void {
    if (this.drivers.has(id)) throw new Error(`driver ${id} already exists`);
    const rating = opts.rating ?? 5;
    const seats = opts.seats ?? 4;
    if (rating < 1 || rating > 5) throw new RangeError('rating must be between 1 and 5');
    if (!Number.isInteger(seats) || seats < 1) throw new RangeError('seats must be an integer >= 1');
    this.drivers.set(id, { id, location: { ...location }, online: true, initialRating: rating, ratingSum: 0, ratingCount: 0, seats, active: new Set() });
    this.matchWaiting();
  }

  updateLocation(id: string, location: Point): void {
    this.driver(id).location = { ...location };
  }

  setOnline(id: string, online: boolean): void {
    this.driver(id).online = online;
    if (online) this.matchWaiting();
  }

  getDriver(id: string): DriverInfo {
    const d = this.driver(id);
    return { id, location: { ...d.location }, online: d.online, available: this.isFree(d), rating: this.rating(d), seats: d.seats };
  }

  // ------------------------------------------------------------ rides

  requestRide(riderId: string, pickup: Point, dropoff: Point, opts: RideRequestOptions = {}): Ride {
    const surge = this.surgeMultiplier(); // the price is quoted before this request counts as demand
    this.requestTimes.push(this.now());
    const ride: Ride = {
      id: `R${this.nextId++}`,
      riderId,
      driverId: null,
      pickup: { ...pickup },
      dropoff: { ...dropoff },
      state: 'waiting',
      surge,
      pool: opts.pool ?? false,
      minRating: opts.minRating ?? 0,
    };
    this.rides.set(ride.id, ride);
    if (!(ride.pool && this.joinPool(ride)) && !this.assignNearest(ride)) this.waiting.push(ride.id);
    return { ...ride };
  }

  getRide(id: string): Ride {
    return { ...this.ride(id) };
  }

  // ------------------------------------------------------------ L2: states

  arrive(rideId: string): Ride {
    return this.transition(rideId, 'matched', 'arrived');
  }

  start(rideId: string): Ride {
    return this.transition(rideId, 'arrived', 'in_progress');
  }

  complete(rideId: string): Ride {
    const ride = this.transition(rideId, 'in_progress', 'completed');
    const d = this.driver(ride.driverId!);
    d.location = { ...ride.dropoff };
    this.release(d, rideId);
    return ride;
  }

  cancel(rideId: string, by: 'rider' | 'driver'): Ride {
    const ride = this.ride(rideId);
    if (!['waiting', 'matched', 'arrived'].includes(ride.state)) {
      throw new InvalidTransitionError(`cannot cancel a ride that is ${ride.state}`);
    }
    if (by === 'driver') {
      if (!ride.driverId) throw new InvalidTransitionError('no driver to cancel');
      // The rider still wants a ride: put it back in the queue and find someone else.
      const d = this.driver(ride.driverId);
      if (!this.declined.has(rideId)) this.declined.set(rideId, new Set());
      this.declined.get(rideId)!.add(d.id);
      ride.driverId = null;
      ride.state = 'waiting';
      this.waiting.unshift(rideId); // it was ahead of everyone who asked later
      this.release(d, rideId);
      return { ...ride };
    }
    ride.state = 'cancelled';
    this.waiting = this.waiting.filter((id) => id !== rideId);
    if (ride.driverId) this.release(this.driver(ride.driverId), rideId);
    return { ...ride };
  }

  surgeMultiplier(): number {
    const t = this.now();
    this.requestTimes = this.requestTimes.filter((at) => at > t - this.surgeWindowMs);
    const demand = this.requestTimes.length;
    const supply = [...this.drivers.values()].filter((d) => this.isFree(d)).length;
    if (supply === 0) return this.maxSurge;
    const ratio = demand / supply;
    if (ratio <= 1) return 1;
    return Math.min(this.maxSurge, Math.floor(ratio * 10) / 10);
  }

  // ------------------------------------------------------------ L3: ratings

  rateDriver(rideId: string, stars: number): void {
    const ride = this.ride(rideId);
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new RangeError('stars must be an integer from 1 to 5');
    if (ride.state !== 'completed') throw new InvalidTransitionError('only completed rides can be rated');
    if (this.rated.has(rideId)) throw new InvalidTransitionError('ride already rated');
    this.rated.add(rideId);
    const d = this.driver(ride.driverId!);
    d.ratingSum += stars;
    d.ratingCount++;
  }

  // ------------------------------------------------------------ internals

  private driver(id: string): Driver {
    const d = this.drivers.get(id);
    if (!d) throw new NotFoundError(`driver ${id} not found`);
    return d;
  }

  private ride(id: string): Ride {
    const r = this.rides.get(id);
    if (!r) throw new NotFoundError(`ride ${id} not found`);
    return r;
  }

  private rating(d: Driver): number {
    return d.ratingCount === 0 ? d.initialRating : d.ratingSum / d.ratingCount;
  }

  private isFree(d: Driver): boolean {
    return d.online && d.active.size === 0;
  }

  private transition(rideId: string, from: RideState, to: RideState): Ride {
    const ride = this.ride(rideId);
    if (ride.state !== from) throw new InvalidTransitionError(`cannot go from ${ride.state} to ${to}`);
    ride.state = to;
    return { ...ride };
  }

  private release(d: Driver, rideId: string): void {
    d.active.delete(rideId);
    if (d.active.size === 0) this.matchWaiting();
  }

  /** Nearest free driver that meets the rider's rating filter. Ties go to the smaller id. */
  private assignNearest(ride: Ride): boolean {
    const declined = this.declined.get(ride.id);
    let best: Driver | null = null;
    let bestDist = Infinity;
    for (const d of this.drivers.values()) {
      if (!this.isFree(d) || this.rating(d) < ride.minRating || declined?.has(d.id)) continue;
      const dd = dist(d.location, ride.pickup);
      if (dd < bestDist || (dd === bestDist && best && d.id < best.id)) {
        best = d;
        bestDist = dd;
      }
    }
    if (!best) return false;
    best.active.add(ride.id);
    ride.driverId = best.id;
    ride.state = 'matched';
    return true;
  }

  /** Join a pool ride that hasn't picked anyone up yet, has a seat, and goes the same way. */
  private joinPool(ride: Ride): boolean {
    let best: Ride | null = null;
    let bestDist = Infinity;
    for (const other of this.rides.values()) {
      if (!other.pool || other.state !== 'matched' || other.id === ride.id) continue;
      const d = this.driver(other.driverId!);
      if (d.active.size >= d.seats || this.rating(d) < ride.minRating) continue;
      const pickupGap = dist(other.pickup, ride.pickup);
      if (pickupGap > this.poolRadius || dist(other.dropoff, ride.dropoff) > this.poolRadius) continue;
      if (pickupGap < bestDist) {
        best = other;
        bestDist = pickupGap;
      }
    }
    if (!best) return false;
    const d = this.driver(best.driverId!);
    d.active.add(ride.id);
    ride.driverId = d.id;
    ride.state = 'matched';
    return true;
  }

  /** Oldest waiting rides get the first chance at any driver who just became free. */
  private matchWaiting(): void {
    const still: string[] = [];
    for (const id of this.waiting) {
      const ride = this.rides.get(id)!;
      if (!this.assignNearest(ride)) still.push(id);
    }
    this.waiting = still;
  }
}
