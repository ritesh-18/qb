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

export class ChangeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChangeError';
  }
}

export class OutOfStockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OutOfStockError';
  }
}

/**
 * Fewest coins that add up to `amount`, using at most counts[d] coins of each denomination
 * (unlimited if counts is omitted). Returns null if it can't be done. Bounded-knapsack DP:
 * each physical coin is a 0/1 item, and amounts are scanned downwards so it's used once.
 */
export function makeChange(amount: number, denominations: number[], counts?: Record<number, number>): number[] | null {
  if (!Number.isInteger(amount) || amount < 0) throw new RangeError('amount must be a non-negative integer');
  const best: (number[] | null)[] = new Array(amount + 1).fill(null);
  best[0] = [];
  for (const d of [...denominations].sort((a, b) => b - a)) {
    const copies = Math.min(counts ? (counts[d] ?? 0) : Infinity, Math.floor(amount / d));
    for (let k = 0; k < copies; k++) {
      for (let a = amount; a >= d; a--) {
        const prev = best[a - d];
        const cur = best[a];
        if (prev && (!cur || prev.length + 1 < cur.length)) best[a] = [...prev, d];
      }
    }
  }
  const result = best[amount];
  return result ? [...result].sort((a, b) => b - a) : null;
}

export class VendingMachine {
  private readonly products = new Map<string, Product>();
  private readonly denominations: number[];
  private readonly inventory: Map<number, number> | null;
  private readonly adminPin: string;
  private stateValue: MachineState = 'idle';
  private selected: Product | null = null;
  private inserted: number[] = [];
  private readonly log: AuditEntry[] = [];

  constructor(opts: VendingOptions) {
    for (const p of opts.products) this.products.set(p.code, { ...p });
    this.denominations = opts.denominations ?? [1, 2, 5, 10];
    this.inventory = opts.coins
      ? new Map(this.denominations.map((d) => [d, opts.coins![d] ?? 0]))
      : null;
    this.adminPin = opts.adminPin ?? '0000';
  }

  get state(): MachineState {
    return this.stateValue;
  }

  get balance(): number {
    return this.inserted.reduce((a, b) => a + b, 0);
  }

  select(code: string): void {
    if (this.stateValue !== 'idle') this.fail(new InvalidStateError(`cannot select in state ${this.stateValue}`));
    const product = this.products.get(code);
    if (!product) this.fail(new Error(`unknown product ${code}`));
    if (product.stock === 0) this.fail(new OutOfStockError(`${code} is out of stock`));
    this.selected = product;
    this.stateValue = 'collecting';
    this.record('select', code);
  }

  insert(coin: number): void {
    if (this.stateValue === 'idle') this.fail(new InvalidStateError('select a product first'));
    if (!this.denominations.includes(coin)) this.fail(new RangeError(`coin ${coin} not accepted`));
    this.inserted.push(coin);
    if (this.inventory) this.inventory.set(coin, (this.inventory.get(coin) ?? 0) + 1);
    if (this.balance >= this.selected!.price) this.stateValue = 'ready';
    this.record('insert', String(coin));
  }

  dispense(): DispenseResult {
    if (this.stateValue !== 'ready') this.fail(new InvalidStateError(`cannot dispense in state ${this.stateValue}`));
    const product = this.selected!;
    const owed = this.balance - product.price;
    const change = makeChange(owed, this.denominations, this.inventory ? Object.fromEntries(this.inventory) : undefined);
    // Nothing changes if we can't pay change: the customer can cancel and get their coins back.
    if (!change) this.fail(new ChangeError(`cannot make change for ${owed}`));
    if (this.inventory) for (const c of change) this.inventory.set(c, this.inventory.get(c)! - 1);
    product.stock--;
    this.reset();
    this.record('dispense', `${product.code} change=${change.join(',')}`);
    return { code: product.code, name: product.name, change };
  }

  cancel(): number[] {
    if (this.stateValue === 'idle') this.fail(new InvalidStateError('nothing to cancel'));
    const refund = [...this.inserted];
    if (this.inventory) for (const c of refund) this.inventory.set(c, this.inventory.get(c)! - 1);
    this.reset();
    this.record('cancel', refund.join(','));
    return refund;
  }

  restock(code: string, quantity: number, pin: string): void {
    if (pin !== this.adminPin) this.fail(new Error('unauthorized'));
    if (this.stateValue !== 'idle') this.fail(new InvalidStateError('restock only when idle'));
    const product = this.products.get(code);
    if (!product) this.fail(new Error(`unknown product ${code}`));
    if (!Number.isInteger(quantity) || quantity < 1) this.fail(new RangeError('quantity must be >= 1'));
    product.stock += quantity;
    this.record('restock', `${code}+${quantity}`);
  }

  stock(code: string): number {
    const product = this.products.get(code);
    if (!product) throw new Error(`unknown product ${code}`);
    return product.stock;
  }

  coinInventory(): Record<number, number> | null {
    return this.inventory ? Object.fromEntries(this.inventory) : null;
  }

  audit(): AuditEntry[] {
    return this.log.map((e) => ({ ...e }));
  }

  private reset(): void {
    this.selected = null;
    this.inserted = [];
    this.stateValue = 'idle';
  }

  private record(action: AuditAction, detail: string): void {
    this.log.push({ seq: this.log.length + 1, action, detail });
  }

  private fail(err: Error): never {
    this.record('error', err.message);
    throw err;
  }
}
