// Reference solution for 083 · Permutations.

// L1: every ordering of distinct numbers.
// `used[i]` marks which elements are already in the current prefix.
export function permute(nums: number[]): number[][] {
  if (new Set(nums).size !== nums.length) {
    throw new RangeError('permute: nums must be distinct (use permuteUnique for duplicates)');
  }
  const out: number[][] = [];
  const cur: number[] = [];
  const used = new Array<boolean>(nums.length).fill(false);
  const go = (): void => {
    if (cur.length === nums.length) {
      out.push([...cur]);
      return;
    }
    for (let i = 0; i < nums.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      cur.push(nums[i]!);
      go();
      cur.pop();
      used[i] = false;
    }
  };
  go();
  return out;
}

function reverse(a: number[], lo: number, hi: number): void {
  while (lo < hi) {
    const t = a[lo]!;
    a[lo] = a[hi]!;
    a[hi] = t;
    lo++;
    hi--;
  }
}

// L2: rearrange `nums` into the next permutation in lexicographic order, in place.
// 1. From the right, find the first i with nums[i] < nums[i + 1] (the "pivot").
// 2. If there's none, the array is the last permutation: reverse it to the first one.
// 3. Otherwise swap the pivot with the rightmost element bigger than it,
//    then reverse the suffix after the pivot (it was descending, now ascending).
export function nextPermutation(nums: number[]): void {
  let i = nums.length - 2;
  while (i >= 0 && nums[i]! >= nums[i + 1]!) i--;
  if (i >= 0) {
    let j = nums.length - 1;
    while (nums[j]! <= nums[i]!) j--;
    const t = nums[i]!;
    nums[i] = nums[j]!;
    nums[j] = t;
  }
  reverse(nums, i + 1, nums.length - 1);
}

// L3: unique permutations when values may repeat.
// Sort, then at each position skip a value if an equal value just before it is NOT in use:
// that means we'd be starting the same branch again with an identical copy.
export function permuteUnique(nums: number[]): number[][] {
  const sorted = [...nums].sort((a, b) => a - b);
  const out: number[][] = [];
  const cur: number[] = [];
  const used = new Array<boolean>(sorted.length).fill(false);
  const go = (): void => {
    if (cur.length === sorted.length) {
      out.push([...cur]);
      return;
    }
    for (let i = 0; i < sorted.length; i++) {
      if (used[i]) continue;
      if (i > 0 && sorted[i] === sorted[i - 1] && !used[i - 1]) continue;
      used[i] = true;
      cur.push(sorted[i]!);
      go();
      cur.pop();
      used[i] = false;
    }
  };
  go();
  return out;
}
