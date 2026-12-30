// L2: walk left to right, tracking the furthest index reachable so far.
// If we ever stand on an index beyond that, we got stuck.
export function furthestReach(nums: number[]): number {
  if (nums.length === 0) throw new RangeError('nums must not be empty');
  const last = nums.length - 1;
  let reach = 0;
  for (let i = 0; i <= reach && i <= last; i++) {
    reach = Math.max(reach, i + nums[i]!);
    if (reach >= last) return last;
  }
  return reach;
}

// L1: reaching the end is the same as the furthest reach being the last index.
export function canJump(nums: number[]): boolean {
  return furthestReach(nums) === nums.length - 1;
}

// L3: BFS over indices. Each index is visited at most once, which also breaks cycles.
export function canReachZero(arr: number[], start: number): boolean {
  if (!Number.isInteger(start) || start < 0 || start >= arr.length) {
    throw new RangeError('start must be an index inside the array');
  }
  const seen = new Uint8Array(arr.length);
  const queue: number[] = [start];
  seen[start] = 1;
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]!;
    const step = arr[i]!;
    if (step === 0) return true;
    for (const j of [i + step, i - step]) {
      if (j >= 0 && j < arr.length && !seen[j]) {
        seen[j] = 1;
        queue.push(j);
      }
    }
  }
  return false;
}
