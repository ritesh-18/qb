/** Hours needed to eat every pile at speed k. */
function hoursAt(piles: number[], k: number): number {
  let hours = 0;
  for (const p of piles) hours += Math.ceil(p / k);
  return hours;
}

export function minEatingSpeed(piles: number[], h: number): number {
  if (piles.length === 0) throw new RangeError('piles must not be empty');
  if (h < piles.length) throw new RangeError('h must be at least piles.length');
  // Answer space [1, max pile]: at max speed every pile takes exactly one hour.
  let lo = 1;
  let hi = 0;
  for (const p of piles) if (p > hi) hi = p;
  // Lower-bound template: smallest k with hoursAt(k) <= h. hoursAt only goes down as k grows.
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (hoursAt(piles, mid) <= h) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

const MAX_SPEED = 10_000_000;

export function minSpeedOnTime(dist: number[], hour: number): number {
  // Work in hundredths of an hour, as integers, so the final comparison is exact.
  const budget = Math.round(hour * 100);
  const n = dist.length;

  const canArrive = (s: number): boolean => {
    let whole = 0; // whole hours used by every ride except the last
    for (let i = 0; i < n - 1; i++) {
      whole += Math.ceil(dist[i]! / s);
      if (whole * 100 >= budget) return false; // no time left for the last ride
    }
    const left = budget - whole * 100; // hundredths left for the last ride
    const last = dist[n - 1]!;
    // Need last / s <= left / 100, i.e. 100 * last <= left * s.
    // If left alone is already big enough, skip the multiplication (it could be huge).
    if (left >= 100 * last) return true;
    return 100 * last <= left * s; // left < 10^7 here, so the product stays exact
  };

  if (!canArrive(MAX_SPEED)) return -1;
  let lo = 1;
  let hi = MAX_SPEED;
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (canArrive(mid)) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}
