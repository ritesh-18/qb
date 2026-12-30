export const MOD = 1_000_000_007;

// L1: exact counts. ways[j] = number of ways to form t[0..j) from the part of s seen so far.
export function numDistinct(s: string, t: string): number {
  const n = t.length;
  const ways = new Array<number>(n + 1).fill(0);
  ways[0] = 1;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    // Right to left, so ways[j - 1] is still the value from before this character.
    for (let j = Math.min(n, i + 1); j >= 1; j--) {
      if (t[j - 1] === ch) ways[j] = ways[j]! + ways[j - 1]!;
    }
  }
  return ways[n]!;
}

// L2: modulo MOD, O(|t|) memory.
export function numDistinctMod(s: string, t: string): number {
  const n = t.length;
  const ways = new Int32Array(n + 1);
  ways[0] = 1;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    for (let j = Math.min(n, i + 1); j >= 1; j--) {
      if (t.charCodeAt(j - 1) === code) {
        const v = ways[j]! + ways[j - 1]!;
        ways[j] = v >= MOD ? v - MOD : v;
      }
    }
  }
  return ways[n]!;
}

// L3: the same count, but s arrives in chunks.
export class SubsequenceCounter {
  private readonly ways: Int32Array;
  // For each character, the positions j (1-based) where t[j - 1] is that character, largest first.
  private readonly positions = new Map<string, number[]>();

  constructor(private readonly t: string) {
    this.ways = new Int32Array(t.length + 1);
    this.ways[0] = 1;
    for (let j = t.length; j >= 1; j--) {
      const ch = t[j - 1]!;
      let list = this.positions.get(ch);
      if (!list) this.positions.set(ch, (list = []));
      list.push(j);
    }
  }

  push(chunk: string): void {
    const ways = this.ways;
    for (let i = 0; i < chunk.length; i++) {
      const list = this.positions.get(chunk[i]!);
      if (!list) continue; // a character not in t changes nothing
      for (const j of list) {
        const v = ways[j]! + ways[j - 1]!;
        ways[j] = v >= MOD ? v - MOD : v;
      }
    }
  }

  count(): number {
    return this.ways[this.t.length]!;
  }
}

// L3: number of different non-empty subsequences of s, modulo MOD.
export function countDistinctSubsequences(s: string): number {
  // total = number of distinct subsequences so far, including the empty one.
  // Appending ch doubles them, minus those that already ended in ch (counted at ch's last visit).
  let total = 1;
  const lastContribution = new Map<string, number>();
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    const added = (total - (lastContribution.get(ch) ?? 0) + MOD) % MOD;
    lastContribution.set(ch, ((lastContribution.get(ch) ?? 0) + added) % MOD);
    total = (total + added) % MOD;
  }
  return (total - 1 + MOD) % MOD;
}
