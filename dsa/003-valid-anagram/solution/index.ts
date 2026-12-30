const A = 97; // 'a'.charCodeAt(0)

export function isAnagram(s: string, t: string): boolean {
  if (s.length !== t.length) return false;
  const counts = new Int32Array(26);
  for (let i = 0; i < s.length; i++) {
    counts[s.charCodeAt(i) - A]!++;
    counts[t.charCodeAt(i) - A]!--;
  }
  return counts.every((c) => c === 0);
}

/**
 * Sliding window with a running count of how many letters differ.
 * `diff[c]` = (count of c in window) - (count of c in p). `mismatched` = letters where diff != 0.
 */
export function findAnagrams(s: string, p: string): number[] {
  const m = p.length;
  if (m === 0 || m > s.length) return [];
  const diff = new Int32Array(26);
  for (let i = 0; i < m; i++) diff[p.charCodeAt(i) - A]!--;

  let mismatched = diff.reduce((n, d) => n + (d !== 0 ? 1 : 0), 0);
  const bump = (c: number, delta: number) => {
    const before = diff[c]!;
    const after = before + delta;
    diff[c] = after;
    if (before === 0) mismatched++;
    else if (after === 0) mismatched--;
  };

  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    bump(s.charCodeAt(i) - A, +1);
    if (i >= m) bump(s.charCodeAt(i - m) - A, -1);
    if (i >= m - 1 && mismatched === 0) out.push(i - m + 1);
  }
  return out;
}

export function isAnagramUnicode(s: string, t: string): boolean {
  const counts = new Map<string, number>();
  // for...of iterates by code point, so a surrogate pair stays together
  for (const ch of s.normalize('NFC')) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  for (const ch of t.normalize('NFC')) {
    const c = counts.get(ch);
    if (!c) return false;
    if (c === 1) counts.delete(ch);
    else counts.set(ch, c - 1);
  }
  return counts.size === 0;
}
