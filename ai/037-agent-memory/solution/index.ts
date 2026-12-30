export type Embedder = (text: string) => Promise<number[]>;

export interface MemoryOptions {
  embed: Embedder;
  now?: () => number;
  /** L2: cosine similarity at or above this merges into the existing fact. Default 0.9. */
  dedupeThreshold?: number;
  /** L2: if set, scores are multiplied by 0.5 ^ (age / halfLifeMs). */
  halfLifeMs?: number;
  /** L3: replaces the default PII redactor. */
  redact?: (text: string) => string;
}

export interface Fact {
  id: string;
  text: string;
  createdAt: number;
  updatedAt: number;
  expiresAt?: number;
}

export interface RecallResult {
  id: string;
  text: string;
  score: number;
}

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new RangeError('vector dimensions differ');
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  if (na === 0 || nb === 0) return 0; // a zero vector is similar to nothing
  return dot / Math.sqrt(na * nb);
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// 10 or more digits, optionally led by + and split by spaces or dashes.
const PHONE = /\+?\d(?:[\s-]?\d){9,}/g;

export function redactPII(text: string): string {
  return text.replace(EMAIL, '[EMAIL]').replace(PHONE, '[PHONE]');
}

interface Entry extends Fact {
  vector: number[];
  seq: number;
}

export class AgentMemory {
  private readonly entries = new Map<string, Entry>();
  private nextId = 1;
  private readonly embed: Embedder;
  private readonly now: () => number;
  private readonly threshold: number;
  private readonly halfLifeMs?: number;
  private readonly redact: (text: string) => string;

  constructor(opts: MemoryOptions) {
    this.embed = opts.embed;
    this.now = opts.now ?? Date.now;
    this.threshold = opts.dedupeThreshold ?? 0.9;
    this.halfLifeMs = opts.halfLifeMs;
    this.redact = opts.redact ?? redactPII;
  }

  async remember(text: string, opts: { ttlMs?: number } = {}): Promise<{ id: string; merged: boolean }> {
    if (text.trim() === '') throw new TypeError('fact text must not be empty');
    const clean = this.redact(text); // redact BEFORE the text leaves the process
    const vector = await this.embed(clean);
    const now = this.now();
    const expiresAt = opts.ttlMs !== undefined ? now + opts.ttlMs : undefined;

    let best: Entry | undefined;
    let bestSim = -Infinity;
    for (const e of this.live(now)) {
      const s = cosine(vector, e.vector);
      if (s > bestSim) { bestSim = s; best = e; }
    }
    if (best && bestSim >= this.threshold) {
      // Newer statement wins: "I moved to Pune" replaces "I live in Delhi".
      best.text = clean;
      best.vector = vector;
      best.updatedAt = now;
      best.expiresAt = expiresAt;
      return { id: best.id, merged: true };
    }
    const id = `m${this.nextId++}`;
    this.entries.set(id, { id, text: clean, vector, createdAt: now, updatedAt: now, expiresAt, seq: this.nextId });
    return { id, merged: false };
  }

  async recall(query: string, k: number): Promise<RecallResult[]> {
    if (k <= 0 || this.entries.size === 0) return [];
    const qv = await this.embed(this.redact(query));
    const now = this.now();
    const scored = this.live(now).map((e) => {
      let score = cosine(qv, e.vector);
      if (this.halfLifeMs !== undefined) score *= Math.pow(0.5, (now - e.updatedAt) / this.halfLifeMs);
      return { e, score };
    });
    scored.sort((a, b) => b.score - a.score || a.e.seq - b.e.seq);
    return scored.slice(0, k).map(({ e, score }) => ({ id: e.id, text: e.text, score }));
  }

  get(id: string): Fact | undefined {
    const e = this.entries.get(id);
    if (!e || this.isExpired(e, this.now())) return undefined;
    const { id: i, text, createdAt, updatedAt, expiresAt } = e;
    return { id: i, text, createdAt, updatedAt, expiresAt };
  }

  size(): number {
    return this.live(this.now()).length;
  }

  forget(id: string): boolean {
    return this.entries.delete(id);
  }

  /** Deletes expired facts for real. Returns how many were removed. */
  sweep(): number {
    const now = this.now();
    let removed = 0;
    for (const [id, e] of this.entries) {
      if (this.isExpired(e, now)) { this.entries.delete(id); removed++; }
    }
    return removed;
  }

  private isExpired(e: Entry, now: number): boolean {
    return e.expiresAt !== undefined && now >= e.expiresAt;
  }

  private live(now: number): Entry[] {
    return [...this.entries.values()].filter((e) => !this.isExpired(e, now));
  }
}
