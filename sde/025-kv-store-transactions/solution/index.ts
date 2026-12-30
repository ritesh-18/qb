export class TransactionError extends Error {
  constructor(message = 'no transaction in progress') {
    super(message);
    this.name = 'TransactionError';
  }
}

export interface ReadSnapshot {
  get(key: string): string | undefined;
  release(): void;
}

type Undo = Map<string, string | undefined>; // key -> value before this transaction first touched it

class Snapshot implements ReadSnapshot {
  /** Old values of keys that changed after the snapshot was taken (copy-on-write). */
  readonly saved = new Map<string, string | undefined>();
  released = false;

  constructor(
    private readonly data: Map<string, string>,
    private readonly onRelease: (s: Snapshot) => void,
  ) {}

  get(key: string): string | undefined {
    if (this.released) throw new Error('snapshot has been released');
    return this.saved.has(key) ? this.saved.get(key) : this.data.get(key);
  }

  release(): void {
    if (this.released) return;
    this.released = true;
    this.onRelease(this);
  }
}

export class KVStore {
  private readonly data = new Map<string, string>();
  private readonly counts = new Map<string, number>(); // value -> how many keys hold it
  private readonly txs: Undo[] = [];
  private readonly snapshots = new Set<Snapshot>();

  set(key: string, value: string): void {
    this.write(key, value);
  }

  get(key: string): string | undefined {
    return this.data.get(key);
  }

  delete(key: string): boolean {
    if (!this.data.has(key)) return false;
    this.write(key, undefined);
    return true;
  }

  count(value: string): number {
    return this.counts.get(value) ?? 0;
  }

  get depth(): number {
    return this.txs.length;
  }

  begin(): void {
    this.txs.push(new Map());
  }

  rollback(): void {
    const tx = this.txs.pop();
    if (!tx) throw new TransactionError();
    for (const [key, old] of tx) this.apply(key, old);
  }

  /** Commits the innermost transaction into its parent (or into the store if it's the outermost). */
  commit(): void {
    const tx = this.txs.pop();
    if (!tx) throw new TransactionError();
    const parent = this.txs[this.txs.length - 1];
    if (!parent) return;
    // The parent must still be able to undo to ITS starting value, so keep the parent's entry if it has one.
    for (const [key, old] of tx) if (!parent.has(key)) parent.set(key, old);
  }

  snapshot(): ReadSnapshot {
    const s = new Snapshot(this.data, (x) => this.snapshots.delete(x));
    this.snapshots.add(s);
    return s;
  }

  // ---- internals ----

  /** Every user-visible write goes through here so the undo log is recorded. */
  private write(key: string, value: string | undefined): void {
    const tx = this.txs[this.txs.length - 1];
    if (tx && !tx.has(key)) tx.set(key, this.data.get(key));
    this.apply(key, value);
  }

  /** Low-level change: keeps counts and snapshots in sync. Used by writes and rollbacks. */
  private apply(key: string, value: string | undefined): void {
    const old = this.data.get(key);
    if (old === value) return;
    for (const s of this.snapshots) if (!s.saved.has(key)) s.saved.set(key, old);
    if (old !== undefined) {
      const n = (this.counts.get(old) ?? 0) - 1;
      if (n === 0) this.counts.delete(old);
      else this.counts.set(old, n);
    }
    if (value === undefined) {
      this.data.delete(key);
    } else {
      this.data.set(key, value);
      this.counts.set(value, (this.counts.get(value) ?? 0) + 1);
    }
  }
}
