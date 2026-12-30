function validate(weights: number[], days: number): void {
  if (weights.length === 0) throw new RangeError('weights must not be empty');
  if (!Number.isInteger(days) || days < 1) throw new RangeError('days must be an integer >= 1');
}

/** Days needed at this capacity, loading greedily. Assumes capacity >= every weight. */
function daysNeeded(weights: number[], capacity: number): number {
  let days = 1;
  let load = 0;
  for (const w of weights) {
    if (load + w > capacity) {
      days++;
      load = 0;
    }
    load += w;
  }
  return days;
}

export function shipWithinDays(weights: number[], days: number): number {
  validate(weights, days);
  // The ship must carry the heaviest package (low), and never needs more than everything at once (high).
  let lo = 0;
  let hi = 0;
  for (const w of weights) {
    if (w > lo) lo = w;
    hi += w;
  }
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (daysNeeded(weights, mid) <= days) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

export function shipSchedule(weights: number[], days: number): number[][] {
  const capacity = shipWithinDays(weights, days);
  const plan: number[][] = [];
  let today: number[] = [];
  let load = 0;
  for (const w of weights) {
    if (load + w > capacity) {
      plan.push(today);
      today = [];
      load = 0;
    }
    today.push(w);
    load += w;
  }
  plan.push(today);
  return plan;
}
