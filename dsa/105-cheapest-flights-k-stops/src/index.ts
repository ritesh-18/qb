// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** [from, to, price] — a one-way flight. Cities are 0..n-1. */
export type Flight = [number, number, number];

/** L1 + L2: cheapest price from src to dst using at most k stops (k + 1 flights), or -1. */
export function findCheapestPrice(n: number, flights: Flight[], src: number, dst: number, k: number): number {
  throw new Error('TODO');
}

// L3: as above, but up to `coupons` flights may be paid at half price (rounded down).
export function findCheapestPriceWithCoupons(
  n: number,
  flights: Flight[],
  src: number,
  dst: number,
  k: number,
  coupons: number,
): number {
  throw new Error('TODO');
}
