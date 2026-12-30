// Slides a window of size |p| over s and calls onMatch(start) for every anagram.
// diff[c] = (count of c in p) - (count of c in the window).
// `wrong` = how many characters have diff != 0. The window matches when wrong === 0.
function scanAnagrams(s: string, p: string, onMatch: (start: number) => boolean | void): void {
  const m = p.length;
  const n = s.length;
  if (m > n) return;
  const diff = new Int32Array(65536);
  let wrong = 0;

  const bump = (c: number, delta: number) => {
    const before = diff[c]!;
    const after = before + delta;
    diff[c] = after;
    if (before === 0) wrong++;
    else if (after === 0) wrong--;
  };

  for (let i = 0; i < m; i++) {
    bump(p.charCodeAt(i), 1);
    bump(s.charCodeAt(i), -1);
  }
  if (wrong === 0 && onMatch(0) === true) return;
  for (let right = m; right < n; right++) {
    bump(s.charCodeAt(right), -1); // enters the window
    bump(s.charCodeAt(right - m), 1); // leaves the window
    if (wrong === 0 && onMatch(right - m + 1) === true) return;
  }
}

// L1 + L2
export function checkInclusion(s1: string, s2: string): boolean {
  let found = false;
  scanAnagrams(s2, s1, () => {
    found = true;
    return true; // stop at the first match
  });
  return found;
}

// L3
export function findAnagrams(s: string, p: string): number[] {
  const result: number[] = [];
  if (p.length === 0) {
    for (let i = 0; i <= s.length; i++) result.push(i);
    return result;
  }
  scanAnagrams(s, p, (start) => {
    result.push(start);
  });
  return result;
}
