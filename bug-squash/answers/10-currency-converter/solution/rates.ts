import { assertSupported, UnsupportedCurrencyError } from './currencies';

/** 1 unit of `base` = rates[code] units of `code`. */
export interface RateTable {
  base: string;
  rates: Record<string, number>;
}

export interface RateProvider {
  fetchRates(): Promise<RateTable>;
}

export interface Clock {
  now(): number;
}

/** Rates rounded for display only. Never use a rounded rate in a calculation. */
export function roundRate(rate: number): number {
  return Math.round(rate * 10_000) / 10_000;
}

/**
 * Keeps the latest rate table for `ttlMs`. Concurrent callers during a
 * refresh share one provider call.
 */
export class RateService {
  private snapshot?: { table: RateTable; loadedAt: number };
  private refreshing?: Promise<RateTable>;

  constructor(
    private readonly provider: RateProvider,
    private readonly clock: Clock,
    private readonly ttlMs = 60 * 60 * 1000,
  ) {}

  async table(): Promise<RateTable> {
    const now = this.clock.now();
    if (this.snapshot && now - this.snapshot.loadedAt < this.ttlMs) {
      return this.snapshot.table;
    }
    this.refreshing ??= this.load().finally(() => {
      this.refreshing = undefined;
    });
    return this.refreshing;
  }

  /** How many units of `to` one unit of `from` buys. */
  async getRate(from: string, to: string): Promise<number> {
    assertSupported(from);
    assertSupported(to);
    if (from === to) return 1;

    const table = await this.table();
    if (from === table.base) return this.baseRate(table, to);
    if (to === table.base) return 1 / this.baseRate(table, from);
    // Cross rate through the base: from -> base -> to.
    return this.baseRate(table, to) / this.baseRate(table, from);
  }

  /** "1 EUR = 1.0870 USD", for receipts and the admin screen. */
  async describeRate(from: string, to: string): Promise<string> {
    const rate = await this.getRate(from, to);
    return `1 ${from} = ${roundRate(rate).toFixed(4)} ${to}`;
  }

  private baseRate(table: RateTable, code: string): number {
    const rate = table.rates[code];
    if (rate === undefined || rate <= 0) throw new UnsupportedCurrencyError(code);
    return rate;
  }

  private async load(): Promise<RateTable> {
    const table = await this.provider.fetchRates();
    this.snapshot = { table, loadedAt: this.clock.now() };
    return table;
  }
}
