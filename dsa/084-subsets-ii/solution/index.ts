// Reference solution for 084 · Subsets II (with duplicates).

// L1 + L2: every distinct subset. Sorting puts equal values next to each other.
// At one depth of the recursion (one loop), we pick each VALUE at most once: picking the
// second copy of a value as the next element would repeat what the first copy already did.
// The work is proportional to the number of distinct subsets, not 2^n.
export function subsetsWithDup(nums: number[]): number[][] {
  const sorted = [...nums].sort((a, b) => a - b);
  const out: number[][] = [];
  const cur: number[] = [];
  const go = (start: number): void => {
    out.push([...cur]);
    for (let i = start; i < sorted.length; i++) {
      if (i > start && sorted[i] === sorted[i - 1]) continue; // same value, same depth: skip
      cur.push(sorted[i]!);
      go(i + 1);
      cur.pop();
    }
  };
  go(0);
  return out;
}

// L3: distinct subsets of exactly k elements.
export function subsetsWithDupOfSize(nums: number[], k: number): number[][] {
  if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
  const sorted = [...nums].sort((a, b) => a - b);
  const n = sorted.length;
  const out: number[][] = [];
  const cur: number[] = [];
  const go = (start: number): void => {
    if (cur.length === k) {
      out.push([...cur]);
      return;
    }
    for (let i = start; i < n; i++) {
      if (n - i < k - cur.length) break; // not enough elements left to reach size k
      if (i > start && sorted[i] === sorted[i - 1]) continue;
      cur.push(sorted[i]!);
      go(i + 1);
      cur.pop();
    }
  };
  if (k <= n) go(0);
  return out;
}
