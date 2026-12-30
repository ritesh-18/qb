export type AccountEvent =
  | { type: 'AccountOpened'; accountId: string; owner: string }
  | { type: 'MoneyDeposited'; amount: number }
  | { type: 'MoneyWithdrawn'; amount: number }
  | { type: 'AccountClosed' };

export interface AccountState {
  id: string;
  owner: string;
  balance: number;
  status: 'open' | 'closed';
  version: number; // number of events applied
}

/** Pure function: old state + event -> new state. Events are facts, so no business validation here. */
export function applyEvent(state: AccountState | undefined, event: AccountEvent): AccountState {
  if (event.type === 'AccountOpened') {
    if (state) throw new Error(`account ${state.id} already opened`);
    return { id: event.accountId, owner: event.owner, balance: 0, status: 'open', version: 1 };
  }
  if (!state) throw new Error(`${event.type} before the account was opened`);
  const version = state.version + 1;
  switch (event.type) {
    case 'MoneyDeposited':
      return { ...state, balance: state.balance + event.amount, version };
    case 'MoneyWithdrawn':
      return { ...state, balance: state.balance - event.amount, version };
    case 'AccountClosed':
      return { ...state, status: 'closed', version };
  }
}

export function rehydrate(events: AccountEvent[], from?: AccountState): AccountState | undefined {
  return events.reduce<AccountState | undefined>(applyEvent, from);
}

// ---------- L2: event store and commands ----------

export interface StoredEvent {
  streamId: string;
  version: number; // 1-based within the stream
  position: number; // 1-based across all streams
  event: AccountEvent;
}

export class ConcurrencyError extends Error {
  constructor(readonly streamId: string, readonly expected: number, readonly actual: number) {
    super(`concurrency conflict on ${streamId}: expected version ${expected}, actual ${actual}`);
    this.name = 'ConcurrencyError';
  }
}

export class InsufficientFundsError extends Error {
  constructor(readonly balance: number, readonly requested: number) {
    super(`insufficient funds: balance ${balance}, requested ${requested}`);
    this.name = 'InsufficientFundsError';
  }
}

export class EventStore {
  private readonly all: StoredEvent[] = [];
  private readonly streams = new Map<string, StoredEvent[]>();

  version(streamId: string): number {
    return this.streams.get(streamId)?.length ?? 0;
  }

  /** Appends atomically if the stream is still at expectedVersion. */
  append(streamId: string, events: AccountEvent[], expectedVersion: number): StoredEvent[] {
    const actual = this.version(streamId);
    if (actual !== expectedVersion) throw new ConcurrencyError(streamId, expectedVersion, actual);
    const stream = this.streams.get(streamId) ?? [];
    const stored = events.map((event, i) => ({
      streamId,
      version: actual + i + 1,
      position: this.all.length + i + 1,
      event: structuredClone(event),
    }));
    stream.push(...stored);
    this.streams.set(streamId, stream);
    this.all.push(...stored);
    return stored.map((s) => structuredClone(s));
  }

  read(streamId: string, fromVersion = 0): StoredEvent[] {
    return (this.streams.get(streamId) ?? []).filter((e) => e.version > fromVersion).map((s) => structuredClone(s));
  }

  readAll(fromPosition = 0): StoredEvent[] {
    return this.all.slice(fromPosition).map((s) => structuredClone(s));
  }
}

export interface AccountServiceOptions {
  snapshotEvery?: number; // L3
}

export interface Snapshot {
  state: AccountState;
  version: number;
}

export class AccountService {
  private readonly snapshots = new Map<string, Snapshot>();
  private readonly snapshotEvery?: number;

  constructor(private readonly store: EventStore, options: AccountServiceOptions = {}) {
    if (options.snapshotEvery !== undefined && (!Number.isInteger(options.snapshotEvery) || options.snapshotEvery < 1)) {
      throw new RangeError('snapshotEvery must be a positive integer');
    }
    this.snapshotEvery = options.snapshotEvery;
  }

