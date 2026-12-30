/** One pass: for each j, ask "have I already seen target - nums[j]?" */
export function twoSum(nums: number[], target: number): [number, number] | null {
  const firstIndex = new Map<number, number>();
  for (let j = 0; j < nums.length; j++) {
    const x = nums[j]!;
    const i = firstIndex.get(target - x);
    if (i !== undefined) return [i, j];
    if (!firstIndex.has(x)) firstIndex.set(x, j);
  }
  return null;
}

/** Two pointers: too small -> move left up, too big -> move right down. */
export function twoSumSorted(sorted: number[], target: number): [number, number] | null {
  let lo = 0;
  let hi = sorted.length - 1;
  while (lo < hi) {
    const sum = sorted[lo]! + sorted[hi]!;
    if (sum === target) return [lo, hi];
    if (sum < target) lo++;
    else hi--;
  }
  return null;
}

export function twoSumAllPairs(nums: number[], target: number): [number, number][] {
  const counts = new Map<number, number>();
  for (const x of nums) counts.set(x, (counts.get(x) ?? 0) + 1);

  const pairs: [number, number][] = [];
  for (const [a, c] of counts) {
    const b = target - a;
    if (a < b && counts.has(b)) pairs.push([a, b]);
    else if (a === b && c >= 2) pairs.push([a, a]);
  }
  return pairs.sort((p, q) => p[0] - q[0]);
}

/** add is O(1); find is O(distinct values). The opposite trade-off is in SOLUTION.md. */
export class TwoSumStream {
  private counts = new Map<number, number>();

  add(n: number): void {
    this.counts.set(n, (this.counts.get(n) ?? 0) + 1);
  }

  find(target: number): boolean {
    for (const [a, c] of this.counts) {
      const b = target - a;
      if (b !== a ? this.counts.has(b) : c >= 2) return true;
    }
    return false;
  }
}
