// Reference solution for 120 · Longest Increasing Subsequence.

// First index in tails[0..len) whose value is >= x (binary search, "lower bound").
function lowerBound(tails: Float64Array, len: number, x: number): number {
  let lo = 0;
  let hi = len;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (tails[mid]! < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// L1 + L2: patience sorting. tails[k] = smallest possible last value of an
// increasing subsequence of length k + 1 seen so far.
export function lengthOfLIS(nums: number[]): number {
  const tails = new Float64Array(nums.length);
  let len = 0;
  for (const x of nums) {
    const k = lowerBound(tails, len, x);
    tails[k] = x;
    if (k === len) len++;
  }
  return len;
}

// L3: same scan, but store indices, and a parent link for each element.
export function longestIncreasingSubsequence(nums: number[]): number[] {
  const n = nums.length;
  const tailIdx = new Int32Array(n); // index into nums of the tail for each length
  const tailVal = new Float64Array(n);
  const parent = new Int32Array(n).fill(-1);
  let len = 0;
  for (let i = 0; i < n; i++) {
    const x = nums[i]!;
    const k = lowerBound(tailVal, len, x);
    if (k > 0) parent[i] = tailIdx[k - 1]!;
    tailIdx[k] = i;
    tailVal[k] = x;
    if (k === len) len++;
  }
  const out = new Array<number>(len);
  let cur = len > 0 ? tailIdx[len - 1]! : -1;
  for (let k = len - 1; k >= 0; k--) {
    out[k] = nums[cur]!;
    cur = parent[cur]!;
  }
  return out;
}

// L3: how many longest increasing subsequences (by index positions). O(n^2).
export function countLIS(nums: number[]): number {
  const n = nums.length;
  if (n === 0) return 0;
  const len = new Int32Array(n).fill(1); // LIS length ending at i
  const cnt = new Float64Array(n).fill(1); // number of such subsequences
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < i; j++) {
      if (nums[j]! < nums[i]!) {
        if (len[j]! + 1 > len[i]!) {
          len[i] = len[j]! + 1;
          cnt[i] = cnt[j]!;
        } else if (len[j]! + 1 === len[i]!) {
          cnt[i] = cnt[i]! + cnt[j]!;
        }
      }
    }
  }
  let best = 0;
  for (let i = 0; i < n; i++) if (len[i]! > best) best = len[i]!;
  let total = 0;
  for (let i = 0; i < n; i++) if (len[i] === best) total += cnt[i]!;
  return total;
}
