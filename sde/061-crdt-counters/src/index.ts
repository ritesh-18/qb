// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** Every state-based CRDT here supports these three operations. */
export interface Mergeable<T> {
  merge(other: T): void;
  clone(): T;
  equals(other: T): boolean;
}

// ---------- L1 ----------

export class GCounter implements Mergeable<GCounter> {
  constructor(readonly nodeId: string) {
    throw new Error('TODO: implement GCounter');
  }

  increment(n = 1): void {
    throw new Error('TODO');
  }

  value(): number {
    throw new Error('TODO');
  }

  state(): Record<string, number> {
    throw new Error('TODO');
  }

  merge(other: GCounter): void {
    throw new Error('TODO');
  }

  clone(): GCounter {
    throw new Error('TODO');
  }

  equals(other: GCounter): boolean {
    throw new Error('TODO');
  }
}

export class PNCounter implements Mergeable<PNCounter> {
  constructor(readonly nodeId: string) {
    throw new Error('TODO: implement PNCounter');
  }

  increment(amount = 1): void {
    throw new Error('TODO');
  }

  decrement(amount = 1): void {
    throw new Error('TODO');
  }

  value(): number {
    throw new Error('TODO');
  }

  merge(other: PNCounter): void {
    throw new Error('TODO');
  }

  clone(): PNCounter {
    throw new Error('TODO');
  }

  equals(other: PNCounter): boolean {
    throw new Error('TODO');
  }
}

// ---------- L2 ----------

export class LWWRegister<T> implements Mergeable<LWWRegister<T>> {
  constructor(readonly nodeId: string) {
    throw new Error('TODO: implement LWWRegister');
  }

  set(value: T, timestamp: number): void {
    throw new Error('TODO');
  }

  get(): T | undefined {
    throw new Error('TODO');
  }

  timestamp(): number | undefined {
    throw new Error('TODO');
  }

  merge(other: LWWRegister<T>): void {
    throw new Error('TODO');
  }

  clone(): LWWRegister<T> {
    throw new Error('TODO');
  }

  equals(other: LWWRegister<T>): boolean {
    throw new Error('TODO');
  }
}

export class ORSet implements Mergeable<ORSet> {
  constructor(readonly nodeId: string) {
    throw new Error('TODO: implement ORSet');
  }

  add(e: string): void {
    throw new Error('TODO');
  }

  remove(e: string): boolean {
    throw new Error('TODO');
  }

  has(e: string): boolean {
    throw new Error('TODO');
  }

  values(): string[] {
    throw new Error('TODO');
  }

  merge(other: ORSet): void {
    throw new Error('TODO');
  }

  clone(): ORSet {
    throw new Error('TODO');
  }

  equals(other: ORSet): boolean {
    throw new Error('TODO');
  }
}

// ---------- L3 ----------

export interface LawReport {
  commutative: boolean;
  associative: boolean;
  idempotent: boolean;
  convergent: boolean;
}

export function mergeAll<T extends Mergeable<T>>(replicas: T[]): T {
  throw new Error('TODO');
}

export function checkMergeLaws<T extends Mergeable<T>>(replicas: T[], rng: () => number, trials = 20): LawReport {
  throw new Error('TODO');
}
