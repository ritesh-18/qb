// Reference solution for 112 · House Robber.

function validate(nums: number[]): void {
  for (const x of nums) {
    if (!Number.isFinite(x) || x < 0) throw new RangeError('amounts must be non-negative numbers');
  }
}

// L1 + L2: best(i) = max(best(i - 1), best(i - 2) + nums[i]), kept in two variables.
export function rob(nums: number[]): number {
  validate(nums);
  let skip = 0; // best total for houses before the previous one
  let take = 0; // best total so far
  for (const x of nums) {
    const next = Math.max(take, skip + x);
    skip = take;
    take = next;
  }
  return take;
}

// L3: fill the full table, then walk back from the end to see which choice won.
export function robWithPlan(nums: number[]): { total: number; houses: number[] } {
  validate(nums);
  const n = nums.length;
  const best = new Array<number>(n + 1).fill(0); // best[i] = best total using houses 0..i-1
  for (let i = 1; i <= n; i++) {
    best[i] = Math.max(best[i - 1]!, (i >= 2 ? best[i - 2]! : 0) + nums[i - 1]!);
  }
  const houses: number[] = [];
  let i = n;
  while (i >= 1) {
    if (best[i] === best[i - 1]) {
      i -= 1; // house i-1 was skipped
    } else {
      houses.push(i - 1); // house i-1 was robbed, so i-2 was not
      i -= 2;
    }
  }
  houses.reverse();
  return { total: best[n]!, houses };
}
