// Reference solution for 085 · Combination Sum II.

function assertCandidates(candidates: number[]): void {
  for (const c of candidates) {
    if (!Number.isInteger(c) || c <= 0) throw new RangeError(`candidate ${c} must be a positive integer`);
  }
}

// L1 + L2: distinct combinations where each ELEMENT is used at most once (equal values may
// appear as many times as they occur). Sort a copy, then:
//  - recurse from i + 1 (no reuse of the same element),
//  - skip a value equal to its left neighbour in the same loop (no duplicate combinations),
//  - break once a value is bigger than what's left (all later values are bigger too).
export function combinationSum2(candidates: number[], target: number): number[][] {
  assertCandidates(candidates);
  if (!Number.isInteger(target) || target < 0) throw new RangeError('target must be a non-negative integer');
  const sorted = [...candidates].sort((a, b) => a - b);
  const out: number[][] = [];
  const cur: number[] = [];
  const go = (start: number, remaining: number): void => {
    if (remaining === 0) {
      out.push([...cur]);
      return;
    }
    for (let i = start; i < sorted.length; i++) {
      const c = sorted[i]!;
      if (c > remaining) break;
      if (i > start && c === sorted[i - 1]) continue;
      cur.push(c);
      go(i + 1, remaining - c);
      cur.pop();
    }
  };
  go(0, target);
  return out;
}

// L3: k DISTINCT numbers from 1..maxValue that add up to n (Combination Sum III, generalised).
// Prune with bounds: picking r more numbers, all >= v, gives a sum between
// v + (v+1) + ... + (v+r-1) and (maxValue-r+1) + ... + maxValue.
export function combinationSumK(k: number, n: number, maxValue = 9): number[][] {
  if (!Number.isInteger(k) || k < 1) throw new RangeError('k must be a positive integer');
  if (!Number.isInteger(n)) throw new RangeError('n must be an integer');
  if (!Number.isInteger(maxValue) || maxValue < 1) throw new RangeError('maxValue must be a positive integer');

  // sum of r consecutive integers starting at a
  const run = (a: number, r: number): number => (r * (2 * a + r - 1)) / 2;
  const out: number[][] = [];
  const cur: number[] = [];
  const go = (next: number, left: number, need: number): void => {
    if (left === 0) {
      if (need === 0) out.push([...cur]);
      return;
    }
    if (maxValue - next + 1 < left) return; // not enough numbers left
    if (need < run(next, left) || need > run(maxValue - left + 1, left)) return;
    for (let v = next; v <= maxValue - left + 1; v++) {
      if (run(v, left) > need) break; // the smallest possible sum from here is already too big
      cur.push(v);
      go(v + 1, left - 1, need - v);
      cur.pop();
    }
  };
  go(1, k, n);
  return out;
}
