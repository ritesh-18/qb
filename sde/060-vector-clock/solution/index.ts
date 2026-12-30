export type VClock = Record<string, number>;
export type Ordering = 'before' | 'after' | 'equal' | 'concurrent';

// ---------- L1 ----------

export function increment(clock: VClock, node: string): VClock {
  if (!node) throw new Error('node id is required');
  return { ...clock, [node]: (clock[node] ?? 0) + 1 };
}

export function merge(a: VClock, b: VClock): VClock {
  const out: VClock = { ...a };
  for (const [node, n] of Object.entries(b)) out[node] = Math.max(out[node] ?? 0, n);
  return out;
}

/** Where does `a` sit relative to `b`? Missing entries count as 0. */
export function compare(a: VClock, b: VClock): Ordering {
  let aSmaller = false;
  let aBigger = false;
  for (const node of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[node] ?? 0;
    const y = b[node] ?? 0;
    if (x < y) aSmaller = true;
    if (x > y) aBigger = true;
    if (aSmaller && aBigger) return 'concurrent';
  }
  if (aSmaller) return 'before';
  if (aBigger) return 'after';
  return 'equal';
}

// ---------- L2 ----------

export interface Version<V> {
  value: V;
  clock: VClock;
}

/** Keep only versions not dominated by another, and drop duplicates. */
function reconcile<V>(versions: Version<V>[]): Version<V>[] {
  const out: Version<V>[] = [];
  for (const v of versions) {
    let keep = true;
    for (const w of versions) {
      if (v === w) continue;
      if (compare(v.clock, w.clock) === 'before') {
        keep = false;
        break;
      }
    }
    if (keep && !out.some((o) => compare(o.clock, v.clock) === 'equal')) out.push(v);
  }
  return out;
}

export class Replica<V> {
  private readonly store = new Map<string, Version<V>[]>();
  private counter = 0;

  constructor(readonly id: string) {
    if (!id) throw new Error('replica id is required');
  }

  /**
   * Writes `value`. `context` is the clock the client got from get(); it says which versions
   * this write replaces. A write without context replaces nothing it hasn't seen.
   */
  put(key: string, value: V, context: VClock = {}): VClock {
    this.counter = Math.max(this.counter, context[this.id] ?? 0) + 1;
    const clock: VClock = { ...context, [this.id]: this.counter };
    const existing = this.store.get(key) ?? [];
    // Everything the new clock dominates is replaced; concurrent versions stay as siblings.
    const survivors = existing.filter((v) => compare(v.clock, clock) === 'concurrent');
    this.store.set(key, [...survivors, { value, clock }]);
    return { ...clock };
  }

  get(key: string): { values: V[]; context: VClock } | undefined {
    const versions = this.store.get(key);
    if (!versions || versions.length === 0) return undefined;
    return {
      values: versions.map((v) => v.value),
      context: versions.reduce<VClock>((acc, v) => merge(acc, v.clock), {}),
    };
  }

  versions(key: string): Version<V>[] {
    return (this.store.get(key) ?? []).map((v) => ({ value: v.value, clock: { ...v.clock } }));
  }

  keys(): string[] {
    return [...this.store.keys()].sort();
  }

  /** Anti-entropy: after sync, both replicas hold the same versions for every key. */
  sync(other: Replica<V>): void {
    for (const key of new Set([...this.store.keys(), ...other.store.keys()])) {
      const merged = reconcile([...(this.store.get(key) ?? []), ...(other.store.get(key) ?? [])]);
      this.store.set(key, merged.map((v) => ({ value: v.value, clock: { ...v.clock } })));
      other.store.set(key, merged.map((v) => ({ value: v.value, clock: { ...v.clock } })));
    }
  }

  // ---------- L3 ----------

  /** Collapse siblings into one value chosen by `resolver`, superseding all of them. */
  resolve(key: string, resolver: (values: V[]) => V): VClock {
    const current = this.get(key);
    if (!current) throw new Error(`no value for key ${key}`);
    return this.put(key, resolver(current.values), current.context);
  }
}

/**
 * Keep at most `maxEntries` entries, dropping the ones updated longest ago (ties: by node id).
 * Pruning loses causality information and can make ordered versions look concurrent.
 */
export function prune(clock: VClock, lastUpdated: Record<string, number>, maxEntries: number): VClock {
  if (!Number.isInteger(maxEntries) || maxEntries < 1) throw new RangeError('maxEntries must be an integer >= 1');
  const entries = Object.entries(clock);
  if (entries.length <= maxEntries) return { ...clock };
  entries.sort(([a], [b]) => {
    const ta = lastUpdated[a] ?? -Infinity;
    const tb = lastUpdated[b] ?? -Infinity;
    if (ta !== tb) return ta < tb ? -1 : 1;
    return a < b ? -1 : a > b ? 1 : 0;
  });
  return Object.fromEntries(entries.slice(entries.length - maxEntries));
}
