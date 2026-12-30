// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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
  now?: () => number; // L2
  surgeWindowMs?: number; // L2
  maxSurge?: number; // L2
  poolRadius?: number; // L3
}

// L3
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

export class RideMatcher {
  constructor(options: RideMatcherOptions = {}) {
    throw new Error('TODO: implement RideMatcher');
  }

  addDriver(id: string, location: Point, opts: { rating?: number; seats?: number } = {}): void {
    throw new Error('TODO');
  }

  updateLocation(id: string, location: Point): void {
    throw new Error('TODO');
  }

  setOnline(id: string, online: boolean): void {
    throw new Error('TODO');
  }

  getDriver(id: string): DriverInfo {
    throw new Error('TODO');
  }

  requestRide(riderId: string, pickup: Point, dropoff: Point, opts: RideRequestOptions = {}): Ride {
    throw new Error('TODO');
  }

  getRide(id: string): Ride {
    throw new Error('TODO');
  }

  // L2
  arrive(rideId: string): Ride {
    throw new Error('TODO');
  }

  start(rideId: string): Ride {
    throw new Error('TODO');
  }

  complete(rideId: string): Ride {
    throw new Error('TODO');
  }

  cancel(rideId: string, by: 'rider' | 'driver'): Ride {
    throw new Error('TODO');
  }

  surgeMultiplier(): number {
    throw new Error('TODO');
  }

  // L3 (pooling and minRating also arrive through RideRequestOptions)
  rateDriver(rideId: string, stars: number): void {
    throw new Error('TODO');
  }
}
