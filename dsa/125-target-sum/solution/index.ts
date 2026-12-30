export const MOD = 1_000_000_007;

function validate(nums: number[], target: number): void {
  if (!Number.isInteger(target)) throw new RangeError('target must be an integer');
  for (const x of nums) {
    if (!Number.isInteger(x) || x < 0) throw new RangeError('nums must be non-negative integers');
  }
}

// If P is the sum of the numbers given '+', then P - (S - P) = target, so P = (S + target) / 2.
// Counting sign assignments = counting subsets with sum P.
function subsetTarget(nums: number[], target: number): number {
  const total = nums.reduce((a, b) => a + b, 0);
  if (Math.abs(target) > total || (total + target) % 2 !== 0) return -1;
  return (total + target) / 2;
}

// L1
export function findTargetSumWays(nums: number[], target: number): number {
  validate(nums, target);
  const p = subsetTarget(nums, target);
  if (p < 0) return 0;
  const ways = new Array<number>(p + 1).fill(0);
  ways[0] = 1;
  for (const x of nums) {
    // Downwards: each number is used at most once (0/1 knapsack).
    for (let s = p; s >= x; s--) ways[s] = ways[s]! + ways[s - x]!;
  }
  return ways[p]!;
}

// L2
export function targetSumWaysMod(nums: number[], target: number): number {
  validate(nums, target);
  const p = subsetTarget(nums, target);
  if (p < 0) return 0;
  const ways = new Int32Array(p + 1);
  ways[0] = 1;
  for (const x of nums) {
    for (let s = p; s >= x; s--) {
      const v = ways[s]! + ways[s - x]!;
      ways[s] = v >= MOD ? v - MOD : v;
    }
  }
  return ways[p]!;
}

// L3
export function listExpressions(nums: number[], target: number): string[] {
  validate(nums, target);
  const n = nums.length;
  // suffix[i] = sum of nums[i..]; a branch whose remaining gap is larger than this can't succeed.
  const suffix = new Array<number>(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) suffix[i] = suffix[i + 1]! + nums[i]!;

  const out: string[] = [];
  const parts: string[] = [];
  const go = (i: number, sum: number) => {
    if (Math.abs(target - sum) > suffix[i]!) return;
    if (i === n) {
      out.push(parts.join(''));
      return;
    }
    const x = nums[i]!;
    // '+' (code 43) sorts before '-' (code 45), so trying '+' first keeps the output sorted.
    parts.push('+' + x);
    go(i + 1, sum + x);
    parts.pop();
    parts.push('-' + x);
    go(i + 1, sum - x);
    parts.pop();
  };
  go(0, 0);
  return out;
}
