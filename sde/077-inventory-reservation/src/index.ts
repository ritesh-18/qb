// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface Point {
  x: number;
  y: number;
}

export interface Line {
  sku: string;
  qty: number;
}

export interface ReservationLine extends Line {
  warehouseId: string;
}

export type ReservationStatus = 'active' | 'confirmed' | 'released' | 'expired';

export interface Reservation {
  id: string;
  lines: ReservationLine[];
  status: ReservationStatus;
  expiresAt: number;
}

// L3
export interface Shipment {
  warehouseId: string;
  lines: Line[];
}

export interface Allocation {
  reservationId: string;
  shipments: Shipment[];
}

export interface InventoryOptions {
  now?: () => number; // L2
  ttlMs?: number; // L2
}

export class InsufficientStockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InsufficientStockError';
  }
}

export class ReservationExpiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReservationExpiredError';
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class Inventory {
  constructor(options: InventoryOptions = {}) {
    throw new Error('TODO: implement Inventory');
  }

  addStock(sku: string, qty: number, warehouseId = 'main'): void {
    throw new Error('TODO');
  }

  available(sku: string, warehouseId?: string): number {
    throw new Error('TODO');
  }

  reserve(sku: string, qty: number): string {
    throw new Error('TODO');
  }

  release(id: string): boolean {
    throw new Error('TODO');
  }

  // L2
  onHand(sku: string, warehouseId?: string): number {
    throw new Error('TODO');
  }

  reserveMany(lines: Line[]): string {
    throw new Error('TODO');
  }

  confirm(id: string): void {
    throw new Error('TODO');
  }

  getReservation(id: string): Reservation {
    throw new Error('TODO');
  }

  // L3
  addWarehouse(id: string, location: Point): void {
    throw new Error('TODO');
  }

  allocate(lines: Line[], destination: Point): Allocation {
    throw new Error('TODO');
  }
}
