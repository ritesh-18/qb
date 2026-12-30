// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type VehicleType = 'motorcycle' | 'car' | 'bus';
export type SpotSize = 'small' | 'medium' | 'large';

export interface Vehicle {
  plate: string;
  type: VehicleType;
}

export interface FloorSpec {
  small?: number;
  medium?: number;
  large?: number;
}

export interface SpotInfo {
  id: string; // e.g. 'F0-M1'
  floor: number;
  size: SpotSize;
  number: number; // 1-based within its floor and size
}

export interface Ticket {
  id: string; // 'T1', 'T2', ...
  plate: string;
  type: VehicleType;
  spotId: string;
  floor: number;
  entryTime: number;
}

export interface Receipt {
  ticketId: string;
  plate: string;
  spotId: string;
  entryTime: number;
  exitTime: number;
  durationMs: number;
  fee: number;
}

// L2
export type SpotStrategy = (candidates: SpotInfo[], vehicle: Vehicle) => SpotInfo | undefined;

// L3
export interface PricingStrategy {
  fee(type: VehicleType, durationMs: number): number;
}

// L3
export interface FloorAvailability {
  floor: number;
  small: number;
  medium: number;
  large: number;
}

export interface ParkingLotOptions {
  floors: FloorSpec[];
  now?: () => number;
  strategy?: SpotStrategy; // L2
  pricing?: PricingStrategy; // L3
}

export class ParkingFullError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParkingFullError';
  }
}

// L2: closest floor first, then the smallest spot that fits, then the lowest number.
export const nearestStrategy: SpotStrategy = (candidates, vehicle) => {
  throw new Error('TODO');
};

// L2: smallest spot that fits anywhere, then the closest floor, then the lowest number.
export const bestFitStrategy: SpotStrategy = (candidates, vehicle) => {
  throw new Error('TODO');
};

// L3
export class HourlyPricing implements PricingStrategy {
  constructor(ratesPerHour: Record<VehicleType, number>) {
    throw new Error('TODO');
  }

  fee(type: VehicleType, durationMs: number): number {
    throw new Error('TODO');
  }
}

// L3
export class FlatPricing implements PricingStrategy {
  constructor(rates: Record<VehicleType, number>) {
    throw new Error('TODO');
  }

  fee(type: VehicleType, durationMs: number): number {
    throw new Error('TODO');
  }
}

export class ParkingLot {
  constructor(opts: ParkingLotOptions) {
    throw new Error('TODO: implement ParkingLot');
  }

  park(vehicle: Vehicle): Ticket {
    throw new Error('TODO');
  }

  unpark(ticketId: string): Receipt {
    throw new Error('TODO');
  }

  available(): Record<SpotSize, number> {
    throw new Error('TODO');
  }

  // L2
  findVehicle(plate: string): Ticket | undefined {
    throw new Error('TODO');
  }

  // L3
  availabilityByFloor(): FloorAvailability[] {
    throw new Error('TODO');
  }

  revenue(): number {
    throw new Error('TODO');
  }
}
