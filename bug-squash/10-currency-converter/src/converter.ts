import { decimalsFor } from './currencies';
import { roundHalfEven, type Money } from './money';
import type { RateService } from './rates';

export interface Quote {
  from: Money;
  to: Money;
  rate: number;
}

export class CurrencyConverter {
  constructor(private readonly rates: RateService) {}

  async convert(amount: Money, to: string): Promise<Money> {
    return (await this.quote(amount, to)).to;
  }

  /**
   * Converts integer minor units to integer minor units. The only rounding
   * happens once, at the end, with banker's rounding.
   */
  async quote(amount: Money, to: string): Promise<Quote> {
    const fromDecimals = decimalsFor(amount.currency);
    const toDecimals = decimalsFor(to);
    if (amount.currency === to) {
      return { from: amount, to: { ...amount }, rate: 1 };
    }

    const rate = await this.rates.getRate(amount.currency, to);
    const exact = amount.minor * rate * 10 ** (toDecimals - fromDecimals);
    return { from: amount, to: { currency: to, minor: roundHalfEven(exact) }, rate };
  }

  /** Converts a basket and returns the total in `to`. Each line is rounded on its own, like the invoice. */
  async total(lines: Money[], to: string): Promise<Money> {
    let minor = 0;
    for (const line of lines) {
      minor += (await this.convert(line, to)).minor;
    }
    return { currency: to, minor };
  }
}
