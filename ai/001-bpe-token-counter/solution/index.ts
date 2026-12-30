export type Message = { role: 'system' | 'user' | 'assistant'; content: string };

const PER_MESSAGE = 4;
const REPLY_PRIMER = 3;
const key = (a: number, b: number) => a * 1_000_003 + b; // unique for ids < 1e6

/** Replace every non-overlapping (a, b) pair, left to right, with `id`. */
function mergePair(ids: number[], a: number, b: number, id: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < ids.length; i++) {
    if (i < ids.length - 1 && ids[i] === a && ids[i + 1] === b) {
      out.push(id);
      i++;
    } else {
      out.push(ids[i]!);
    }
  }
  return out;
}

export class BPETokenizer {
  private readonly _merges: Array<readonly [number, number]>;
  private readonly rank = new Map<number, number>(); // pair key -> merge index
  private readonly bytesOf: Uint8Array[] = []; // token id -> its bytes
  private readonly cache = new Map<string, number>();
  private hits = 0;
  private misses = 0;

  constructor(merges: Array<[number, number]>) {
    this._merges = merges.map(([a, b]) => [a, b] as const);
    for (let i = 0; i < 256; i++) this.bytesOf.push(Uint8Array.of(i));
    this._merges.forEach(([a, b], i) => {
      const left = this.bytesOf[a];
      const right = this.bytesOf[b];
      if (!left || !right) throw new RangeError(`merge ${i} uses unknown token`);
      const joined = new Uint8Array(left.length + right.length);
      joined.set(left);
      joined.set(right, left.length);
      this.bytesOf.push(joined);
      this.rank.set(key(a, b), i);
    });
  }

  static train(corpus: string, vocabSize: number): BPETokenizer {
    if (!Number.isInteger(vocabSize) || vocabSize < 256) throw new RangeError('vocabSize must be >= 256');
    let ids = Array.from(new TextEncoder().encode(corpus));
    const merges: Array<[number, number]> = [];
    while (256 + merges.length < vocabSize) {
      // Count pairs; Map preserves first-seen order, which gives our tie-break.
      const counts = new Map<number, { a: number; b: number; n: number }>();
      for (let i = 0; i < ids.length - 1; i++) {
        const a = ids[i]!, b = ids[i + 1]!;
        const k = key(a, b);
        const c = counts.get(k);
        if (c) c.n++;
        else counts.set(k, { a, b, n: 1 });
      }
      let best: { a: number; b: number; n: number } | undefined;
      for (const c of counts.values()) if (!best || c.n > best.n) best = c;
      if (!best || best.n < 2) break;
      const id = 256 + merges.length;
      merges.push([best.a, best.b]);
      ids = mergePair(ids, best.a, best.b, id);
    }
    return new BPETokenizer(merges);
  }

  get merges(): ReadonlyArray<readonly [number, number]> {
    return this._merges;
  }

  get vocabSize(): number {
    return 256 + this._merges.length;
  }

  encode(text: string): number[] {
    let ids = Array.from(new TextEncoder().encode(text));
    while (ids.length >= 2) {
      // Find the adjacent pair with the lowest merge rank.
      let bestRank = Infinity;
      let bestPair: [number, number] | undefined;
      for (let i = 0; i < ids.length - 1; i++) {
        const r = this.rank.get(key(ids[i]!, ids[i + 1]!));
        if (r !== undefined && r < bestRank) {
          bestRank = r;
          bestPair = [ids[i]!, ids[i + 1]!];
        }
      }
      if (!bestPair) break;
      ids = mergePair(ids, bestPair[0], bestPair[1], 256 + bestRank);
    }
    return ids;
  }

  decode(ids: number[]): string {
    const parts = ids.map((id) => {
      const b = this.bytesOf[id];
      if (!b) throw new RangeError(`unknown token id ${id}`);
      return b;
    });
    const total = parts.reduce((n, p) => n + p.length, 0);
    const out = new Uint8Array(total);
    let off = 0;
    for (const p of parts) { out.set(p, off); off += p.length; }
    return new TextDecoder().decode(out);
  }

  count(text: string): number {
    const cached = this.cache.get(text);
    if (cached !== undefined) { this.hits++; return cached; }
    this.misses++;
    const n = this.encode(text).length;
    this.cache.set(text, n);
    return n;
  }

  countMessages(messages: Message[]): number {
    return messages.reduce((n, m) => n + this.count(m.content) + PER_MESSAGE, REPLY_PRIMER);
  }

  fitToBudget(messages: Message[], maxTokens: number): Message[] {
    if (messages.length === 0) return [];
    const lastIndex = messages.length - 1;
    const cost = (m: Message) => this.count(m.content) + PER_MESSAGE;
    // Messages we must keep: every system message + the last one.
    const mustKeep = new Set<number>([lastIndex]);
    messages.forEach((m, i) => { if (m.role === 'system') mustKeep.add(i); });
    let total = REPLY_PRIMER;
    for (const i of mustKeep) total += cost(messages[i]!);
    if (total > maxTokens) throw new Error(`system + last message exceed the budget (${total} > ${maxTokens})`);
    // Add optional messages from newest to oldest while they fit.
    const keep = new Set(mustKeep);
    for (let i = lastIndex - 1; i >= 0; i--) {
      if (keep.has(i)) continue;
      const c = cost(messages[i]!);
      if (total + c > maxTokens) break; // stop: dropping a newer one to keep an older one would break the conversation
      total += c;
      keep.add(i);
    }
    return messages.filter((_, i) => keep.has(i));
  }

  cacheStats(): { hits: number; misses: number } {
    return { hits: this.hits, misses: this.misses };
  }
}
