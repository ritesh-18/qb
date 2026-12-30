// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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

// L2: implement this with a class of your own, returned by MVCCStore.begin()
export interface Transaction {
  readonly snapshotVersion: number;
  readonly status: TxStatus;
  get(key: string): string | undefined;
  put(key: string, value: string): void;
  delete(key: string): void;
  commit(): number;
  rollback(): void;
}

export class MVCCStore {
  get currentVersion(): number {
    throw new Error('TODO');
  }

  put(key: string, value: string): number {
    throw new Error('TODO');
  }

  delete(key: string): number {
    throw new Error('TODO');
  }

  get(key: string, atVersion?: number): string | undefined {
    throw new Error('TODO');
  }

  history(key: string): VersionedValue[] {
    throw new Error('TODO');
  }

  // L2
  begin(): Transaction {
    throw new Error('TODO');
  }

  // L3
  gc(): number {
    throw new Error('TODO');
  }
}
