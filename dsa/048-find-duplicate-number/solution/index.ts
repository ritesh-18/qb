// Reference solution for 048 · Find the Duplicate Number.

// Treat index i as a node whose `next` is nums[i]. Index 0 is never a target (values are 1..n),
// so it's the head of a "list". Two indices point to the duplicate value, so that value is
// where the cycle starts: Floyd's algorithm finds it with O(1) space and no writes.
export function findDuplicate(nums: readonly number[]): number {
  let slow = nums[0]!;
  let fast = nums[nums[0]!]!;
  while (slow !== fast) {
    slow = nums[slow]!;
    fast = nums[nums[fast]!]!;
  }
  slow = 0;
  while (slow !== fast) {
    slow = nums[slow]!;
    fast = nums[fast]!;
  }
  return slow;
}

// Use the array itself as the counter: for each value v, add n to slot v - 1.
// Slot i then holds original + count(i + 1) * n, so a count of 2 means the slot is > 2n.
// The original value is recovered with ((x - 1) % n) + 1, which also restores the array.
export function findAllDuplicates(nums: number[]): number[] {
  const n = nums.length;
  for (let i = 0; i < n; i++) {
    const v = ((nums[i]! - 1) % n) + 1;
    nums[v - 1]! += n;
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    if (nums[i]! > 2 * n) out.push(i + 1);
    nums[i] = ((nums[i]! - 1) % n) + 1; // restore
  }
  return out;
}
