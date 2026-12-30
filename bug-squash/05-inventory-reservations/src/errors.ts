export class OutOfStockError extends Error {
  override name = 'OutOfStockError';
  constructor(
    readonly sku: string,
    readonly requested: number,
    readonly available: number,
  ) {
    super(`${sku}: requested ${requested}, only ${available} available`);
  }
}

export class QuantityError extends Error {
  override name = 'QuantityError';
}

export class ReservationError extends Error {
  override name = 'ReservationError';
}

export class ReservationExpiredError extends ReservationError {
  override name = 'ReservationExpiredError';
}
