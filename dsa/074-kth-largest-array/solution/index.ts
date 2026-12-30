// Reference solution for 074 · Kth Largest Element in an Array.

function checkInt(k: number, min: number, max: number): void {
  if (!Number.isInteger(k) || k < min || k > max) {
    throw new RangeError(`k must be an integer from ${min} to ${max}`);
  }
}

// Rearranges a[lo..hi] around a random pivot into three groups, largest first:
//   a[lo..gt-1] > pivot,  a[gt..lt] === pivot,  a[lt+1..hi] < pivot
// (Dutch national flag partition.) Returns [gt, lt].
function partition3(a: number[], lo: number, hi: number): [number, number] {
  const pivot = a[lo + Math.floor(Math.random() * (hi - lo + 1))]!;
  let gt = lo;
  let i = lo;
  let lt = hi;
  while (i <= lt) {
    const v = a[i]!;
    if (v > pivot) {
      a[i] = a[gt]!;
      a[gt] = v;
      gt++;
      i++;
    } else if (v < pivot) {
      a[i] = a[lt]!;
      a[lt] = v;
      lt--;
    } else {
      i++;
    }
  }
  return [gt, lt];
}

// After this, a[target] holds the value it would have if a were sorted largest first,
// everything before it is >= it, and everything after it is <= it.
function quickselect(a: number[], target: number): void {
  let lo = 0;
  let hi = a.length - 1;
  while (lo < hi) {
    const [gt, lt] = partition3(a, lo, hi);
    if (target < gt) hi = gt - 1;
    else if (target > lt) lo = lt + 1;
    else return; // target is inside the block of values equal to the pivot
  }
}

export function findKthLargest(nums: number[], k: number): number {
  checkInt(k, 1, nums.length);
  const a = [...nums];
  quickselect(a, k - 1);
  return a[k - 1]!;
}

export function kthLargestDistinct(nums: number[], k: number): number | undefined {
  checkInt(k, 1, Infinity);
  const distinct = [...new Set(nums)];
  if (distinct.length < k) return undefined;
  quickselect(distinct, k - 1);
  return distinct[k - 1];
}

export function kLargest(nums: number[], k: number): number[] {
  checkInt(k, 0, nums.length);
  if (k === 0) return [];
  const a = [...nums];
  quickselect(a, k - 1); // a[0..k-1] are now the k largest, in no particular order
  return a.slice(0, k).sort((x, y) => y - x);
}
