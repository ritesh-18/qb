// Reference solution for 081 · Subsets.

function assertDistinct(nums: number[]): void {
  if (new Set(nums).size !== nums.length) {
    throw new RangeError('subsets: nums must contain distinct values (see question 084 for duplicates)');
  }
}

// L1: every subset of distinct numbers.
// Each call records the current subset, then tries every later element as the next pick.
export function subsets(nums: number[]): number[][] {
  assertDistinct(nums);
  const out: number[][] = [];
  const cur: number[] = [];
  const go = (start: number): void => {
    out.push([...cur]); // every node of the recursion tree is a subset
    for (let i = start; i < nums.length; i++) {
      cur.push(nums[i]!);
      go(i + 1);
      cur.pop();
    }
  };
  go(0);
  return out;
}

// L2: the same walk, but lazy. Only `cur` and `picked` (both at most n long) are kept,
// so memory is O(n) no matter how many subsets there are.
export function* subsetsLazy(nums: number[]): Generator<number[], void, undefined> {
  assertDistinct(nums);
  const cur: number[] = [];
  const picked: number[] = []; // picked[d] = index in nums of cur[d]
  yield [];
  let next = 0;
  while (true) {
    if (next < nums.length) {
      // go deeper: add nums[next]
      cur.push(nums[next]!);
      picked.push(next);
      yield [...cur];
      next++;
    } else {
      // dead end: undo the last pick and try the element after it instead
      const last = picked.pop();
      if (last === undefined) return;
      cur.pop();
      next = last + 1;
    }
  }
}

// L3: subsets whose sum is exactly `target`. Values may be negative, so "stop when the
// sum gets too big" is wrong. Instead we prune with bounds: from index i onwards the
// sum can still change by at least minRest[i] and at most maxRest[i].
export function subsetsWithSum(nums: number[], target: number): number[][] {
  assertDistinct(nums);
  const n = nums.length;
  const minRest = new Array<number>(n + 1).fill(0);
  const maxRest = new Array<number>(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    const v = nums[i]!;
    minRest[i] = minRest[i + 1]! + Math.min(v, 0);
    maxRest[i] = maxRest[i + 1]! + Math.max(v, 0);
  }
  const out: number[][] = [];
  const cur: number[] = [];
  const go = (i: number, need: number): void => {
    if (need < minRest[i]! || need > maxRest[i]!) return; // target unreachable from here
    if (i === n) {
      if (need === 0) out.push([...cur]);
      return;
    }
    cur.push(nums[i]!);
    go(i + 1, need - nums[i]!);
    cur.pop();
    go(i + 1, need);
  };
  go(0, target);
  return out;
}
