// Write your solution here. Keep exported names and signatures.

export type Vector = number[];
export type BatchEmbedder = (texts: string[]) => Promise<Vector[]>;

export interface SerializedEntry {
  key: string;
  model: string;
  vector: Vector;
}

export interface SerializedCache {
  version: 1;
  model: string;
  /** Least recently used first. */
  entries: SerializedEntry[];
}

export interface BatchGetResult {
  found: Map<string, Vector>;
  missing: string[];
}

export class EmbeddingCache {
  constructor(capacity: number, model = 'default') {
    throw new Error('TODO: implement EmbeddingCache');
  }

  // L1
  get size(): number {
    throw new Error('TODO');
  }

  has(text: string): boolean {
    throw new Error('TODO');
  }

  get(text: string): Vector | undefined {
    throw new Error('TODO');
  }

  set(text: string, vector: Vector): void {
    throw new Error('TODO');
  }

  // L2
  static keyFor(text: string, model: string): string {
    throw new Error('TODO');
  }

  get model(): string {
    throw new Error('TODO');
  }

  useModel(model: string): void {
    throw new Error('TODO');
  }

  purgeOtherModels(): number {
    throw new Error('TODO');
  }

  // L3
  getMany(texts: string[]): BatchGetResult {
    throw new Error('TODO');
  }

  async embedMany(texts: string[], embed: BatchEmbedder): Promise<Vector[]> {
    throw new Error('TODO');
  }

  toJSON(): SerializedCache {
    throw new Error('TODO');
  }

  static fromJSON(data: SerializedCache, capacity: number): EmbeddingCache {
    throw new Error('TODO');
  }
}
