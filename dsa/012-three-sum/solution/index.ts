// L1 + L2: sort a copy, fix the smallest value, two-pointer the rest.
export function threeSum(nums: number[]): number[][] {
  const a = [...nums].sort((x, y) => x - y);
  const n = a.length;
  const result: number[][] = [];
  for (let i = 0; i < n - 2; i++) {
    const first = a[i]!;
    if (first > 0) break; // everything to the right is positive too
    if (i > 0 && first === a[i - 1]) continue; // same first value, same triplets
    let lo = i + 1;
    let hi = n - 1;
    while (lo < hi) {
      const sum = first + a[lo]! + a[hi]!;
      if (sum < 0) lo++;
      else if (sum > 0) hi--;
      else {
        result.push([first, a[lo]!, a[hi]!]);
        lo++;
        hi--;
        while (lo < hi && a[lo] === a[lo - 1]) lo++; // skip duplicate seconds
      }
    }
  }
  return result;
}

// L2
export function threeSumClosest(nums: number[], target: number): number {
  if (nums.length < 3) throw new RangeError('need at least 3 numbers');
  const a = [...nums].sort((x, y) => x - y);
  let best = a[0]! + a[1]! + a[2]!;
  for (let i = 0; i < a.length - 2; i++) {
    let lo = i + 1;
    let hi = a.length - 1;
    while (lo < hi) {
      const sum = a[i]! + a[lo]! + a[hi]!;
      if (Math.abs(sum - target) < Math.abs(best - target)) best = sum;
      if (sum < target) lo++;
      else if (sum > target) hi--;
      else return sum; // can't get closer than exact
    }
  }
  return best;
}

// L3: reduce k-sum to (k-1)-sum until k = 2, which is two pointers.
export function kSum(nums: number[], k: number, target: number): number[][] {
  if (!Number.isInteger(k) || k < 2) throw new RangeError('k must be an integer >= 2');
  const a = [...nums].sort((x, y) => x - y);
  return kSumFrom(a, 0, k, target);
}

function kSumFrom(a: number[], start: number, k: number, target: number): number[][] {
  const n = a.length;
  const result: number[][] = [];
  if (n - start < k) return result;

  if (k === 2) {
    let lo = start;
    let hi = n - 1;
    while (lo < hi) {
      const sum = a[lo]! + a[hi]!;
      if (sum < target) lo++;
      else if (sum > target) hi--;
      else {
        result.push([a[lo]!, a[hi]!]);
        lo++;
        hi--;
        while (lo < hi && a[lo] === a[lo - 1]) lo++;
      }
    }
    return result;
  }

  for (let i = start; i <= n - k; i++) {
    const v = a[i]!;
    if (i > start && v === a[i - 1]) continue;
    // Pruning: the smallest possible sum from here is already too big.
    if (v * k > target) break;
    // The largest possible sum using v is still too small.
    if (v + a[n - 1]! * (k - 1) < target) continue;
    for (const rest of kSumFrom(a, i + 1, k - 1, target - v)) result.push([v, ...rest]);
  }
  return result;
}
