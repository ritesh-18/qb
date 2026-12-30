// Reference solution for 087 · Palindrome Partitioning.

/** isPal[i][j] is true when s[i..j] (inclusive) reads the same both ways. O(n²). */
function palindromeTable(s: string): boolean[][] {
  const n = s.length;
  const isPal = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i; j < n; j++) {
      isPal[i]![j] = s[i] === s[j] && (j - i < 2 || isPal[i + 1]![j - 1]!);
    }
  }
  return isPal;
}

export function partition(s: string): string[][] {
  const isPal = palindromeTable(s);
  const out: string[][] = [];
  const parts: string[] = [];
  const go = (start: number): void => {
    if (start === s.length) {
      out.push([...parts]);
      return;
    }
    // Shortest first piece first: this fixes the output order.
    for (let end = start; end < s.length; end++) {
      if (!isPal[start]![end]) continue;
      parts.push(s.slice(start, end + 1));
      go(end + 1);
      parts.pop();
    }
  };
  go(0);
  return out;
}

export function minCut(s: string): number {
  const n = s.length;
  if (n === 0) return 0;
  // cuts[i] = fewest cuts for the prefix of length i. cuts[0] = -1 so a whole-prefix palindrome costs 0.
  const cuts = new Int32Array(n + 1);
  for (let i = 0; i <= n; i++) cuts[i] = i - 1;
  // Expand around every centre. Each palindrome s[l..r] offers cuts[r+1] = cuts[l] + 1.
  for (let center = 0; center < n; center++) {
    for (const [startL, startR] of [
      [center, center],
      [center, center + 1],
    ] as const) {
      let l = startL;
      let r = startR;
      while (l >= 0 && r < n && s.charCodeAt(l) === s.charCodeAt(r)) {
        const candidate = cuts[l]! + 1;
        if (candidate < cuts[r + 1]!) cuts[r + 1] = candidate;
        l--;
        r++;
      }
    }
  }
  return cuts[n]!;
}

export function minChangesKPalindromes(s: string, k: number): number {
  const n = s.length;
  if (!Number.isInteger(k) || k < 1 || k > n) {
    throw new RangeError(`k must be an integer between 1 and ${n}`);
  }
  // cost[i][j] = changes needed to make s[i..j] a palindrome.
  const cost = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let len = 2; len <= n; len++) {
    for (let i = 0; i + len - 1 < n; i++) {
      const j = i + len - 1;
      cost[i]![j] = (s[i] === s[j] ? 0 : 1) + (len > 2 ? cost[i + 1]![j - 1]! : 0);
    }
  }
  // dp[j] = best cost to split the prefix of length j into p parts (rolling over p).
  let dp = new Array<number>(n + 1).fill(Infinity);
  for (let j = 1; j <= n; j++) dp[j] = cost[0]![j - 1]!;
  for (let p = 2; p <= k; p++) {
    const next = new Array<number>(n + 1).fill(Infinity);
    for (let j = p; j <= n; j++) {
      for (let i = p - 1; i < j; i++) {
        const v = dp[i]! + cost[i]![j - 1]!;
        if (v < next[j]!) next[j] = v;
      }
    }
    dp = next;
  }
  return dp[n]!;
}
