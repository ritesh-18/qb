import type { RateProvider, RateTable } from '../src/index';

export const RATES: RateTable = {
  base: 'USD',
  rates: { EUR: 0.92, GBP: 0.8, INR: 83, JPY: 150, KWD: 0.3 },
};

/** Fake rate provider. Returns `tables` in order (the last one repeats) and counts calls. */
export class FakeProvider implements RateProvider {
  calls = 0;
  failNext = 0;
  private readonly tables: RateTable[];

  constructor(...tables: RateTable[]) {
    this.tables = tables.length > 0 ? tables : [RATES];
  }

  async fetchRates(): Promise<RateTable> {
    this.calls++;
    await Promise.resolve();
    if (this.failNext > 0) {
      this.failNext--;
      throw new Error('rate provider unavailable');
    }
    const table = this.tables[Math.min(this.calls - 1, this.tables.length - 1)] ?? RATES;
    return { base: table.base, rates: { ...table.rates } };
  }
}

export class ManualClock {
  constructor(private current = 0) {}
  now(): number {
    return this.current;
  }
  advance(ms: number): void {
    this.current += ms;
  }
}
