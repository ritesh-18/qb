function isAlnum(c: number): boolean {
  return (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
}

function toLower(c: number): number {
  return c >= 65 && c <= 90 ? c + 32 : c;
}

// L1: two pointers that skip anything that isn't an ASCII letter or digit.
export function isPalindrome(s: string): boolean {
  let i = 0;
  let j = s.length - 1;
  while (i < j) {
    const a = s.charCodeAt(i);
    const b = s.charCodeAt(j);
    if (!isAlnum(a)) { i++; continue; }
    if (!isAlnum(b)) { j--; continue; }
    if (toLower(a) !== toLower(b)) return false;
    i++;
    j--;
  }
  return true;
}

function isPalindromeRange(s: string, i: number, j: number): boolean {
  while (i < j) {
    if (s.charCodeAt(i) !== s.charCodeAt(j)) return false;
    i++;
    j--;
  }
  return true;
}

// L2: walk inwards until the first mismatch, then try skipping either side once.
export function validPalindromeWithOneDeletion(s: string): boolean {
  let i = 0;
  let j = s.length - 1;
  while (i < j) {
    if (s.charCodeAt(i) !== s.charCodeAt(j)) {
      return isPalindromeRange(s, i + 1, j) || isPalindromeRange(s, i, j - 1);
    }
    i++;
    j--;
  }
  return true;
}

// L3: deletions needed = n - (longest palindromic subsequence).
// dp[j] holds LPS(s[i..j]) for the current i; rows are rolled into one array.
export function minDeletionsToPalindrome(s: string): number {
  const n = s.length;
  if (n === 0) return 0;
  const dp = new Int32Array(n);
  for (let i = n - 1; i >= 0; i--) {
    dp[i] = 1;
    let diag = 0; // LPS(s[i+1..j-1]) from the previous row
    for (let j = i + 1; j < n; j++) {
      const old = dp[j]!; // LPS(s[i+1..j])
      dp[j] = s.charCodeAt(i) === s.charCodeAt(j) ? diag + 2 : Math.max(old, dp[j - 1]!);
      diag = old;
    }
  }
  return n - dp[n - 1]!;
}

export function isKPalindrome(s: string, k: number): boolean {
  if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
  return minDeletionsToPalindrome(s) <= k;
}
