function assertNonEmpty(nums: number[]): void {
  if (nums.length === 0) throw new RangeError('nums must not be empty');
}

// L1/L2: implicit BFS. [layerStart, layerEnd] is every index reachable in `jumps` jumps.
export function minJumps(nums: number[]): number {
  assertNonEmpty(nums);
  const last = nums.length - 1;
  let jumps = 0;
  let layerEnd = 0; // furthest index reachable with `jumps` jumps
  let furthest = 0; // furthest index reachable with `jumps + 1` jumps
  for (let i = 0; i < last; i++) {
    furthest = Math.max(furthest, i + nums[i]!);
    if (i === layerEnd) {
      // We've scanned the whole current layer. Take one more jump.
      if (furthest <= i) return -1; // the next layer is empty: stuck
      jumps++;
      layerEnd = furthest;
      if (layerEnd >= last) return jumps;
    }
  }
  return jumps; // only reached when last === 0
}

// L3: the same layers. Every index in the next layer can be reached from the
// index in this layer that produced `furthest`, so that index is its parent.
export function jumpPath(nums: number[]): number[] | null {
  assertNonEmpty(nums);
  const last = nums.length - 1;
  if (last === 0) return [0];
  // jumpFrom[k] = the index we jump from to enter layer k + 1
  const jumpFrom: number[] = [];
  let layerEnd = 0;
  let furthest = 0;
  let bestIndex = 0;
  for (let i = 0; i < last; i++) {
    if (i + nums[i]! > furthest) {
      furthest = i + nums[i]!;
      bestIndex = i;
    }
    if (i === layerEnd) {
      if (furthest <= i) return null;
      jumpFrom.push(bestIndex);
      layerEnd = furthest;
      if (layerEnd >= last) break;
    }
  }
  // The jump-from indices form a valid chain: each one lies inside the layer
  // entered by the previous one, and the last one reaches the end.
  return [...jumpFrom, last];
}
