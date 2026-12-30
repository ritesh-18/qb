export type Flight = [number, number, number];

function validate(n: number, flights: Flight[], src: number, dst: number, k: number): void {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`n must be a positive integer, got ${n}`);
  const city = (x: number) => {
    if (!Number.isInteger(x) || x < 0 || x >= n) throw new RangeError(`city ${x} is out of range [0, ${n})`);
  };
  city(src);
  city(dst);
  if (!Number.isInteger(k) || k < 0) throw new RangeError(`k must be a non-negative integer, got ${k}`);
  for (const [u, v, p] of flights) {
    city(u);
    city(v);
    if (!Number.isInteger(p) || p < 0) throw new RangeError(`price must be a non-negative integer, got ${p}`);
  }
}

/**
 * Bellman-Ford limited to k + 1 rounds. Round r computes the cheapest price using at most r flights.
 * Each round reads only the previous round's prices, so one round can never chain two flights.
 */
export function findCheapestPrice(n: number, flights: Flight[], src: number, dst: number, k: number): number {
  validate(n, flights, src, dst, k);
  let prev = new Float64Array(n).fill(Infinity);
  prev[src] = 0;
  const rounds = Math.min(k + 1, n - 1); // a cheapest route never needs more than n - 1 flights
  for (let r = 0; r < rounds; r++) {
    const cur = prev.slice();
    let changed = false;
    for (const [u, v, p] of flights) {
      const cand = prev[u]! + p;
      if (cand < cur[v]!) { cur[v] = cand; changed = true; }
    }
    prev = cur;
    if (!changed) break; // nothing improved, so later rounds can't either
  }
  return prev[dst] === Infinity ? -1 : prev[dst]!;
}

/**
 * Same idea with one more dimension: best[c][city] = cheapest price having used exactly c coupons.
 * A flight either costs full price (c stays) or half price (c + 1).
 */
export function findCheapestPriceWithCoupons(
  n: number,
  flights: Flight[],
  src: number,
  dst: number,
  k: number,
  coupons: number,
): number {
  validate(n, flights, src, dst, k);
  if (!Number.isInteger(coupons) || coupons < 0) throw new RangeError(`coupons must be a non-negative integer, got ${coupons}`);
  const C = Math.min(coupons, k + 1); // can't use more coupons than flights
  let prev = Array.from({ length: C + 1 }, () => new Float64Array(n).fill(Infinity));
  prev[0]![src] = 0;
  for (let r = 0; r < k + 1; r++) {
    const cur = prev.map((row) => row.slice());
    let changed = false;
    for (let c = 0; c <= C; c++) {
      const from = prev[c]!;
      for (const [u, v, p] of flights) {
        const base = from[u]!;
        if (base === Infinity) continue;
        if (base + p < cur[c]![v]!) { cur[c]![v] = base + p; changed = true; }
        if (c < C && base + Math.floor(p / 2) < cur[c + 1]![v]!) {
          cur[c + 1]![v] = base + Math.floor(p / 2);
          changed = true;
        }
      }
    }
    prev = cur;
    if (!changed) break;
  }
  let best = Infinity;
  for (let c = 0; c <= C; c++) best = Math.min(best, prev[c]![dst]!);
  return best === Infinity ? -1 : best;
}
