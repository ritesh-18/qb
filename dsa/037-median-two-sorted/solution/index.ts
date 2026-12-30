export function findMedianSortedArrays(a: number[], b: number[]): number {
  if (a.length > b.length) return findMedianSortedArrays(b, a); // search the shorter array
  const m = a.length;
  const n = b.length;
  if (m + n === 0) throw new RangeError('both arrays are empty');

  const half = Math.floor((m + n + 1) / 2); // size of the left half (gets the extra one if odd)
  let lo = 0;
  let hi = m;
  while (lo <= hi) {
    const i = lo + ((hi - lo) >> 1); // take i from a ...
    const j = half - i; // ... and j from b
    const aLeft = i > 0 ? a[i - 1]! : -Infinity;
    const aRight = i < m ? a[i]! : Infinity;
    const bLeft = j > 0 ? b[j - 1]! : -Infinity;
    const bRight = j < n ? b[j]! : Infinity;

    if (aLeft <= bRight && bLeft <= aRight) {
      // Valid split: every value on the left is <= every value on the right.
      const leftMax = Math.max(aLeft, bLeft);
      if ((m + n) % 2 === 1) return leftMax;
      return (leftMax + Math.min(aRight, bRight)) / 2;
    }
    if (aLeft > bRight) hi = i - 1; // took too many from a
    else lo = i + 1; // took too few from a
  }
  throw new Error('unreachable: inputs must be sorted');
}

export function kthOfTwoSorted(a: number[], b: number[], k: number): number {
  if (a.length > b.length) return kthOfTwoSorted(b, a, k);
  const m = a.length;
  const n = b.length;
  if (!Number.isInteger(k) || k < 1 || k > m + n) throw new RangeError(`k must be in 1..${m + n}`);

  // Take i from a and k - i from b. i can't be more than m or k, and k - i can't be more than n.
  let lo = Math.max(0, k - n);
  let hi = Math.min(k, m);
  while (lo <= hi) {
    const i = lo + ((hi - lo) >> 1);
    const j = k - i;
    const aLeft = i > 0 ? a[i - 1]! : -Infinity;
    const aRight = i < m ? a[i]! : Infinity;
    const bLeft = j > 0 ? b[j - 1]! : -Infinity;
    const bRight = j < n ? b[j]! : Infinity;
    if (aLeft <= bRight && bLeft <= aRight) return Math.max(aLeft, bLeft);
    if (aLeft > bRight) hi = i - 1;
    else lo = i + 1;
  }
  throw new Error('unreachable: inputs must be sorted');
}
