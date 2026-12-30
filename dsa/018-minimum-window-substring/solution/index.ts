// L1 + L2: need[c] = how many more copies of c the window still needs (negative = spare).
// `missing` = total copies still needed. The window covers t when missing === 0.
export function minWindow(s: string, t: string): string {
  if (t.length === 0 || t.length > s.length) return '';
  const need = new Int32Array(65536);
  for (let i = 0; i < t.length; i++) need[t.charCodeAt(i)]!++;
  let missing = t.length;
  let left = 0;
  let bestStart = 0;
  let bestLen = Infinity;
  for (let right = 0; right < s.length; right++) {
    const c = s.charCodeAt(right);
    if (need[c]! > 0) missing--;
    need[c]!--;
    if (missing > 0) continue;
    // Shrink: drop characters the window has spare copies of.
    while (need[s.charCodeAt(left)]! < 0) {
      need[s.charCodeAt(left)]!++;
      left++;
    }
    const len = right - left + 1;
    if (len < bestLen) {
      bestLen = len;
      bestStart = left;
    }
    // Give up the leftmost required character and look for the next window.
    need[s.charCodeAt(left)]!++;
    missing++;
    left++;
  }
  return bestLen === Infinity ? '' : s.slice(bestStart, bestStart + bestLen);
}

// L3: scan forward until t is matched as a subsequence (this fixes the end),
// then scan backward from the end to find the latest possible start.
// Restart from start + 1. Each round is O(window), total O(|s| * |t|).
export function minWindowSubsequence(s: string, t: string): string {
  const n = s.length;
  const m = t.length;
  if (m === 0) return '';
  let bestStart = -1;
  let bestLen = Infinity;
  let i = 0;
  while (i < n) {
    let j = 0;
    while (i < n) {
      if (s.charCodeAt(i) === t.charCodeAt(j)) {
        j++;
        if (j === m) break;
      }
      i++;
    }
    if (j < m) break; // no more matches to the right
    const end = i;
    j = m - 1;
    while (i >= 0) {
      if (s.charCodeAt(i) === t.charCodeAt(j)) {
        j--;
        if (j < 0) break;
      }
      i--;
    }
    const start = i;
    if (end - start + 1 < bestLen) {
      bestLen = end - start + 1;
      bestStart = start;
    }
    i = start + 1;
  }
  return bestStart === -1 ? '' : s.slice(bestStart, bestStart + bestLen);
}
