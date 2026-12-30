export type Field = 'title' | 'text';
export type Doc = { id: string; text: string; title?: string };
export type SearchHit = { id: string; score: number };

export type TokenizeOptions = { stopwords?: ReadonlySet<string>; stem?: boolean };

export type BM25Options = {
  k1?: number;
  b?: number;
  // L2
  fieldWeights?: Partial<Record<Field, number>>;
  phraseBoost?: number;
  // L3
  stopwords?: Iterable<string>;
  stem?: boolean;
};

const FIELDS: Field[] = ['title', 'text'];

/** A tiny suffix stripper. Only the first matching rule is applied. */
export function simpleStem(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith('ed')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

export function tokenize(text: string, opts: TokenizeOptions = {}): string[] {
  const out: string[] = [];
  for (const raw of text.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u)) {
    if (!raw) continue;
    if (opts.stopwords?.has(raw)) continue; // stopwords are checked before stemming
    out.push(opts.stem ? simpleStem(raw) : raw);
  }
  return out;
}

type Stored = { tokens: Record<Field, string[]>; tf: Record<Field, Map<string, number>> };
type FieldStats = { postings: Map<string, Set<string>>; totalLen: number };

function termFreqs(tokens: string[]): Map<string, number> {
  const tf = new Map<string, number>();
  for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
  return tf;
}

function containsPhrase(tokens: string[], phrase: string[]): boolean {
  outer: for (let i = 0; i + phrase.length <= tokens.length; i++) {
    for (let j = 0; j < phrase.length; j++) if (tokens[i + j] !== phrase[j]) continue outer;
    return true;
  }
  return false;
}

export class BM25Index {
  private readonly k1: number;
  private readonly b: number;
  private readonly weights: Record<Field, number>;
  private readonly phraseBoost: number;
  private readonly tokOpts: TokenizeOptions;
  private readonly docs = new Map<string, Stored>();
  private readonly stats: Record<Field, FieldStats> = {
    title: { postings: new Map(), totalLen: 0 },
    text: { postings: new Map(), totalLen: 0 },
  };

  constructor(opts: BM25Options = {}) {
    this.k1 = opts.k1 ?? 1.2;
    this.b = opts.b ?? 0.75;
    this.weights = { title: opts.fieldWeights?.title ?? 1, text: opts.fieldWeights?.text ?? 1 };
    this.phraseBoost = opts.phraseBoost ?? 0;
    if (this.weights.title < 0 || this.weights.text < 0) throw new RangeError('field weights must be >= 0');
    if (this.phraseBoost < 0) throw new RangeError('phraseBoost must be >= 0');
    const stopwords = opts.stopwords ? new Set([...opts.stopwords].map((w) => w.toLowerCase())) : undefined;
    this.tokOpts = { stopwords, stem: opts.stem ?? false };
  }

  get size(): number {
    return this.docs.size;
  }

  add(doc: Doc): void {
    if (this.docs.has(doc.id)) throw new Error(`duplicate document id: ${doc.id}`);
    const tokens: Record<Field, string[]> = {
      title: tokenize(doc.title ?? '', this.tokOpts),
      text: tokenize(doc.text, this.tokOpts),
    };
    const stored: Stored = { tokens, tf: { title: termFreqs(tokens.title), text: termFreqs(tokens.text) } };
    for (const f of FIELDS) {
      const s = this.stats[f];
      s.totalLen += tokens[f].length;
      for (const term of stored.tf[f].keys()) {
        let set = s.postings.get(term);
        if (!set) s.postings.set(term, (set = new Set()));
        set.add(doc.id);
      }
    }
    this.docs.set(doc.id, stored);
  }

  remove(id: string): boolean {
    const stored = this.docs.get(id);
    if (!stored) return false;
    for (const f of FIELDS) {
      const s = this.stats[f];
      s.totalLen -= stored.tokens[f].length;
      for (const term of stored.tf[f].keys()) {
        const set = s.postings.get(term)!;
        set.delete(id);
        if (set.size === 0) s.postings.delete(term); // keep df exact and the map small
      }
    }
    this.docs.delete(id);
    return true;
  }

  update(doc: Doc): void {
    this.remove(doc.id);
    this.add(doc);
  }

  search(query: string, k = 10): SearchHit[] {
    if (!Number.isInteger(k) || k < 1) throw new RangeError('k must be a positive integer');
    const terms = [...new Set(tokenize(query, this.tokOpts))];
    const N = this.docs.size;
    if (terms.length === 0 || N === 0) return [];

    const scores = new Map<string, number>();
    for (const f of FIELDS) {
      const w = this.weights[f];
      const { postings, totalLen } = this.stats[f];
      if (w === 0 || totalLen === 0) continue;
      const avgdl = totalLen / N;
      for (const term of terms) {
        const ids = postings.get(term);
        if (!ids) continue;
        const idf = Math.log(1 + (N - ids.size + 0.5) / (ids.size + 0.5));
        for (const id of ids) {
          const d = this.docs.get(id)!;
          const tf = d.tf[f].get(term)!;
          const norm = tf + this.k1 * (1 - this.b + (this.b * d.tokens[f].length) / avgdl);
          scores.set(id, (scores.get(id) ?? 0) + w * idf * ((tf * (this.k1 + 1)) / norm));
        }
      }
    }

    if (this.phraseBoost > 0) {
      const phrases = [...query.matchAll(/"([^"]*)"/g)]
        .map((m) => tokenize(m[1]!, this.tokOpts))
        .filter((p) => p.length > 0);
      for (const phrase of phrases) {
        for (const id of scores.keys()) {
          const d = this.docs.get(id)!;
          if (FIELDS.some((f) => containsPhrase(d.tokens[f], phrase))) {
            scores.set(id, scores.get(id)! + this.phraseBoost);
          }
        }
      }
    }

    return [...scores]
      .filter(([, s]) => s > 0)
      .map(([id, score]) => ({ id, score }))
      .sort((x, y) => y.score - x.score || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))
      .slice(0, k);
  }
}
