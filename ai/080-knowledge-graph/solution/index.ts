export interface Triple {
  s: string;
  p: string;
  o: string;
}

export interface Pattern {
  s?: string;
  p?: string;
  o?: string;
}

type Index = Map<string, Map<string, Set<string>>>;

function addTo(idx: Index, a: string, b: string, c: string): void {
  let m = idx.get(a);
  if (!m) idx.set(a, (m = new Map()));
  let set = m.get(b);
  if (!set) m.set(b, (set = new Set()));
  set.add(c);
}

function removeFrom(idx: Index, a: string, b: string, c: string): void {
  const m = idx.get(a);
  const set = m?.get(b);
  if (!m || !set) return;
  set.delete(c);
  if (set.size === 0) m.delete(b);
  if (m.size === 0) idx.delete(a);
}

const cmp = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
const byTriple = (a: Triple, b: Triple) => cmp(a.s, b.s) || cmp(a.p, b.p) || cmp(a.o, b.o);
const norm = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

export class KnowledgeGraph {
  // Three indexes so every query shape is a direct lookup.
  private readonly spo: Index = new Map();
  private readonly pos: Index = new Map();
  private readonly osp: Index = new Map();
  private count = 0;
  // L3: entity resolution
  private readonly aliasKey = new Map<string, string>(); // normalized alias -> entity
  private readonly aliasText = new Map<string, string>(); // normalized alias -> original text
  private readonly parent = new Map<string, string>(); // merged entity -> the entity it was merged into

  // ---------- L1 ----------

  add(s: string, p: string, o: string): boolean {
    if (!s.trim() || !p.trim() || !o.trim()) throw new TypeError('subject, predicate and object must be non-empty');
    return this.addRaw(this.resolve(s), p, this.resolve(o));
  }

  has(s: string, p: string, o: string): boolean {
    return this.spo.get(this.resolve(s))?.get(p)?.has(this.resolve(o)) ?? false;
  }

  remove(s: string, p: string, o: string): boolean {
    return this.removeRaw(this.resolve(s), p, this.resolve(o));
  }

  get size(): number {
    return this.count;
  }

  query(pattern: Pattern = {}): Triple[] {
    const s = pattern.s === undefined ? undefined : this.resolve(pattern.s);
    const o = pattern.o === undefined ? undefined : this.resolve(pattern.o);
    const p = pattern.p;
    const out: Triple[] = [];
    if (s !== undefined) {
      for (const [pp, objs] of this.spo.get(s) ?? []) {
        if (p !== undefined && pp !== p) continue;
        for (const oo of objs) if (o === undefined || oo === o) out.push({ s, p: pp, o: oo });
      }
    } else if (o !== undefined) {
      for (const [ss, preds] of this.osp.get(o) ?? []) {
        for (const pp of preds) if (p === undefined || pp === p) out.push({ s: ss, p: pp, o });
      }
    } else if (p !== undefined) {
      for (const [oo, subs] of this.pos.get(p) ?? []) for (const ss of subs) out.push({ s: ss, p, o: oo });
    } else {
      for (const [ss, preds] of this.spo) for (const [pp, objs] of preds) for (const oo of objs) out.push({ s: ss, p: pp, o: oo });
    }
    return out.sort(byTriple);
  }

  private addRaw(s: string, p: string, o: string): boolean {
    if (this.spo.get(s)?.get(p)?.has(o)) return false;
    addTo(this.spo, s, p, o);
    addTo(this.pos, p, o, s);
    addTo(this.osp, o, s, p);
    this.count++;
    return true;
  }

  private removeRaw(s: string, p: string, o: string): boolean {
    if (!this.spo.get(s)?.get(p)?.has(o)) return false;
    removeFrom(this.spo, s, p, o);
    removeFrom(this.pos, p, o, s);
    removeFrom(this.osp, o, s, p);
    this.count--;
    return true;
  }

  // ---------- L2 ----------

  neighbors(entity: string): string[] {
    const e = this.resolve(entity);
    const set = new Set<string>();
    for (const objs of this.spo.get(e)?.values() ?? []) for (const o of objs) set.add(o);
    for (const s of this.osp.get(e)?.keys() ?? []) set.add(s);
    set.delete(e);
    return [...set].sort(cmp);
  }

