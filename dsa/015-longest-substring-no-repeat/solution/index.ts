// Returns [start, length] of the leftmost longest window with no repeats.
// lastSeen[c] is the last index where code unit c appeared (-1 if never).
function longestUniqueWindow(s: string): [number, number] {
  const lastSeen = new Int32Array(65536).fill(-1);
  let left = 0;
  let bestStart = 0;
  let bestLen = 0;
  for (let right = 0; right < s.length; right++) {
    const c = s.charCodeAt(right);
    // Jump left past the previous copy, but never move it backwards.
    if (lastSeen[c]! >= left) left = lastSeen[c]! + 1;
    lastSeen[c] = right;
    const len = right - left + 1;
    if (len > bestLen) {
      bestLen = len;
      bestStart = left;
    }
  }
  return [bestStart, bestLen];
}

// L1 + L2
export function lengthOfLongestSubstring(s: string): number {
  return longestUniqueWindow(s)[1];
}

// L2
export function longestUniqueSubstring(s: string): string {
  const [start, len] = longestUniqueWindow(s);
  return s.slice(start, start + len);
}

// L3: shrink from the left while the window has more than k distinct characters.
export function longestWithAtMostKDistinct(s: string, k: number): number {
  if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
  if (k === 0) return 0;
  const count = new Map<number, number>();
  let left = 0;
  let best = 0;
  for (let right = 0; right < s.length; right++) {
    const c = s.charCodeAt(right);
    count.set(c, (count.get(c) ?? 0) + 1);
    while (count.size > k) {
      const d = s.charCodeAt(left);
      const n = count.get(d)! - 1;
      if (n === 0) count.delete(d);
      else count.set(d, n);
      left++;
    }
    best = Math.max(best, right - left + 1);
  }
  return best;
}
