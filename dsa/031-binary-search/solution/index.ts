export function binarySearch(nums: number[], target: number): number {
  let lo = 0;
  let hi = nums.length - 1; // inclusive search space [lo, hi]
  while (lo <= hi) {
    const mid = lo + ((hi - lo) >> 1);
    const v = nums[mid]!;
    if (v === target) return mid;
    if (v < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}

export function searchInsert(nums: number[], target: number): number {
  // Half-open search space [lo, hi). Invariant: everything before lo is < target,
  // everything from hi onwards is >= target.
  let lo = 0;
  let hi = nums.length;
  while (lo < hi) {
    const mid = lo + ((hi - lo) >> 1);
    if (nums[mid]! < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export const OUT_OF_BOUNDS = Number.MAX_SAFE_INTEGER;

export interface ArrayReader {
  get(index: number): number;
}

export function searchUnknownSize(reader: ArrayReader, target: number): number {
  // 1. Gallop: double hi until reader.get(hi) >= target (out-of-bounds counts as huge).
  let lo = 0;
  let hi = 1;
  while (reader.get(hi) < target) {
    lo = hi + 1;
    hi *= 2;
  }
  // 2. Ordinary binary search inside [lo, hi].
  while (lo <= hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    const v = reader.get(mid);
    if (v === target) return mid;
    if (v < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}
