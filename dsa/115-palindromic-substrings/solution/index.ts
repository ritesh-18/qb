// Reference solution for 115 · Palindromic Substrings.

// L1 + L2: every palindrome is found exactly once by expanding from its centre.
export function countSubstrings(s: string): number {
  let count = 0;
  const n = s.length;
  for (let c = 0; c < 2 * n - 1; c++) {
    // c even: centre on character c/2. c odd: centre between (c-1)/2 and (c+1)/2.
    let lo = c >> 1;
    let hi = lo + (c & 1);
    while (lo >= 0 && hi < n && s.charCodeAt(lo) === s.charCodeAt(hi)) {
      count++;
      lo--;
      hi++;
    }
  }
  return count;
}

// L3: fewest cuts so every piece is a palindrome.
// pieces[i] = fewest palindromes that make up s[0..i-1]. Answer = pieces[n] - 1.
export function minPalindromeCuts(s: string): number {
  const n = s.length;
  if (n === 0) return 0;
  const pieces = new Int32Array(n + 1);
  for (let i = 1; i <= n; i++) pieces[i] = i; // worst case: every character on its own
  // Visit centres left to right. Any palindrome ending at l-1 has a centre before
  // any palindrome starting at l, so pieces[l] is final by the time we read it.
  for (let c = 0; c < 2 * n - 1; c++) {
    let lo = c >> 1;
    let hi = lo + (c & 1);
    while (lo >= 0 && hi < n && s.charCodeAt(lo) === s.charCodeAt(hi)) {
      const candidate = pieces[lo]! + 1;
      if (candidate < pieces[hi + 1]!) pieces[hi + 1] = candidate;
      lo--;
      hi++;
    }
  }
  return pieces[n]! - 1;
}
