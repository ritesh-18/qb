// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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

export class QuorumStore<V = string> {
  constructor(opts: QuorumOptions) {
    throw new Error('TODO: implement QuorumStore');
  }

  get isStrong(): boolean {
    throw new Error('TODO');
  }

  put(key: string, value: V): number {
    throw new Error('TODO');
  }

  get(key: string, opts?: { prefer?: number[] }): Versioned<V> | undefined {
    throw new Error('TODO');
  }

  down(id: number): void {
    throw new Error('TODO');
  }

  up(id: number): void {
    throw new Error('TODO');
  }

  peek(id: number, key: string): Versioned<V> | undefined {
    throw new Error('TODO');
  }

  // L3
  hintsPending(): number {
    throw new Error('TODO');
  }

  // L2 (readRepairs) and L3 (hintsDelivered)
  stats(): { readRepairs: number; hintsDelivered: number } {
    throw new Error('TODO');
  }
}
