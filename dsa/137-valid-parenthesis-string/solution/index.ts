function validate(s: string): void {
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c !== '(' && c !== ')' && c !== '*') {
      throw new RangeError(`unexpected character ${JSON.stringify(c)} at index ${i}`);
    }
  }
}

// L1/L2: track the range [lo, hi] of possible open-bracket counts.
// '(' raises both, ')' lowers both, '*' could do either (or nothing), so it widens the range.
export function checkValidString(s: string): boolean {
  validate(s);
  let lo = 0;
  let hi = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(') {
      lo++;
      hi++;
    } else if (c === ')') {
      lo--;
      hi--;
    } else {
      lo--;
      hi++;
    }
    if (hi < 0) return false; // too many ')' even if every '*' is '('
    if (lo < 0) lo = 0; // a count below zero is never a real option
  }
  return lo === 0;
}

// L3: two stacks of indices. Match each ')' with an unmatched '(' if possible,
// otherwise with a '*' before it. At the end, match leftover '(' with a later '*'.
export function resolveStars(s: string): string | null {
  validate(s);
  const out = s.split('');
  const opens: number[] = [];
  const stars: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(') opens.push(i);
    else if (c === '*') stars.push(i);
    else if (opens.length > 0) opens.pop();
    else if (stars.length > 0) out[stars.pop()!] = '(';
    else return null;
  }
  // Each leftover '(' needs a '*' to its right to act as ')'.
  while (opens.length > 0) {
    const open = opens.pop()!;
    const star = stars.pop();
    if (star === undefined || star < open) return null;
    out[star] = ')';
  }
  // Any '*' that wasn't used becomes nothing.
  for (let i = 0; i < out.length; i++) if (out[i] === '*') out[i] = '_';
  return out.join('');
}
