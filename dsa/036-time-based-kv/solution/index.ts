export interface Version {
  timestamp: number;
  value: string;
}

/** First index i with versions[i].timestamp > t (the "upper bound"). */
function upperBound(versions: Version[], t: number): number {
  let lo = 0;
  let hi = versions.length;
  while (lo < hi) {
    const mid = lo + ((hi - lo) >> 1);
    if (versions[mid]!.timestamp <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** First index i with versions[i].timestamp >= t (the "lower bound"). */
function lowerBound(versions: Version[], t: number): number {
  let lo = 0;
  let hi = versions.length;
  while (lo < hi) {
    const mid = lo + ((hi - lo) >> 1);
    if (versions[mid]!.timestamp < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export class TimeMap {
  // Each key keeps its versions sorted by timestamp.
  private readonly data = new Map<string, Version[]>();

  set(key: string, value: string, timestamp: number): void {
    let versions = this.data.get(key);
    if (!versions) {
      versions = [];
      this.data.set(key, versions);
    }
    const last = versions[versions.length - 1];
    // Fast path: the normal, in-order case is an O(1) append.
    if (!last || last.timestamp < timestamp) {
      versions.push({ timestamp, value });
      return;
    }
    const i = lowerBound(versions, timestamp);
    if (versions[i]?.timestamp === timestamp) versions[i] = { timestamp, value }; // overwrite
    else versions.splice(i, 0, { timestamp, value }); // late arrival: O(n) shift
  }

  get(key: string, timestamp: number): string {
    const versions = this.data.get(key);
    if (!versions) return '';
    const i = upperBound(versions, timestamp) - 1; // last version with timestamp <= t
    return i >= 0 ? versions[i]!.value : '';
  }

  history(key: string, from: number, to: number): Version[] {
    if (from > to) throw new RangeError('from must be <= to');
    const versions = this.data.get(key);
    if (!versions) return [];
    return versions.slice(lowerBound(versions, from), upperBound(versions, to)).map((v) => ({ ...v }));
  }
}
