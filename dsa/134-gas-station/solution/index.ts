function validate(gas: number[], cost: number[]): void {
  if (gas.length === 0 || gas.length !== cost.length) {
    throw new RangeError('gas and cost must be non-empty and the same length');
  }
}

// L1/L2: one pass. If the tank goes negative on the way to station i + 1,
// no station between `start` and i can be a valid start either, so jump past i.
export function canCompleteCircuit(gas: number[], cost: number[]): number {
  validate(gas, cost);
  let total = 0;
  let tank = 0;
  let start = 0;
  for (let i = 0; i < gas.length; i++) {
    const diff = gas[i]! - cost[i]!;
    total += diff;
    tank += diff;
    if (tank < 0) {
      start = i + 1;
      tank = 0;
    }
  }
  return total >= 0 ? start : -1;
}

// L3: with prefix sums P[j] = diff[0] + ... + diff[j-1], starting at s is valid when
// every partial sum of the trip is >= 0:
//   P[j] - P[s] >= 0          for j in s+1..n   (before wrapping)
//   total + P[j] - P[s] >= 0  for j in 1..s     (after wrapping)
// A suffix minimum and a prefix minimum answer both checks in O(1) per start.
export function allValidStarts(gas: number[], cost: number[]): number[] {
  validate(gas, cost);
  const n = gas.length;
  const P = new Array<number>(n + 1);
  P[0] = 0;
  for (let i = 0; i < n; i++) P[i + 1] = P[i]! + gas[i]! - cost[i]!;
  const total = P[n]!;
  if (total < 0) return [];

  // sufMin[j] = min(P[j..n])
  const sufMin = new Array<number>(n + 2);
  sufMin[n + 1] = Infinity;
  for (let j = n; j >= 0; j--) sufMin[j] = Math.min(P[j]!, sufMin[j + 1]!);

  const result: number[] = [];
  let preMin = Infinity; // min(P[1..s])
  for (let s = 0; s < n; s++) {
    if (s >= 1) preMin = Math.min(preMin, P[s]!);
    const beforeWrap = sufMin[s + 1]! - P[s]! >= 0;
    const afterWrap = total + preMin - P[s]! >= 0;
    if (beforeWrap && afterWrap) result.push(s);
  }
  return result;
}
