const A = 65;

function checkK(k: number): void {
  if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
}

// L1 + L2: the window [left, right] is fine while (length - maxFreq) <= k.
// maxFreq is never decreased. The window then never shrinks, it only slides,
// and it can only grow when a letter reaches a new highest count.
export function characterReplacement(s: string, k: number): number {
  checkK(k);
  const count = new Int32Array(26);
  let left = 0;
  let maxFreq = 0;
  for (let right = 0; right < s.length; right++) {
    const c = s.charCodeAt(right) - A;
    count[c]!++;
    if (count[c]! > maxFreq) maxFreq = count[c]!;
    if (right - left + 1 - maxFreq > k) {
      count[s.charCodeAt(left) - A]!--;
      left++;
    }
  }
  return s.length - left; // the final window size is the best size ever reached
}

export interface ReplacementWindow {
  start: number;
  length: number;
  letter: string;
}

// L3: one exact window per target letter (26 passes), keeping the leftmost longest.
export function characterReplacementWindow(s: string, k: number): ReplacementWindow | null {
  checkK(k);
  if (s.length === 0) return null;
  let bestLen = 0;
  let bestStart = 0;
  for (let t = 0; t < 26; t++) {
    let left = 0;
    let others = 0; // characters in the window that are not the target letter
    for (let right = 0; right < s.length; right++) {
      if (s.charCodeAt(right) - A !== t) others++;
      while (others > k) {
        if (s.charCodeAt(left) - A !== t) others--;
        left++;
      }
      const len = right - left + 1;
      if (len > bestLen || (len === bestLen && left < bestStart)) {
        bestLen = len;
        bestStart = left;
      }
    }
  }
  // The most frequent letter in the window needs the fewest replacements.
  const count = new Int32Array(26);
  for (let i = bestStart; i < bestStart + bestLen; i++) count[s.charCodeAt(i) - A]!++;
  let letter = 0;
  for (let t = 1; t < 26; t++) if (count[t]! > count[letter]!) letter = t;
  return { start: bestStart, length: bestLen, letter: String.fromCharCode(A + letter) };
}
