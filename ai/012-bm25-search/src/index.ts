// Write your solution here. Keep exported names and signatures.

export type Field = 'title' | 'text';
export type Doc = { id: string; text: string; title?: string };
export type SearchHit = { id: string; score: number };

export type TokenizeOptions = { stopwords?: ReadonlySet<string>; stem?: boolean };

export type BM25Options = {
  k1?: number; // default 1.2
  b?: number; // default 0.75
  // L2
  fieldWeights?: Partial<Record<Field, number>>; // default { title: 1, text: 1 }
  phraseBoost?: number; // default 0
  // L3
  stopwords?: Iterable<string>;
  stem?: boolean;
};

// L3
export function simpleStem(word: string): string {
  throw new Error('TODO');
}

// L1 (the options are L3)
export function tokenize(text: string, opts: TokenizeOptions = {}): string[] {
  throw new Error('TODO');
}

export class BM25Index {
  constructor(opts: BM25Options = {}) {
    throw new Error('TODO: implement BM25Index');
  }

  // L1
  get size(): number {
    throw new Error('TODO');
  }

  add(doc: Doc): void {
    throw new Error('TODO');
  }

  search(query: string, k = 10): SearchHit[] {
    throw new Error('TODO');
  }

  // L3
  remove(id: string): boolean {
    throw new Error('TODO');
  }

  update(doc: Doc): void {
    throw new Error('TODO');
  }
}
