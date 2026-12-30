function checkK(k: number): void {
  if (!Number.isInteger(k) || k < 1) throw new RangeError(`k must be a positive integer, got ${k}`);
}

function countAll<T>(items: Iterable<T>): Map<T, number> {
  const counts = new Map<T, number>();
  for (const x of items) counts.set(x, (counts.get(x) ?? 0) + 1);
  return counts;
}

/**
 * Bucket sort: bucket[f] holds the values seen exactly f times.
 * Walk from the highest frequency down; sort only inside the buckets we actually use.
 */
function topKByBuckets<T>(counts: Map<T, number>, k: number, cmp: (a: T, b: T) => number): T[] {
  let maxFreq = 0;
  for (const c of counts.values()) if (c > maxFreq) maxFreq = c;
  const buckets: T[][] = Array.from({ length: maxFreq + 1 }, () => []);
  for (const [x, c] of counts) buckets[c]!.push(x);

  const out: T[] = [];
  for (let f = maxFreq; f >= 1 && out.length < k; f--) {
    const b = buckets[f]!;
    if (b.length === 0) continue;
    b.sort(cmp);
    for (const x of b) {
      out.push(x);
      if (out.length === k) break;
    }
  }
  return out;
}

export function topKFrequent(nums: number[], k: number): number[] {
  checkK(k);
  return topKByBuckets(countAll(nums), k, (a, b) => a - b);
}

const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function topKFrequentWords(words: string[], k: number): string[] {
  checkK(k);
  return topKByBuckets(countAll(words), k, byString);
}

/** add/remove/count are O(1). top(k) is O(d) using buckets; see SOLUTION.md for O(k) designs. */
export class FrequencyTracker {
  private counts = new Map<string, number>();

  add(item: string): void {
    this.counts.set(item, (this.counts.get(item) ?? 0) + 1);
  }

  remove(item: string): boolean {
    const c = this.counts.get(item);
    if (!c) return false;
    if (c === 1) this.counts.delete(item);
    else this.counts.set(item, c - 1);
    return true;
  }

  count(item: string): number {
    return this.counts.get(item) ?? 0;
  }

  top(k: number): string[] {
    checkK(k);
    return topKByBuckets(this.counts, k, byString);
  }
}
