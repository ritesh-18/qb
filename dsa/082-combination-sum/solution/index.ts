// Reference solution for 082 · Combination Sum.

export const MOD = 1_000_000_007;

function assertCandidates(candidates: number[]): void {
  for (const c of candidates) {
    if (!Number.isInteger(c) || c <= 0) throw new RangeError(`candidate ${c} must be a positive integer`);
  }
  if (new Set(candidates).size !== candidates.length) throw new RangeError('candidates must be distinct');
}

function assertTarget(target: number): void {
  if (!Number.isInteger(target) || target < 0) throw new RangeError('target must be a non-negative integer');
}

// L1 + L2: combinations (reuse allowed) that sum to target, in lexicographic order,
// stopping after `limit` of them.
//
// L1 alone only needs sort + backtracking. L2 adds a reachability table so the search never
// walks into a dead branch: canMake[i][r] is 1 if `r` can be formed from sorted[i..].
// We only step into (j, r - c) when canMake[j][r - c] is 1, so every branch we enter ends
// in at least one answer, and the work is proportional to the output.
export function combinationSum(candidates: number[], target: number, limit = Infinity): number[][] {
  assertCandidates(candidates);
  assertTarget(target);
  if (limit !== Infinity && (!Number.isInteger(limit) || limit < 0)) {
    throw new RangeError('limit must be a non-negative integer or Infinity');
  }
  const sorted = [...candidates].sort((a, b) => a - b);
  const n = sorted.length;

  // Unbounded-knapsack reachability, built from the last candidate backwards.
  const canMake: Uint8Array[] = new Array(n + 1);
  canMake[n] = new Uint8Array(target + 1);
  canMake[n]![0] = 1;
  for (let i = n - 1; i >= 0; i--) {
    const row = new Uint8Array(target + 1);
    const below = canMake[i + 1]!;
    const c = sorted[i]!;
    for (let r = 0; r <= target; r++) {
      row[r] = below[r]! | (r >= c ? row[r - c]! : 0); // skip c, or use c (again)
    }
    canMake[i] = row;
  }

  const out: number[][] = [];
  if (limit === 0 || !canMake[0]![target]) return out;
  const cur: number[] = [];
  const go = (start: number, remaining: number): void => {
    if (remaining === 0) {
      out.push([...cur]);
      return;
    }
    for (let j = start; j < n && out.length < limit; j++) {
      const c = sorted[j]!;
      if (c > remaining) break; // sorted: nothing after this fits either
      if (!canMake[j]![remaining - c]) continue; // dead branch, skip it without entering
      cur.push(c);
      go(j, remaining - c); // `j`, not `j + 1`: the same candidate may be used again
      cur.pop();
    }
  };
  go(0, target);
  return out;
}

// L3: count ORDERED sequences that sum to target (1+2 and 2+1 are different).
// ways[t] = sum over each candidate c <= t of ways[t - c]. The outer loop over the target
// makes order matter; putting the candidate loop outside would count unordered combinations.
export function combinationSum4(nums: number[], target: number): number {
  assertCandidates(nums);
  assertTarget(target);
  const ways = new Array<number>(target + 1).fill(0);
  ways[0] = 1;
  for (let t = 1; t <= target; t++) {
    let sum = 0;
    for (const c of nums) {
      if (c <= t) sum = (sum + ways[t - c]!) % MOD;
    }
    ways[t] = sum;
  }
  return ways[target]!;
}
