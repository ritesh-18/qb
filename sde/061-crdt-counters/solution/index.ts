/** Every state-based CRDT here supports these three operations. */
export interface Mergeable<T> {
  merge(other: T): void;
  clone(): T;
  equals(other: T): boolean;
}

function checkAmount(n: number): void {
  if (!Number.isInteger(n) || n < 0) throw new RangeError('amount must be a non-negative integer');
}

function checkNode(id: string): void {
  if (!id) throw new Error('nodeId is required');
}

// ---------- L1 ----------

/** Grow-only counter: one slot per node, merge = element-wise max. */
export class GCounter implements Mergeable<GCounter> {
  private counts = new Map<string, number>();

  constructor(readonly nodeId: string) {
    checkNode(nodeId);
  }

  increment(n = 1): void {
    checkAmount(n);
    this.counts.set(this.nodeId, (this.counts.get(this.nodeId) ?? 0) + n);
  }

  value(): number {
    let sum = 0;
    for (const v of this.counts.values()) sum += v;
    return sum;
  }

  state(): Record<string, number> {
    return Object.fromEntries([...this.counts].filter(([, v]) => v > 0).sort(([a], [b]) => (a < b ? -1 : 1)));
  }

  merge(other: GCounter): void {
    for (const [node, v] of other.counts) this.counts.set(node, Math.max(this.counts.get(node) ?? 0, v));
  }

  clone(): GCounter {
    const c = new GCounter(this.nodeId);
    c.counts = new Map(this.counts);
    return c;
  }

  equals(other: GCounter): boolean {
    return JSON.stringify(this.state()) === JSON.stringify(other.state());
  }
}

/** Two G-Counters: one for increments, one for decrements. */
export class PNCounter implements Mergeable<PNCounter> {
  private p: GCounter;
  private n: GCounter;

  constructor(readonly nodeId: string) {
    this.p = new GCounter(nodeId);
    this.n = new GCounter(nodeId);
  }

  increment(amount = 1): void {
    this.p.increment(amount);
  }

  decrement(amount = 1): void {
    this.n.increment(amount);
  }

  value(): number {
    return this.p.value() - this.n.value();
  }

  merge(other: PNCounter): void {
    this.p.merge(other.p);
    this.n.merge(other.n);
  }

  clone(): PNCounter {
    const c = new PNCounter(this.nodeId);
    c.p = this.p.clone();
    c.n = this.n.clone();
    return c;
  }

  equals(other: PNCounter): boolean {
    return this.p.equals(other.p) && this.n.equals(other.n);
  }
}

// ---------- L2 ----------

/** Last-writer-wins register. Ties on timestamp are broken by node id so every replica picks the same winner. */
export class LWWRegister<T> implements Mergeable<LWWRegister<T>> {
  private entry: { value: T; ts: number; node: string } | undefined;

  constructor(readonly nodeId: string) {
    checkNode(nodeId);
  }

  private static wins(a: { ts: number; node: string }, b: { ts: number; node: string }): boolean {
    return a.ts > b.ts || (a.ts === b.ts && a.node > b.node);
  }

  set(value: T, timestamp: number): void {
    if (!Number.isFinite(timestamp)) throw new RangeError('timestamp must be finite');
    const candidate = { value, ts: timestamp, node: this.nodeId };
    const cur = this.entry;
    // A local write wins over our own write with the same timestamp, and over anything older.
    if (!cur || LWWRegister.wins(candidate, cur) || (cur.ts === timestamp && cur.node === this.nodeId)) {
      this.entry = candidate;
    }
  }

  get(): T | undefined {
    return this.entry?.value;
  }

  timestamp(): number | undefined {
    return this.entry?.ts;
  }

  merge(other: LWWRegister<T>): void {
    const o = other.entry;
    if (o && (!this.entry || LWWRegister.wins(o, this.entry))) this.entry = { ...o };
  }

