import type { Paise } from './plans';

export type Rounding = 'down' | 'up';

/**
 * The share of `price` for `days` out of `periodDays`.
 * Our policy is that rounding never goes against the customer: what we
 * charge rounds down, and what we credit back rounds up.
 */
export function prorate(price: Paise, days: number, periodDays: number, rounding: Rounding): Paise {
  if (periodDays <= 0) throw new RangeError('periodDays must be positive');
  if (days < 0 || days > periodDays) throw new RangeError(`days must be between 0 and ${periodDays}`);
  const exact = (price * days) / periodDays;
  return rounding === 'down' ? Math.floor(exact) : Math.ceil(exact);
}
