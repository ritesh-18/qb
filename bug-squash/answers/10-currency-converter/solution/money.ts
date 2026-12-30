import { assertSupported, decimalsFor } from './currencies';

/** An amount in integer minor units (cents, paise, yen, fils). Never a float of major units. */
export interface Money {
  currency: string;
  minor: number;
}

export function money(currency: string, minor: number): Money {
  assertSupported(currency);
  if (!Number.isSafeInteger(minor)) throw new RangeError(`minor units must be an integer, got ${minor}`);
  return { currency, minor };
}

const EPSILON = 1e-9;

/**
 * Banker's rounding: exact halves go to the nearest even integer
 * (0.5 -> 0, 1.5 -> 2, 2.5 -> 2). This is what our payment provider and
 * the finance team's ledger use, so totals reconcile.
 */
export function roundHalfEven(value: number): number {
  const floor = Math.floor(value);
  const fraction = value - floor;
  if (fraction > 0.5 + EPSILON) return floor + 1;
  if (fraction < 0.5 - EPSILON) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}

/** "1234.56 USD", "-0.50 EUR", "1500 JPY", "1.234 KWD" */
export function formatMoney(amount: Money): string {
  const decimals = decimalsFor(amount.currency);
  const sign = amount.minor < 0 ? '-' : '';
  const major = (Math.abs(amount.minor) / 10 ** decimals).toFixed(decimals);
  return `${sign}${major} ${amount.currency}`;
}
