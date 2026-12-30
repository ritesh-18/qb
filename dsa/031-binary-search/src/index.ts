// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** L1 (and L2: must be O(log n)). Index of target in a sorted, duplicate-free array, or -1. */
export function binarySearch(nums: number[], target: number): number {
  throw new Error('TODO');
}

/** L2. First index i with nums[i] >= target (nums.length if none). nums may contain duplicates. */
export function searchInsert(nums: number[], target: number): number {
  throw new Error('TODO');
}

// ---- L3 ----

/** Given. The reader returns this for any index past the end of the hidden array. */
export const OUT_OF_BOUNDS = Number.MAX_SAFE_INTEGER;

/** Given. Read-only access to a hidden sorted array. */
export interface ArrayReader {
  get(index: number): number;
}

/** L3. Index of target in the hidden array, or -1, using O(log k) reads. */
export function searchUnknownSize(reader: ArrayReader, target: number): number {
  throw new Error('TODO');
}
