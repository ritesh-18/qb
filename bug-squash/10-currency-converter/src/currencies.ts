export class UnsupportedCurrencyError extends Error {
  constructor(readonly code: string) {
    super(`unsupported currency ${code}`);
    this.name = 'UnsupportedCurrencyError';
  }
}

/**
 * ISO 4217 minor units: how many digits after the decimal point.
 * JPY and KRW have none, KWD and BHD have three.
 */
const MINOR_UNITS: Record<string, number> = {
  USD: 2,
  EUR: 2,
  GBP: 2,
  INR: 2,
  SGD: 2,
  JPY: 0,
  KRW: 0,
  KWD: 3,
  BHD: 3,
};

export function isSupported(code: string): boolean {
  return Object.prototype.hasOwnProperty.call(MINOR_UNITS, code);
}

export function assertSupported(code: string): void {
  if (!isSupported(code)) throw new UnsupportedCurrencyError(code);
}

export function decimalsFor(code: string): number {
  assertSupported(code);
  return MINOR_UNITS[code] || 2;
}
