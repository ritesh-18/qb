// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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

export function applyEvent(state: AccountState | undefined, event: AccountEvent): AccountState {
  throw new Error('TODO');
}

export function rehydrate(events: AccountEvent[], from?: AccountState): AccountState | undefined {
  throw new Error('TODO');
}

// ---------- L2 ----------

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
  version(streamId: string): number {
    throw new Error('TODO');
  }

  append(streamId: string, events: AccountEvent[], expectedVersion: number): StoredEvent[] {
    throw new Error('TODO');
  }

  read(streamId: string, fromVersion = 0): StoredEvent[] {
    throw new Error('TODO');
  }

  readAll(fromPosition = 0): StoredEvent[] {
    throw new Error('TODO');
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
  constructor(store: EventStore, options: AccountServiceOptions = {}) {
    throw new Error('TODO');
  }

  load(id: string): AccountState | undefined {
    throw new Error('TODO');
  }

  open(id: string, owner: string): number {
    throw new Error('TODO');
  }

  deposit(id: string, amount: number, expectedVersion?: number): number {
    throw new Error('TODO');
  }

  withdraw(id: string, amount: number, expectedVersion?: number): number {
    throw new Error('TODO');
  }

  close(id: string, expectedVersion?: number): number {
    throw new Error('TODO');
  }

  // L3
  snapshot(id: string): Snapshot | undefined {
    throw new Error('TODO');
  }
}

// ---------- L3 ----------

export class BalanceProjection {
  get position(): number {
    throw new Error('TODO');
  }

  apply(stored: StoredEvent): void {
    throw new Error('TODO');
  }

  catchUp(store: EventStore): number {
    throw new Error('TODO');
  }

  rebuild(store: EventStore): void {
    throw new Error('TODO');
  }

  balanceOf(id: string): number | undefined {
    throw new Error('TODO');
  }

  totalBalance(): number {
    throw new Error('TODO');
  }

  openAccounts(): string[] {
    throw new Error('TODO');
  }
}
