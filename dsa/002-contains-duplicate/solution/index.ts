export function containsDuplicate(nums: number[]): boolean {
  const seen = new Set<number>();
  for (const x of nums) {
    if (seen.has(x)) return true;
    seen.add(x);
  }
  return false;
}

export function firstRepeated(nums: number[]): number | null {
  const seen = new Set<number>();
  for (const x of nums) {
    if (seen.has(x)) return x;
    seen.add(x);
  }
  return null;
}

/** Sliding window: the set holds only the last k values. */
export function containsNearbyDuplicate(nums: number[], k: number): boolean {
  if (k <= 0) return false;
  const window = new Set<number>();
  for (let i = 0; i < nums.length; i++) {
    const x = nums[i]!;
    if (window.has(x)) return true;
    window.add(x);
    if (window.size > k) window.delete(nums[i - k]!);
  }
  return false;
}

/**
 * Buckets of width valueDiff + 1. Two values in the same bucket are always close enough;
 * values in neighbouring buckets might be. Each bucket holds at most one value from the window.
 */
export function containsNearbyAlmostDuplicate(nums: number[], indexDiff: number, valueDiff: number): boolean {
  if (indexDiff <= 0 || valueDiff < 0) return false;
  const width = valueDiff + 1;
  const bucketOf = (x: number) => Math.floor(x / width); // floor, not truncation, so negatives work
  const buckets = new Map<number, number>();

  for (let i = 0; i < nums.length; i++) {
    const x = nums[i]!;
    const b = bucketOf(x);
    if (buckets.has(b)) return true;
    const left = buckets.get(b - 1);
    if (left !== undefined && x - left <= valueDiff) return true;
    const right = buckets.get(b + 1);
    if (right !== undefined && right - x <= valueDiff) return true;
    buckets.set(b, x);
    if (i >= indexDiff) buckets.delete(bucketOf(nums[i - indexDiff]!));
  }
  return false;
}
