// Reference solution for 114 · Longest Palindromic Substring.

// L1 + L2: expand around each of the 2n - 1 centres. O(n^2) time, O(1) extra space.
export function longestPalindrome(s: string): string {
  let bestStart = 0;
  let bestLen = s.length > 0 ? 1 : 0;

  const expand = (lo: number, hi: number): void => {
    while (lo >= 0 && hi < s.length && s.charCodeAt(lo) === s.charCodeAt(hi)) {
      lo--;
      hi++;
    }
    const len = hi - lo - 1; // the loop stopped one step past each end
    // Strict '>' keeps the leftmost answer, because centres are visited left to right.
    if (len > bestLen) {
      bestLen = len;
      bestStart = lo + 1;
    }
  };

  for (let i = 0; i < s.length; i++) {
    expand(i, i); // odd length, centre on a character
    expand(i, i + 1); // even length, centre between two characters
  }
  return s.slice(bestStart, bestStart + bestLen);
}

// L3: longest palindromic subsequence (characters need not be contiguous).
// dp[i][j] = length of the longest palindromic subsequence of s[i..j].
export function longestPalindromicSubsequence(s: string): string {
  const n = s.length;
  if (n === 0) return '';
  const dp = new Int32Array(n * n);
  for (let i = n - 1; i >= 0; i--) {
    dp[i * n + i] = 1;
    for (let j = i + 1; j < n; j++) {
      if (s.charCodeAt(i) === s.charCodeAt(j)) {
        dp[i * n + j] = (i + 1 <= j - 1 ? dp[(i + 1) * n + (j - 1)]! : 0) + 2;
      } else {
        dp[i * n + j] = Math.max(dp[(i + 1) * n + j]!, dp[i * n + (j - 1)]!);
      }
    }
  }
  // Walk the table from the outside in, collecting the left half.
  let left = '';
  let middle = '';
  let i = 0;
  let j = n - 1;
  while (i <= j) {
    if (i === j) {
      middle = s[i]!;
      break;
    }
    if (s[i] === s[j]) {
      left += s[i];
      i++;
      j--;
    } else if (dp[(i + 1) * n + j]! >= dp[i * n + (j - 1)]!) {
      i++;
    } else {
      j--;
    }
  }
  return left + middle + [...left].reverse().join('');
}
