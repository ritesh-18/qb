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

export type SpotStrategy = (candidates: SpotInfo[], vehicle: Vehicle) => SpotInfo | undefined;

export interface PricingStrategy {
  fee(type: VehicleType, durationMs: number): number;
}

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

const SIZES: SpotSize[] = ['small', 'medium', 'large'];
const RANK: Record<SpotSize, number> = { small: 0, medium: 1, large: 2 };
const FITS: Record<VehicleType, SpotSize[]> = {
  motorcycle: ['small', 'medium', 'large'],
  car: ['medium', 'large'],
  bus: ['large'],
};

/** Closest floor first, then the smallest spot that fits, then the lowest number. */
export const nearestStrategy: SpotStrategy = (candidates) =>
  [...candidates].sort((a, b) => a.floor - b.floor || RANK[a.size] - RANK[b.size] || a.number - b.number)[0];

/** Smallest spot that fits anywhere, then the closest floor, then the lowest number. */
export const bestFitStrategy: SpotStrategy = (candidates) =>
  [...candidates].sort((a, b) => RANK[a.size] - RANK[b.size] || a.floor - b.floor || a.number - b.number)[0];

const HOUR = 3_600_000;

export class HourlyPricing implements PricingStrategy {
  constructor(private readonly ratesPerHour: Record<VehicleType, number>) {}

  fee(type: VehicleType, durationMs: number): number {
    // Every started hour is charged, with a minimum of one hour.
    const hours = Math.max(1, Math.ceil(durationMs / HOUR));
    return hours * this.ratesPerHour[type];
  }
}

export class FlatPricing implements PricingStrategy {
  constructor(private readonly rates: Record<VehicleType, number>) {}

  fee(type: VehicleType): number {
    return this.rates[type];
  }
}

const FREE: PricingStrategy = { fee: () => 0 };

interface Spot extends SpotInfo {
  plate: string | null;
}

export class ParkingLot {
  private readonly spots: Spot[] = [];
  private readonly spotsById = new Map<string, Spot>();
  private readonly tickets = new Map<string, Ticket>();
  private readonly ticketByPlate = new Map<string, Ticket>();
  private readonly now: () => number;
  private readonly strategy: SpotStrategy;
  private readonly pricing: PricingStrategy;
  private readonly floorCount: number;
  private nextTicket = 1;
  private totalRevenue = 0;

  constructor(opts: ParkingLotOptions) {
    if (opts.floors.length === 0) throw new RangeError('a parking lot needs at least one floor');
    opts.floors.forEach((spec, floor) => {
      for (const size of SIZES) {
        const count = spec[size] ?? 0;
        if (!Number.isInteger(count) || count < 0) throw new RangeError(`invalid ${size} count on floor ${floor}`);
        for (let n = 1; n <= count; n++) {
          const spot: Spot = { id: `F${floor}-${size[0]!.toUpperCase()}${n}`, floor, size, number: n, plate: null };
          this.spots.push(spot);
          this.spotsById.set(spot.id, spot);
        }
      }
    });
    this.floorCount = opts.floors.length;
    this.now = opts.now ?? Date.now;
    this.strategy = opts.strategy ?? nearestStrategy;
    this.pricing = opts.pricing ?? FREE;
  }

  park(vehicle: Vehicle): Ticket {
    if (this.ticketByPlate.has(vehicle.plate)) throw new Error(`vehicle ${vehicle.plate} is already parked`);
    const fits = FITS[vehicle.type];
    const candidates: SpotInfo[] = this.spots
      .filter((s) => s.plate === null && fits.includes(s.size))
      .map(({ id, floor, size, number }) => ({ id, floor, size, number }));
    const choice = candidates.length > 0 ? this.strategy(candidates, vehicle) : undefined;
    // Trust the strategy only if it picked one of the free, fitting spots.
    const spot = choice && candidates.some((c) => c.id === choice.id) ? this.spotsById.get(choice.id) : undefined;
    if (!spot) throw new ParkingFullError(`no spot for ${vehicle.type} ${vehicle.plate}`);

    spot.plate = vehicle.plate;
    const ticket: Ticket = {
      id: `T${this.nextTicket++}`,
      plate: vehicle.plate,
      type: vehicle.type,
      spotId: spot.id,
      floor: spot.floor,
      entryTime: this.now(),
    };
    this.tickets.set(ticket.id, ticket);
    this.ticketByPlate.set(ticket.plate, ticket);
    return { ...ticket };
  }

  unpark(ticketId: string): Receipt {
    const ticket = this.tickets.get(ticketId);
    if (!ticket) throw new Error(`unknown ticket ${ticketId}`);
    this.tickets.delete(ticketId);
    this.ticketByPlate.delete(ticket.plate);
    this.spotsById.get(ticket.spotId)!.plate = null;

    const exitTime = this.now();
    const durationMs = exitTime - ticket.entryTime;
    const fee = this.pricing.fee(ticket.type, durationMs);
    this.totalRevenue += fee;
    return { ticketId, plate: ticket.plate, spotId: ticket.spotId, entryTime: ticket.entryTime, exitTime, durationMs, fee };
  }

  available(): Record<SpotSize, number> {
    const result: Record<SpotSize, number> = { small: 0, medium: 0, large: 0 };
    for (const s of this.spots) if (s.plate === null) result[s.size]++;
    return result;
  }

  findVehicle(plate: string): Ticket | undefined {
    const t = this.ticketByPlate.get(plate);
    return t ? { ...t } : undefined;
  }

  availabilityByFloor(): FloorAvailability[] {
    const floors: FloorAvailability[] = Array.from({ length: this.floorCount }, (_, floor) => ({
      floor,
      small: 0,
      medium: 0,
      large: 0,
    }));
    for (const s of this.spots) if (s.plate === null) floors[s.floor]![s.size]++;
    return floors;
  }

  revenue(): number {
    return this.totalRevenue;
  }
}
