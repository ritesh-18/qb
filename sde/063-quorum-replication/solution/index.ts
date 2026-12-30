export interface Versioned<V = string> {
  value: V;
  version: number;
}

export interface QuorumOptions {
  n: number; // home replicas
  w: number; // acks needed for a write
  r: number; // replicas contacted for a read
  sloppy?: boolean; // L3: let spare nodes accept writes for down replicas
  spares?: number; // L3: number of spare nodes (ids n .. n + spares - 1)
}

export class QuorumError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QuorumError';
  }
}

interface Hint<V> {
  target: number;
  key: string;
  entry: Versioned<V>;
}

interface Node<V> {
  up: boolean;
  data: Map<string, Versioned<V>>;
  hints: Hint<V>[]; // only used on spare nodes
}

export class QuorumStore<V = string> {
  private readonly n: number;
  private readonly w: number;
  private readonly r: number;
  private readonly sloppy: boolean;
  private readonly nodes: Node<V>[];
  private clock = 0;
  private readRepairs = 0;
  private hintsDelivered = 0;

  constructor(opts: QuorumOptions) {
    const { n, w, r } = opts;
    const spares = opts.spares ?? 0;
    if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be an integer >= 1');
    if (!Number.isInteger(w) || w < 1 || w > n) throw new RangeError('w must be in [1, n]');
    if (!Number.isInteger(r) || r < 1 || r > n) throw new RangeError('r must be in [1, n]');
    if (!Number.isInteger(spares) || spares < 0) throw new RangeError('spares must be >= 0');
    this.n = n;
    this.w = w;
    this.r = r;
    this.sloppy = opts.sloppy ?? false;
    this.nodes = Array.from({ length: n + spares }, () => ({ up: true, data: new Map(), hints: [] }));
  }

  get isStrong(): boolean {
    return this.r + this.w > this.n;
  }

  put(key: string, value: V): number {
    const entry: Versioned<V> = { value, version: ++this.clock };
    let acks = 0;
    const usedSpares = new Set<number>();
    for (let i = 0; i < this.n; i++) {
      const node = this.nodes[i]!;
      if (node.up) {
        this.apply(node, key, entry);
        acks++;
      } else if (this.sloppy) {
        const spare = this.findSpare(usedSpares);
        if (spare !== undefined) {
          usedSpares.add(spare);
          this.nodes[spare]!.hints.push({ target: i, key, entry });
          acks++;
        }
      }
    }
    // The write is NOT rolled back: replicas that took it keep it (a "partial write").
    if (acks < this.w) throw new QuorumError(`write got ${acks} acks, needed ${this.w}`);
    return entry.version;
  }

  get(key: string, opts?: { prefer?: number[] }): Versioned<V> | undefined {
    const order = this.readOrder(opts?.prefer ?? []);
    const contacted = order.filter((i) => this.nodes[i]!.up).slice(0, this.r);
    if (contacted.length < this.r) {
      throw new QuorumError(`read reached ${contacted.length} replicas, needed ${this.r}`);
    }
    let newest: Versioned<V> | undefined;
    for (const i of contacted) {
      const e = this.nodes[i]!.data.get(key);
      if (e && (!newest || e.version > newest.version)) newest = e;
    }
    if (!newest) return undefined;
    // Read repair: bring every contacted replica up to the newest version.
    for (const i of contacted) {
      const node = this.nodes[i]!;
      const e = node.data.get(key);
      if (!e || e.version < newest.version) {
        node.data.set(key, newest);
        this.readRepairs++;
      }
    }
    return { ...newest };
  }

  down(id: number): void {
    this.node(id).up = false;
  }

  up(id: number): void {
    this.node(id).up = true;
    this.deliverHints();
  }

  peek(id: number, key: string): Versioned<V> | undefined {
    const e = this.node(id).data.get(key);
    return e ? { ...e } : undefined;
  }

  hintsPending(): number {
    return this.nodes.reduce((sum, node) => sum + node.hints.length, 0);
  }

  stats(): { readRepairs: number; hintsDelivered: number } {
    return { readRepairs: this.readRepairs, hintsDelivered: this.hintsDelivered };
  }

  private apply(node: Node<V>, key: string, entry: Versioned<V>): void {
    const current = node.data.get(key);
    if (!current || current.version < entry.version) node.data.set(key, entry);
  }

  private findSpare(used: Set<number>): number | undefined {
    for (let s = this.n; s < this.nodes.length; s++) {
      if (this.nodes[s]!.up && !used.has(s)) return s;
    }
    return undefined;
  }

  private deliverHints(): void {
    for (let s = this.n; s < this.nodes.length; s++) {
      const spare = this.nodes[s]!;
      if (!spare.up) continue;
      spare.hints = spare.hints.filter((hint) => {
        const target = this.nodes[hint.target]!;
        if (!target.up) return true; // keep it for later
        this.apply(target, hint.key, hint.entry); // never overwrites a newer version
        this.hintsDelivered++;
        return false;
      });
    }
  }

  private readOrder(prefer: number[]): number[] {
    const order: number[] = [];
    for (const i of prefer) {
      if (!Number.isInteger(i) || i < 0 || i >= this.n) throw new RangeError(`no home replica ${i}`);
      if (!order.includes(i)) order.push(i);
    }
    for (let i = 0; i < this.n; i++) if (!order.includes(i)) order.push(i);
    return order;
  }

  private node(id: number): Node<V> {
    const node = this.nodes[id];
    if (!Number.isInteger(id) || !node) throw new RangeError(`no node ${id}`);
    return node;
  }
}
