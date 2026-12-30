// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type MachineState = 'idle' | 'collecting' | 'ready';
export type AuditAction = 'select' | 'insert' | 'dispense' | 'cancel' | 'restock' | 'error';

export interface Product {
  code: string;
  name: string;
  price: number;
  stock: number;
}

export interface VendingOptions {
  products: Product[];
  denominations?: number[]; // default [1, 2, 5, 10]
  coins?: Record<number, number>; // L2: limited coin inventory. Omit for unlimited change.
  adminPin?: string; // L3, default '0000'
}

export interface DispenseResult {
  code: string;
  name: string;
  change: number[]; // largest coin first
}

// L3
export interface AuditEntry {
  seq: number;
  action: AuditAction;
  detail: string;
}

export class InvalidStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidStateError';
  }
}

// L2
export class ChangeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChangeError';
  }
}

// L3
export class OutOfStockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OutOfStockError';
  }
}

// L2: fewest coins adding up to `amount`, at most counts[d] of each (unlimited if omitted), or null.
export function makeChange(amount: number, denominations: number[], counts?: Record<number, number>): number[] | null {
  throw new Error('TODO');
}

export class VendingMachine {
  constructor(opts: VendingOptions) {
    throw new Error('TODO: implement VendingMachine');
  }

  get state(): MachineState {
    throw new Error('TODO');
  }

  get balance(): number {
    throw new Error('TODO');
  }

  select(code: string): void {
    throw new Error('TODO');
  }

  insert(coin: number): void {
    throw new Error('TODO');
  }

  dispense(): DispenseResult {
    throw new Error('TODO');
  }

  stock(code: string): number {
    throw new Error('TODO');
  }

  // L2
  coinInventory(): Record<number, number> | null {
    throw new Error('TODO');
  }

  // L3
  cancel(): number[] {
    throw new Error('TODO');
  }

  restock(code: string, quantity: number, pin: string): void {
    throw new Error('TODO');
  }

  audit(): AuditEntry[] {
    throw new Error('TODO');
  }
}