  load(id: string): AccountState | undefined {
    const snap = this.snapshots.get(id);
    const events = this.store.read(id, snap?.version ?? 0).map((s) => s.event);
    return rehydrate(events, snap ? { ...snap.state } : undefined);
  }

  open(id: string, owner: string): number {
    if (this.store.version(id) > 0) throw new Error(`account ${id} already exists`);
    return this.commit(id, undefined, { type: 'AccountOpened', accountId: id, owner });
  }

  deposit(id: string, amount: number, expectedVersion?: number): number {
    checkAmount(amount);
    const state = this.loadOpen(id, expectedVersion);
    return this.commit(id, state, { type: 'MoneyDeposited', amount });
  }

  withdraw(id: string, amount: number, expectedVersion?: number): number {
    checkAmount(amount);
    const state = this.loadOpen(id, expectedVersion);
    if (amount > state.balance) throw new InsufficientFundsError(state.balance, amount);
    return this.commit(id, state, { type: 'MoneyWithdrawn', amount });
  }

  close(id: string, expectedVersion?: number): number {
    const state = this.loadOpen(id, expectedVersion);
    if (state.balance !== 0) throw new Error(`cannot close account with balance ${state.balance}`);
    return this.commit(id, state, { type: 'AccountClosed' });
  }

  snapshot(id: string): Snapshot | undefined {
    const s = this.snapshots.get(id);
    return s ? { state: { ...s.state }, version: s.version } : undefined;
  }

  private loadOpen(id: string, expectedVersion?: number): AccountState {
    const state = this.load(id);
    if (!state) throw new Error(`account ${id} not found`);
    if (expectedVersion !== undefined && expectedVersion !== state.version) {
      throw new ConcurrencyError(id, expectedVersion, state.version);
    }
    if (state.status === 'closed') throw new Error(`account ${id} is closed`);
    return state;
  }

  /** Validate by applying, append with optimistic concurrency, maybe snapshot. */
  private commit(id: string, state: AccountState | undefined, event: AccountEvent): number {
    const next = applyEvent(state, event);
    const before = state?.version ?? 0;
    this.store.append(id, [event], before);
    const n = this.snapshotEvery;
    if (n && Math.floor(next.version / n) > Math.floor(before / n)) {
      this.snapshots.set(id, { state: { ...next }, version: next.version });
    }
    return next.version;
  }
}

function checkAmount(amount: number): void {
  if (!Number.isInteger(amount) || amount <= 0) throw new RangeError('amount must be a positive integer (paise)');
}

// ---------- L3: projection (read model) ----------

export class BalanceProjection {
  private balances = new Map<string, number>();
  private open = new Set<string>();
  private lastPosition = 0;

  get position(): number {
    return this.lastPosition;
  }

  /** Idempotent: events at or before the checkpoint are ignored. */
  apply(stored: StoredEvent): void {
    if (stored.position <= this.lastPosition) return;
    const id = stored.streamId;
    const e = stored.event;
    switch (e.type) {
      case 'AccountOpened':
        this.balances.set(id, 0);
        this.open.add(id);
        break;
      case 'MoneyDeposited':
        this.balances.set(id, (this.balances.get(id) ?? 0) + e.amount);
        break;
      case 'MoneyWithdrawn':
        this.balances.set(id, (this.balances.get(id) ?? 0) - e.amount);
        break;
      case 'AccountClosed':
        this.open.delete(id);
        break;
    }
    this.lastPosition = stored.position;
  }

  catchUp(store: EventStore): number {
    const events = store.readAll(this.lastPosition);
    for (const e of events) this.apply(e);
    return events.length;
  }

  rebuild(store: EventStore): void {
    this.balances = new Map();
    this.open = new Set();
    this.lastPosition = 0;
    this.catchUp(store);
  }

  balanceOf(id: string): number | undefined {
    return this.balances.get(id);
  }

  totalBalance(): number {
    let sum = 0;
    for (const v of this.balances.values()) sum += v;
    return sum;
  }

  openAccounts(): string[] {
    return [...this.open].sort();
  }
}
