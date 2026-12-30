function validate(nums: number[]): void {
  for (const x of nums) {
    if (!Number.isInteger(x) || x < 0) throw new RangeError('balloon values must be non-negative integers');
  }
}

// best[l*N+r] = max coins from bursting every balloon strictly between l and r (padded indices),
// while l and r themselves are still there. last[l*N+r] = the balloon burst LAST in that range.
function solve(nums: number[]): { best: Float64Array; last: Int32Array; N: number } {
  validate(nums);
  const v = [1, ...nums, 1];
  const N = v.length;
  const best = new Float64Array(N * N);
  const last = new Int32Array(N * N).fill(-1);
  for (let gap = 2; gap < N; gap++) {
    for (let l = 0; l + gap < N; l++) {
      const r = l + gap;
      const edge = v[l]! * v[r]!;
      let top = -1;
      let arg = -1;
      for (let k = l + 1; k < r; k++) {
        // k is the last balloon in (l, r), so its neighbours at that moment are l and r.
        const total = best[l * N + k]! + best[k * N + r]! + edge * v[k]!;
        if (total > top) {
          top = total;
          arg = k;
        }
      }
      best[l * N + r] = top;
      last[l * N + r] = arg;
    }
  }
  return { best, last, N };
}

// L1 + L2
export function maxCoins(nums: number[]): number {
  const { best, N } = solve(nums);
  return best[0 * N + (N - 1)]!;
}

// L3: indices into nums, in the order to burst them.
export function burstOrder(nums: number[]): number[] {
  const { last, N } = solve(nums);
  const order: number[] = [];
  // Iterative post-order: burst the left part, then the right part, then the chosen last balloon.
  const stack: Array<[l: number, r: number, emit: boolean]> = [[0, N - 1, false]];
  while (stack.length > 0) {
    const [l, r, emit] = stack.pop()!;
    if (r - l < 2) continue;
    const k = last[l * N + r]!;
    if (emit) {
      order.push(k - 1); // padded index → original index
      continue;
    }
    stack.push([l, r, true]); // runs after both halves
    stack.push([k, r, false]);
    stack.push([l, k, false]); // popped first
  }
  return order;
}
