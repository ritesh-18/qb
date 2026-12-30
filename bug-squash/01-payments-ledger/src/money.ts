/** All money in this codebase is an integer number of paise (1 rupee = 100 paise). */
export type Paise = number;

export class MoneyError extends Error {
  override name = 'MoneyError';
}

/**
 * Parses a rupee amount typed by a user or sent by a client, such as "19.99",
 * "₹1,250.50" or "40", into integer paise.
 */
export function parseRupees(input: string): Paise {
  const cleaned = input.replace(/[₹,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new MoneyError(`invalid rupee amount: "${input}"`);
  }
  return Math.floor(Number(cleaned) * 100);
}

/** Formats paise for display, for example 125050 -> "₹1250.50" and -500 -> "-₹5.00". */
export function formatPaise(amount: Paise): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const rupees = Math.floor(abs / 100);
  const paise = String(abs % 100).padStart(2, '0');
  return `${sign}₹${rupees}.${paise}`;
}

/** Throws unless `amount` is a positive whole number of paise. */
export function assertValidAmount(amount: Paise, what = 'amount'): void {
  if (!Number.isSafeInteger(amount)) {
    throw new MoneyError(`${what} must be a whole number of paise, got ${amount}`);
  }
  if (amount === 0) {
    throw new MoneyError(`${what} must be positive, got ${amount}`);
  }
}

/** Platform fee in basis points (1 bp = 0.01%), rounded to the nearest paisa. */
export function feeFor(amount: Paise, feeBps: number): Paise {
  return Math.round((amount * feeBps) / 10_000);
}
