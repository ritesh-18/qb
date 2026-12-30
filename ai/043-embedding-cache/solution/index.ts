import { createHash } from 'node:crypto';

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

interface Entry {
  model: string;
  vector: Vector;
}

export class EmbeddingCache {
  // Map keeps insertion order: the first key is the least recently used.
  private readonly map = new Map<string, Entry>();
  private readonly capacity: number;
  private _model: string;

  constructor(capacity: number, model = 'default') {
    if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError('capacity must be a positive integer');
    this.capacity = capacity;
    this._model = model;
  }

  static keyFor(text: string, model: string): string {
    // NUL separator so ("a", "bc") and ("ab", "c") can never produce the same input.
    return createHash('sha256').update(model).update('\u0000').update(text).digest('hex');
  }

  get size(): number {
    return this.map.size;
  }

  get model(): string {
    return this._model;
  }

  useModel(model: string): void {
    this._model = model;
  }

  purgeOtherModels(): number {
    let removed = 0;
    for (const [k, e] of this.map) {
      if (e.model !== this._model) {
        this.map.delete(k);
        removed++;
      }
    }
    return removed;
  }

  has(text: string): boolean {
    return this.map.has(this.key(text));
  }

  get(text: string): Vector | undefined {
    const k = this.key(text);
    const e = this.map.get(k);
    if (!e) return undefined;
    this.map.delete(k); // move to most-recent position
    this.map.set(k, e);
    return e.vector;
  }

  set(text: string, vector: Vector): void {
    const k = this.key(text);
    this.map.delete(k);
    this.map.set(k, { model: this._model, vector: [...vector] }); // copy: callers can't mutate our entry
    while (this.map.size > this.capacity) {
      this.map.delete(this.map.keys().next().value as string);
    }
  }

  getMany(texts: string[]): BatchGetResult {
    const found = new Map<string, Vector>();
    const missing: string[] = [];
    const seenMissing = new Set<string>();
    for (const t of texts) {
      if (found.has(t) || seenMissing.has(t)) continue;
      const v = this.get(t);
      if (v) found.set(t, v);
      else {
        seenMissing.add(t);
        missing.push(t);
      }
    }
    return { found, missing };
  }

  async embedMany(texts: string[], embed: BatchEmbedder): Promise<Vector[]> {
    const { found, missing } = this.getMany(texts);
    if (missing.length > 0) {
      const vectors = await embed(missing);
      if (vectors.length !== missing.length) {
        throw new Error(`embedder returned ${vectors.length} vectors for ${missing.length} texts (length mismatch)`);
      }
      missing.forEach((t, i) => {
        this.set(t, vectors[i]!);
        found.set(t, vectors[i]!);
      });
    }
    return texts.map((t) => found.get(t)!);
  }

  toJSON(): SerializedCache {
    return {
      version: 1,
      model: this._model,
      entries: [...this.map].map(([key, e]) => ({ key, model: e.model, vector: [...e.vector] })),
    };
  }

  static fromJSON(data: SerializedCache, capacity: number): EmbeddingCache {
    if (data?.version !== 1) throw new Error(`unsupported cache version: ${String(data?.version)}`);
    const c = new EmbeddingCache(capacity, data.model);
    // If the new capacity is smaller, keep the most recently used entries.
    for (const e of data.entries.slice(-capacity)) {
      c.map.set(e.key, { model: e.model, vector: [...e.vector] });
    }
    return c;
  }

  private key(text: string): string {
    return EmbeddingCache.keyFor(text, this._model);
  }
}
