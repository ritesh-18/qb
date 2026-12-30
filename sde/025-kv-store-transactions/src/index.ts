// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export class TransactionError extends Error {
  constructor(message = 'no transaction in progress') {
    super(message);
    this.name = 'TransactionError';
  }
}

// L3: a frozen, read-only view of the store
export interface ReadSnapshot {
  get(key: string): string | undefined;
  release(): void;
}

export class KVStore {
  set(key: string, value: string): void {
    throw new Error('TODO');
  }

  get(key: string): string | undefined {
    throw new Error('TODO');
  }

  delete(key: string): boolean {
    throw new Error('TODO');
  }

  count(value: string): number {
    throw new Error('TODO');
  }

  // L2
  get depth(): number {
    throw new Error('TODO');
  }

  begin(): void {
    throw new Error('TODO');
  }

  rollback(): void {
    throw new Error('TODO');
  }

  commit(): void {
    throw new Error('TODO');
  }

  // L3
  snapshot(): ReadSnapshot {
    throw new Error('TODO');
  }
}
