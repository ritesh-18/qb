/**
 * pi[i] = length of the longest proper prefix of s[0..i] that is also a suffix of s[0..i].
 * Runs in O(n): `k` only grows by one per step, so the inner while loop runs at most n times in total.
 */
export function prefixFunction(s: string): number[] {
  const pi = new Array<number>(s.length).fill(0);
  let k = 0;
  for (let i = 1; i < s.length; i++) {
    while (k > 0 && s[i] !== s[k]) k = pi[k - 1]!;
    if (s[i] === s[k]) k++;
    pi[i] = k;
  }
  return pi;
}

export function findAll(text: string, pattern: string): number[] {
  const m = pattern.length;
  const out: number[] = [];
  if (m === 0 || m > text.length) return out;
  const pi = prefixFunction(pattern);
  let k = 0; // characters of the pattern matched so far
  for (let i = 0; i < text.length; i++) {
    while (k > 0 && text[i] !== pattern[k]) k = pi[k - 1]!;
    if (text[i] === pattern[k]) k++;
    if (k === m) {
      out.push(i - m + 1);
      k = pi[k - 1]!; // keep going: matches may overlap
    }
  }
  return out;
}

// L3
export class StreamMatcher {
  private readonly pattern: string;
  private readonly pi: number[];
  private k = 0;
  private matches = 0;

  constructor(pattern: string) {
    if (pattern.length === 0) throw new RangeError('pattern must not be empty');
    this.pattern = pattern;
    this.pi = prefixFunction(pattern);
  }

  push(ch: string): boolean {
    if (ch.length !== 1) throw new RangeError('push takes exactly one character');
    const p = this.pattern;
    while (this.k > 0 && ch !== p[this.k]) this.k = this.pi[this.k - 1]!;
    if (ch === p[this.k]) this.k++;
    if (this.k === p.length) {
      this.matches++;
      this.k = this.pi[this.k - 1]!;
      return true;
    }
    return false;
  }

  get count(): number {
    return this.matches;
  }

  reset(): void {
    this.k = 0;
    this.matches = 0;
  }
}
