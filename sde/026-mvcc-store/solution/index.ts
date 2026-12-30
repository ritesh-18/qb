export class WriteConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WriteConflictError';
  }
}

export interface VersionedValue {
  version: number;
  value: string | undefined; // undefined = deleted (tombstone)
}

export type TxStatus = 'active' | 'committed' | 'aborted';

export interface Transaction {
  readonly snapshotVersion: number;
  readonly status: TxStatus;
  get(key: string): string | undefined;
  put(key: string, value: string): void;
  delete(key: string): void;
  commit(): number;
  rollback(): void;
}

type CommitFn = (snapshotVersion: number, writes: Map<string, string | undefined>) => number;

class Tx implements Transaction {
  private _status: TxStatus = 'active';
  /** Buffered writes; undefined = delete. Nothing is visible to others until commit. */
  private readonly writes = new Map<string, string | undefined>();

  constructor(
    readonly snapshotVersion: number,
    private readonly read: (key: string, atVersion: number) => string | undefined,
    private readonly commitFn: CommitFn,
    private readonly onEnd: (tx: Tx) => void,
  ) {}

  get status(): TxStatus {
    return this._status;
  }

  get(key: string): string | undefined {
    this.ensureActive();
    if (this.writes.has(key)) return this.writes.get(key);
    return this.read(key, this.snapshotVersion);
  }

  put(key: string, value: string): void {
    this.ensureActive();
    this.writes.set(key, value);
  }

  delete(key: string): void {
    this.ensureActive();
    this.writes.set(key, undefined);
  }

  commit(): number {
    this.ensureActive();
    let v: number;
    try {
      v = this.commitFn(this.snapshotVersion, this.writes);
    } catch (e) {
      this.end('aborted');
      throw e;
    }
    this.end('committed');
    return v;
  }

  rollback(): void {
    this.ensureActive();
    this.end('aborted');
  }

  private end(status: TxStatus): void {
    this._status = status;
    this.onEnd(this);
  }

  private ensureActive(): void {
    if (this._status !== 'active') throw new Error(`transaction is not active (${this._status})`);
  }
}

export class MVCCStore {
  /** key -> versions, oldest first. */
  private readonly versions = new Map<string, VersionedValue[]>();
  private version = 0;
  private horizon = 0; // reads below this version may have been garbage collected
  private readonly active = new Set<Tx>();

  get currentVersion(): number {
    return this.version;
  }

  put(key: string, value: string): number {
    return this.commitTx(this.version, new Map([[key, value]]));
  }

  delete(key: string): number {
    return this.commitTx(this.version, new Map([[key, undefined]]));
  }

  get(key: string, atVersion: number = this.version): string | undefined {
    if (!Number.isInteger(atVersion) || atVersion < 0 || atVersion > this.version) {
      throw new RangeError(`version ${atVersion} is outside 0-${this.version}`);
    }
    if (atVersion < this.horizon) {
      throw new RangeError(`version ${atVersion} has been garbage collected (horizon ${this.horizon})`);
    }
    const list = this.versions.get(key);
    if (!list) return undefined;
    // binary search: last entry with version <= atVersion
    let lo = 0;
    let hi = list.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid]!.version <= atVersion) {
        found = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return found === -1 ? undefined : list[found]!.value;
  }

  history(key: string): VersionedValue[] {
    return (this.versions.get(key) ?? []).map((v) => ({ ...v }));
  }

  begin(): Transaction {
    const tx = new Tx(
      this.version,
      (k, v) => this.get(k, v),
      (snap, writes) => this.commitTx(snap, writes),
      (t) => this.active.delete(t),
    );
    this.active.add(tx);
    return tx;
  }

  /** Removes versions no active or future reader can see. Returns how many version records were removed. */
  gc(): number {
    let h = this.version;
    for (const tx of this.active) h = Math.min(h, tx.snapshotVersion);
    let removed = 0;
    for (const [key, list] of this.versions) {
      // index of the newest version visible at the horizon
      let keepFrom = -1;
      for (let i = 0; i < list.length && list[i]!.version <= h; i++) keepFrom = i;
      if (keepFrom === -1) continue;
      // Versions before keepFrom are hidden by it. A tombstone at keepFrom can go too:
      // "no version found" already reads as undefined.
      const cut = list[keepFrom]!.value === undefined ? keepFrom + 1 : keepFrom;
      if (cut === 0) continue;
      removed += cut;
      const rest = list.slice(cut);
      if (rest.length === 0) this.versions.delete(key);
      else this.versions.set(key, rest);
    }
    this.horizon = Math.max(this.horizon, h);
    return removed;
  }

  // ---- internals ----

  private latestVersion(key: string): number {
    const list = this.versions.get(key);
    return list && list.length > 0 ? list[list.length - 1]!.version : 0;
  }

  /** First committer wins: fail if any written key changed after the snapshot. */
  private commitTx(snapshotVersion: number, writes: Map<string, string | undefined>): number {
    if (writes.size === 0) return snapshotVersion;
    for (const key of writes.keys()) {
      if (this.latestVersion(key) > snapshotVersion) {
        throw new WriteConflictError(`"${key}" was changed by another transaction after version ${snapshotVersion}`);
      }
    }
    const v = ++this.version;
    for (const [key, value] of writes) this.listFor(key).push({ version: v, value });
    return v;
  }

  private listFor(key: string): VersionedValue[] {
    let list = this.versions.get(key);
    if (!list) {
      list = [];
      this.versions.set(key, list);
    }
    return list;
  }
}