  clone(): LWWRegister<T> {
    const c = new LWWRegister<T>(this.nodeId);
    c.entry = this.entry && { ...this.entry };
    return c;
  }

  equals(other: LWWRegister<T>): boolean {
    const a = this.entry;
    const b = other.entry;
    if (!a || !b) return a === b;
    return a.ts === b.ts && a.node === b.node && JSON.stringify(a.value) === JSON.stringify(b.value);
  }
}

/** Observed-remove set with add-wins semantics. Each add gets a unique tag; remove tombstones the tags it saw. */
export class ORSet implements Mergeable<ORSet> {
  private adds = new Map<string, Set<string>>();
  private tombstones = new Set<string>();
  private counter = 0;

  constructor(readonly nodeId: string) {
    checkNode(nodeId);
  }

  private liveTags(e: string): string[] {
    return [...(this.adds.get(e) ?? [])].filter((t) => !this.tombstones.has(t));
  }

  private tagsFor(e: string): Set<string> {
    let tags = this.adds.get(e);
    if (!tags) {
      tags = new Set();
      this.adds.set(e, tags);
    }
    return tags;
  }

  add(e: string): void {
    this.tagsFor(e).add(`${this.nodeId}:${++this.counter}`);
  }

  remove(e: string): boolean {
    const live = this.liveTags(e);
    for (const t of live) this.tombstones.add(t);
    return live.length > 0;
  }

  has(e: string): boolean {
    return this.liveTags(e).length > 0;
  }

  values(): string[] {
    return [...this.adds.keys()].filter((e) => this.has(e)).sort();
  }

  merge(other: ORSet): void {
    for (const [e, tags] of other.adds) {
      const mine = this.tagsFor(e);
      for (const t of tags) mine.add(t);
    }
    for (const t of other.tombstones) this.tombstones.add(t);
  }

  clone(): ORSet {
    const c = new ORSet(this.nodeId);
    c.adds = new Map([...this.adds].map(([e, tags]) => [e, new Set(tags)]));
    c.tombstones = new Set(this.tombstones);
    c.counter = this.counter;
    return c;
  }

  private fingerprint(): string {
    const adds = [...this.adds].map(([e, tags]) => [e, [...tags].sort()] as const).sort(([a], [b]) => (a < b ? -1 : 1));
    return JSON.stringify([adds.filter(([, t]) => t.length > 0), [...this.tombstones].sort()]);
  }

  equals(other: ORSet): boolean {
    return this.fingerprint() === other.fingerprint();
  }
}

// ---------- L3 ----------

export interface LawReport {
  commutative: boolean;
  associative: boolean;
  idempotent: boolean;
  convergent: boolean;
}

function merged<T extends Mergeable<T>>(a: T, b: T): T {
  const x = a.clone();
  x.merge(b);
  return x;
}

export function mergeAll<T extends Mergeable<T>>(replicas: T[]): T {
  if (replicas.length === 0) throw new RangeError('need at least one replica');
  const out = replicas[0]!.clone();
  for (const r of replicas.slice(1)) out.merge(r);
  return out;
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Property-check the three merge laws, plus convergence under random merge orders. */
export function checkMergeLaws<T extends Mergeable<T>>(replicas: T[], rng: () => number, trials = 20): LawReport {
  if (replicas.length === 0) throw new RangeError('need at least one replica');
  const pick = () => replicas[Math.floor(rng() * replicas.length)]!;
  const report: LawReport = { commutative: true, associative: true, idempotent: true, convergent: true };
  const reference = mergeAll(replicas);
  for (let i = 0; i < trials; i++) {
    const a = pick();
    const b = pick();
    const c = pick();
    if (!merged(a, b).equals(merged(b, a))) report.commutative = false;
    if (!merged(merged(a, b), c).equals(merged(a, merged(b, c)))) report.associative = false;
    if (!merged(a, a.clone()).equals(a)) report.idempotent = false;
    if (!mergeAll(shuffle(replicas, rng)).equals(reference)) report.convergent = false;
  }
  return report;
}
