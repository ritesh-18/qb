// Write your solution here. Keep exported names and signatures.

export type Primitive = string | number | boolean;
export type Metadata = Record<string, Primitive>;

export type VectorRecord = { id: string; vector: number[]; metadata?: Metadata; namespace?: string };

export type Condition =
  | Primitive
  | { $eq?: Primitive; $ne?: Primitive; $in?: Primitive[]; $gt?: Primitive; $gte?: Primitive; $lt?: Primitive; $lte?: Primitive };
export type Filter = Record<string, Condition>;

export type SearchOptions = { filter?: Filter; minScore?: number; namespace?: string };
export type SearchResult = { id: string; score: number; metadata: Metadata };

// L2
export function matchesFilter(metadata: Metadata, filter: Filter): boolean {
  throw new Error('TODO');
}

export class VectorStore {
  readonly dim: number;

  // L1
  constructor(opts: { dim: number }) {
    throw new Error('TODO');
  }

  add(r: VectorRecord): void {
    throw new Error('TODO');
  }

  count(namespace = 'default'): number {
    throw new Error('TODO');
  }

  // L1 (filter and minScore are L2, namespace is L3)
  search(vector: number[], k: number, opts: SearchOptions = {}): SearchResult[] {
    throw new Error('TODO');
  }

  // L3
  get(id: string, namespace = 'default'): VectorRecord | undefined {
    throw new Error('TODO');
  }

  upsert(r: VectorRecord): void {
    throw new Error('TODO');
  }

  delete(id: string, namespace = 'default'): boolean {
    throw new Error('TODO');
  }

  namespaces(): string[] {
    throw new Error('TODO');
  }

  toJSON(): string {
    throw new Error('TODO');
  }

  static fromJSON(json: string): VectorStore {
    throw new Error('TODO');
  }
}