  /** Objects reachable as start -p1-> x -p2-> result. */
  twoHop(start: string, p1: string, p2: string): string[] {
    const out = new Set<string>();
    for (const mid of this.spo.get(this.resolve(start))?.get(p1) ?? []) {
      for (const o of this.spo.get(mid)?.get(p2) ?? []) out.add(o);
    }
    return [...out].sort(cmp);
  }

  /** All simple paths along outgoing edges, shortest first. */
  findPaths(from: string, to: string, maxHops = 2): Triple[][] {
    if (!Number.isInteger(maxHops) || maxHops < 1 || maxHops > 3) throw new RangeError('maxHops must be 1, 2 or 3');
    const start = this.resolve(from);
    const goal = this.resolve(to);
    const paths: Triple[][] = [];
    const visit = (node: string, path: Triple[], seen: Set<string>) => {
      if (path.length === maxHops) return;
      for (const [p, objs] of this.spo.get(node) ?? []) {
        for (const o of objs) {
          if (seen.has(o)) continue; // no cycles
          const next = [...path, { s: node, p, o }];
          if (o === goal) paths.push(next);
          else {
            seen.add(o);
            visit(o, next, seen);
            seen.delete(o);
          }
        }
      }
    };
    if (start !== goal) visit(start, [], new Set([start]));
    const key = (path: Triple[]) => path.map((t) => `${t.s}\u0000${t.p}\u0000${t.o}`).join('\u0001');
    return paths.sort((a, b) => a.length - b.length || cmp(key(a), key(b)));
  }

  // ---------- L3 ----------

  private find(e: string): string {
    let root = e;
    while (this.parent.has(root)) root = this.parent.get(root)!;
    // Path compression keeps alias chains short.
    let cur = e;
    while (cur !== root) {
      const next = this.parent.get(cur)!;
      this.parent.set(cur, root);
      cur = next;
    }
    return root;
  }

  resolve(name: string): string {
    const viaAlias = this.aliasKey.get(norm(name));
    return this.find(viaAlias ?? name);
  }

  private registerAlias(alias: string, entity: string): void {
    this.aliasKey.set(norm(alias), entity);
    if (!this.aliasText.has(norm(alias))) this.aliasText.set(norm(alias), alias.trim());
  }

  addAlias(alias: string, canonical: string): void {
    const target = this.resolve(canonical);
    const existing = this.aliasKey.get(norm(alias));
    if (existing !== undefined && this.find(existing) !== target) {
      throw new Error(`alias conflict: "${alias}" already refers to ${this.find(existing)}`);
    }
    this.registerAlias(canonical, target);
    // If the alias is already an entity with triples, its facts move too.
    const aliasEntity = this.find(alias.trim());
    if (aliasEntity !== target && (this.spo.has(aliasEntity) || this.osp.has(aliasEntity))) {
      this.merge(target, aliasEntity);
    }
    this.registerAlias(alias, target);
  }

  /** Merge `drop` into `keep`. Returns how many triples were rewritten. */
  merge(keep: string, drop: string): number {
    const k = this.resolve(keep);
    const d = this.resolve(drop);
    if (k === d) return 0;
    const touched = new Map<string, Triple>();
    for (const t of [...this.query({ s: d }), ...this.query({ o: d })]) touched.set(`${t.s}\u0000${t.p}\u0000${t.o}`, t);
    for (const t of touched.values()) this.removeRaw(t.s, t.p, t.o);
    for (const t of touched.values()) {
      const s = t.s === d ? k : t.s;
      const o = t.o === d ? k : t.o;
      if (s === o) continue; // "Bangalore sameAs Bengaluru" would become a self-loop
      this.addRaw(s, t.p, o);
    }
    this.parent.set(d, k);
    this.registerAlias(k, k);
    this.registerAlias(d, k);
    return touched.size;
  }

  aliasesOf(entity: string): string[] {
    const e = this.resolve(entity);
    const out: string[] = [];
    for (const [key, target] of this.aliasKey) {
      const text = this.aliasText.get(key)!;
      if (this.find(target) === e && text !== e) out.push(text);
    }
    return out.sort(cmp);
  }
}
