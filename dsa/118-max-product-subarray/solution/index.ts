// Reference solution for 118 · Maximum Product Subarray.

function validate(nums: number[]): void {
  if (nums.length === 0) throw new RangeError('nums must not be empty');
  for (const x of nums) if (!Number.isFinite(x)) throw new RangeError('nums must be finite numbers');
}

// L1 + L2: track the largest AND smallest product of a subarray ending here,
// because a negative number turns the smallest into the largest.
export function maxProduct(nums: number[]): number {
  validate(nums);
  let hi = nums[0]!;
  let lo = nums[0]!;
  let best = nums[0]!;
  for (let i = 1; i < nums.length; i++) {
    const x = nums[i]!;
    const a = hi * x;
    const b = lo * x;
    hi = Math.max(x, a, b);
    lo = Math.min(x, a, b);
    if (hi > best) best = hi;
  }
  return best + 0; // turns -0 into 0
}

// L3: same scan, but remember where the best and worst runs start.
export function maxProductSubarray(nums: number[]): { product: number; start: number; end: number } {
  validate(nums);
  let hi = nums[0]!;
  let hiStart = 0;
  let lo = nums[0]!;
  let loStart = 0;
  let best = { product: nums[0]!, start: 0, end: 0 };
  for (let i = 1; i < nums.length; i++) {
    const x = nums[i]!;
    // Three ways to end at i: start fresh, extend the best run, or extend the worst run.
    const options: [number, number][] = [
      [x, i],
      [hi * x, hiStart],
      [lo * x, loStart],
    ];
    let nh = options[0]!;
    let nl = options[0]!;
    for (const o of options) {
      if (o[0] > nh[0]) nh = o;
      if (o[0] < nl[0]) nl = o;
    }
    [hi, hiStart] = nh;
    [lo, loStart] = nl;
    if (hi > best.product) best = { product: hi, start: hiStart, end: i };
  }
  best.product += 0;
  return best;
}
