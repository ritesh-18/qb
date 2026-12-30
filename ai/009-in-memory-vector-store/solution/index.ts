export type Primitive = string | number | boolean;
export type Metadata = Record<string, Primitive>;

export type VectorRecord = { id: string; vector: number[]; metadata?: Metadata; namespace?: string };

export type Condition =
  | Primitive
  | { $eq?: Primitive; $ne?: Primitive; $in?: Primitive[]; $gt?: Primitive; $gte?: Primitive; $lt?: Primitive; $lte?: Primitive };
export type Filter = Record<string, Condition>;

export type SearchOptions = { filter?: Filter; minScore?: number; namespace?: string };
export type SearchResult = { id: string; score: number; metadata: Metadata };

const DEFAULT_NS = 'default';
const FORMAT_VERSION = 1;

type Stored = { id: string; vector: number[]; unit: Float32Array; metadata: Metadata };

const OPS = new Set(['$eq', '$ne', '$in', '$gt', '$gte', '$lt', '$lte']);

function test(value: Primitive | undefined, cond: Condition): boolean {
  if (typeof cond !== 'object') return value === cond; // shorthand for $eq
  for (const [op, arg] of Object.entries(cond)) {
    if (!OPS.has(op)) throw new Error(`unknown filter operator: ${op}`);
    if (op === '$ne') { if (value === arg) return false; continue; }
    if (value === undefined) return false; // a missing field matches nothing except $ne
    switch (op) {
      case '$eq': if (value !== arg) return false; break;
      case '$in':
        if (!Array.isArray(arg)) throw new Error('$in operator needs an array');
        if (!arg.includes(value)) return false;
        break;
      default: {
        // Range operators only compare values of the same type (numbers with numbers, strings with strings).
        if (typeof value !== typeof arg) return false;
        const v = value as number, a = arg as number;
        if (op === '$gt' && !(v > a)) return false;
        if (op === '$gte' && !(v >= a)) return false;
        if (op === '$lt' && !(v < a)) return false;
        if (op === '$lte' && !(v <= a)) return false;
      }
    }
  }
  return true;
}

export function matchesFilter(metadata: Metadata, filter: Filter): boolean {
  return Object.entries(filter).every(([field, cond]) => test(metadata[field], cond));
}

function unit(v: number[]): Float32Array {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n);
  return Float32Array.from(v, (x) => (n === 0 ? 0 : x / n));
}

export class VectorStore {
  readonly dim: number;
  private readonly spaces = new Map<string, Map<string, Stored>>();

  constructor(opts: { dim: number }) {
    if (!Number.isInteger(opts.dim) || opts.dim < 1) throw new RangeError('dim must be a positive integer');
    this.dim = opts.dim;
  }

  private check(v: number[]) {
    if (v.length !== this.dim) throw new RangeError(`expected dim ${this.dim}, got ${v.length}`);
    if (!v.every(Number.isFinite)) throw new RangeError('vector contains NaN or Infinity');
  }

  private space(ns: string, create: boolean): Map<string, Stored> | undefined {
    let s = this.spaces.get(ns);
    if (!s && create) { s = new Map(); this.spaces.set(ns, s); }
    return s;
  }

  private put(r: VectorRecord) {
    this.check(r.vector);
    const vector = [...r.vector]; // copy: callers may mutate their arrays later
    this.space(r.namespace ?? DEFAULT_NS, true)!.set(r.id, { id: r.id, vector, unit: unit(vector), metadata: { ...r.metadata } });
  }

  add(r: VectorRecord): void {
    if (this.space(r.namespace ?? DEFAULT_NS, false)?.has(r.id)) throw new Error(`id already exists: ${r.id}`);
    this.put(r);
  }

  count(namespace = DEFAULT_NS): number {
    return this.spaces.get(namespace)?.size ?? 0;
  }

  search(vector: number[], k: number, opts: SearchOptions = {}): SearchResult[] {
    this.check(vector);
    const q = unit(vector);
    const out: SearchResult[] = [];
    for (const s of this.space(opts.namespace ?? DEFAULT_NS, false)?.values() ?? []) {
      if (opts.filter && !matchesFilter(s.metadata, opts.filter)) continue; // filter before scoring
      let score = 0;
      for (let i = 0; i < this.dim; i++) score += s.unit[i]! * q[i]!;
      if (opts.minScore !== undefined && score < opts.minScore) continue;
      out.push({ id: s.id, score, metadata: { ...s.metadata } });
    }
    out.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return out.slice(0, Math.max(0, k));
  }

  // ---------- L3 ----------

  get(id: string, namespace = DEFAULT_NS): VectorRecord | undefined {
    const s = this.spaces.get(namespace)?.get(id);
    return s && { id: s.id, vector: [...s.vector], metadata: { ...s.metadata }, namespace };
  }

  upsert(r: VectorRecord): void {
    this.put(r);
  }

  delete(id: string, namespace = DEFAULT_NS): boolean {
    const s = this.spaces.get(namespace);
    if (!s?.delete(id)) return false;
    if (s.size === 0) this.spaces.delete(namespace);
    return true;
  }

  namespaces(): string[] {
    return [...this.spaces.keys()].sort();
  }

  toJSON(): string {
    const records: Array<Required<VectorRecord>> = [];
    for (const [namespace, s] of this.spaces) {
      for (const r of s.values()) records.push({ id: r.id, vector: r.vector, metadata: r.metadata, namespace });
    }
    return JSON.stringify({ version: FORMAT_VERSION, dim: this.dim, records });
  }

  static fromJSON(json: string): VectorStore {
    const data = JSON.parse(json) as { version?: number; dim: number; records: VectorRecord[] };
    if (data.version !== FORMAT_VERSION) throw new Error(`unsupported version: ${data.version}`);
    const store = new VectorStore({ dim: data.dim });
    for (const r of data.records) store.add(r);
    return store;
  }
}
