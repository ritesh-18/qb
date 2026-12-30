import type { Embedder } from './types';

/**
 * A deterministic stand-in for a real embedding model, used in development
 * and tests: each word is hashed into one of `dimensions` buckets and counted.
 * The vectors are NOT normalized (a longer text has a longer vector).
 */
export class HashEmbedder implements Embedder {
  constructor(readonly dimensions = 256) {}

  async embed(text: string): Promise<number[]> {
    const vector = new Array<number>(this.dimensions).fill(0);
    for (const word of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
      vector[fnv1a(word) % this.dimensions]! += 1;
    }
    return vector;
  }
}

function fnv1a(s: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Embeds many texts with at most `concurrency` requests in flight.
 * The result is in the same order as `texts`.
 */
export async function embedAll(embedder: Embedder, texts: string[], concurrency = 4): Promise<number[][]> {
  const results = new Array<number[]>(texts.length);
  let next = 0;

  async function worker(): Promise<void> {
    while (next < texts.length) {
      const vector = await embedder.embed(texts[next]!);
      results[next++] = vector;
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, texts.length) }, () => worker());
  await Promise.all(workers);
  return results;
}
