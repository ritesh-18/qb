export type ChunkKind = 'word' | 'number' | 'punct' | 'space';

// ---------- L1: ASCII classes ----------

// Optional leading space + letters | digits | other symbols; whitespace that isn't the space before a word.
const BASIC = / ?[A-Za-z]+| ?[0-9]+| ?[^\sA-Za-z0-9]+|\s+(?!\S)|\s+/g;

export function splitBasic(text: string): string[] {
  return text.match(BASIC) ?? [];
}

export function classify(chunk: string): ChunkKind {
  if (chunk.length === 0) throw new RangeError('empty chunk');
  const body = chunk.trimStart();
  if (body === '') return 'space';
  if (/^\p{L}/u.test(body)) return 'word';
  if (/^\p{N}/u.test(body)) return 'number';
  return 'punct';
}

// ---------- L2: contractions + Unicode ----------

// Letters include combining marks (\p{M}) so Hindi words with vowel signs, and "e" + accent, stay whole.
const GPT = /'(?:s|t|re|ve|m|ll|d)| ?[\p{L}\p{M}]+| ?\p{N}+| ?[^\s\p{L}\p{M}\p{N}]+|\s+(?!\S)|\s+/giu;

export function splitGPT(text: string): string[] {
  return text.match(GPT) ?? [];
}

// ---------- L3: vocab encoder with byte fallback and a word cache ----------

const enc = new TextEncoder();

export class ChunkEncoder {
  private readonly ids = new Map<string, number>();
  private readonly strings: string[];
  private readonly maxLen: number;
  private readonly cacheSize: number;
  private readonly cache = new Map<string, number[]>();
  private hits = 0;
  private misses = 0;

  constructor(vocab: string[], opts: { cacheSize?: number } = {}) {
    const cacheSize = opts.cacheSize ?? 10_000;
    if (!Number.isInteger(cacheSize) || cacheSize < 1) throw new RangeError('cacheSize must be a positive integer');
    vocab.forEach((s, i) => {
      if (s === '') throw new RangeError('vocab entries must be non-empty');
      if (this.ids.has(s)) throw new RangeError(`duplicate vocab entry: ${s}`);
      this.ids.set(s, 256 + i);
    });
    this.strings = [...vocab];
    this.maxLen = vocab.reduce((m, s) => Math.max(m, s.length), 0);
    this.cacheSize = cacheSize;
  }

  /** Greedy longest match against the vocab; characters with no match fall back to their UTF-8 bytes. */
  encodeChunk(chunk: string): number[] {
    const out: number[] = [];
    let i = 0;
    while (i < chunk.length) {
      let matched = 0;
      for (let len = Math.min(this.maxLen, chunk.length - i); len > 0; len--) {
        const id = this.ids.get(chunk.slice(i, i + len));
        if (id !== undefined) {
          out.push(id);
          matched = len;
          break;
        }
      }
      if (matched === 0) {
        const cp = chunk.codePointAt(i)!;
        const ch = String.fromCodePoint(cp); // a whole code point, never half a surrogate pair
        out.push(...enc.encode(ch));
        matched = ch.length;
      }
      i += matched;
    }
    return out;
  }

  encode(text: string): number[] {
    const out: number[] = [];
    for (const chunk of splitGPT(text)) {
      let ids = this.cache.get(chunk);
      if (ids) {
        this.hits++;
      } else {
        this.misses++;
        ids = this.encodeChunk(chunk);
        this.cache.set(chunk, ids);
        if (this.cache.size > this.cacheSize) this.cache.delete(this.cache.keys().next().value!); // oldest first
      }
      out.push(...ids);
    }
    return out;
  }

  count(text: string): number {
    return this.encode(text).length;
  }

  decode(ids: number[]): string {
    const bytes: number[] = [];
    for (const id of ids) {
      if (Number.isInteger(id) && id >= 0 && id < 256) bytes.push(id);
      else {
        const s = this.strings[id - 256];
        if (s === undefined) throw new RangeError(`unknown token id ${id}`);
        bytes.push(...enc.encode(s));
      }
    }
    return new TextDecoder().decode(Uint8Array.from(bytes)); // decode once, after joining all bytes
  }

  cacheStats(): { hits: number; misses: number; size: number } {
    return { hits: this.hits, misses: this.misses, size: this.cache.size };
  }
}
