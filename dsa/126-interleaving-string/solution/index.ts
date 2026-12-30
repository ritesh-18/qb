export const MOD = 1_000_000_007;

// L1 + L2: one boolean row over s2.
export function isInterleave(s1: string, s2: string, s3: string): boolean {
  const m = s1.length;
  const n = s2.length;
  if (m + n !== s3.length) return false;
  // dp[j] = can s1[0..i) and s2[0..j) interleave into s3[0..i+j)?
  const dp = new Uint8Array(n + 1);
  dp[0] = 1;
  for (let j = 1; j <= n; j++) dp[j] = dp[j - 1]! && s2[j - 1] === s3[j - 1] ? 1 : 0;
  for (let i = 1; i <= m; i++) {
    const c1 = s1[i - 1];
    dp[0] = dp[0]! && c1 === s3[i - 1] ? 1 : 0;
    for (let j = 1; j <= n; j++) {
      const c3 = s3[i + j - 1];
      // dp[j] still holds the row above (take from s1); dp[j-1] is this row (take from s2).
      dp[j] = (dp[j]! && c1 === c3) || (dp[j - 1]! && s2[j - 1] === c3) ? 1 : 0;
    }
  }
  return dp[n] === 1;
}

// L3: lexicographically smallest choice string, '1' before '2'.
export function interleaveMask(s1: string, s2: string, s3: string): string | null {
  const m = s1.length;
  const n = s2.length;
  if (m + n !== s3.length) return null;
  const w = n + 1;
  // ok[i*w+j] = can s1[i..] and s2[j..] interleave into s3[i+j..]?
  const ok = new Uint8Array((m + 1) * w);
  ok[m * w + n] = 1;
  for (let i = m; i >= 0; i--) {
    for (let j = n; j >= 0; j--) {
      if (i === m && j === n) continue;
      const c3 = s3[i + j];
      const via1 = i < m && s1[i] === c3 && ok[(i + 1) * w + j] === 1;
      const via2 = j < n && s2[j] === c3 && ok[i * w + j + 1] === 1;
      ok[i * w + j] = via1 || via2 ? 1 : 0;
    }
  }
  if (ok[0] !== 1) return null;

  // Walk forwards, preferring s1 whenever that still leads to a full solution.
  const out: string[] = [];
  let i = 0;
  let j = 0;
  while (i + j < m + n) {
    const c3 = s3[i + j];
    if (i < m && s1[i] === c3 && ok[(i + 1) * w + j] === 1) {
      out.push('1');
      i++;
    } else {
      out.push('2');
      j++;
    }
  }
  return out.join('');
}

// L3: number of different choice strings, modulo MOD.
export function countInterleavings(s1: string, s2: string, s3: string): number {
  const m = s1.length;
  const n = s2.length;
  if (m + n !== s3.length) return 0;
  const ways = new Int32Array(n + 1);
  ways[0] = 1;
  for (let j = 1; j <= n; j++) ways[j] = s2[j - 1] === s3[j - 1] ? ways[j - 1]! : 0;
  for (let i = 1; i <= m; i++) {
    const c1 = s1[i - 1];
    ways[0] = c1 === s3[i - 1] ? ways[0]! : 0;
    for (let j = 1; j <= n; j++) {
      const c3 = s3[i + j - 1];
      let v = c1 === c3 ? ways[j]! : 0;
      if (s2[j - 1] === c3) v += ways[j - 1]!;
      ways[j] = v >= MOD ? v - MOD : v;
    }
  }
  return ways[n]!;
}
