import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StreamCache } from '../src/index';

const flush = () => new Promise<void>((r) => setImmediate(r));

async function collect(it: AsyncIterable<string>): Promise<string[]> {
  const out: string[] = [];
  for await (const c of it) out.push(c);
  return out;
}

/** A fake LLM stream that yields the given chunks, optionally failing after `failAfter` chunks. */
function fake(chunks: string[], failAfter?: number) {
  return async function* () {
    for (let i = 0; i < chunks.length; i++) {
      if (i === failAfter) throw new Error('upstream reset');
      await Promise.resolve();
      yield chunks[i]!;
    }
  };
}

/** A stream the test controls by hand. */
class Channel {
  private items: Array<{ v?: string; err?: Error; end?: true }> = [];
  private wake: (() => void) | undefined;
  push(v: string) { this.items.push({ v }); this.wake?.(); }
  fail(err: Error) { this.items.push({ err }); this.wake?.(); }
  end() { this.items.push({ end: true }); this.wake?.(); }
  async *iter(): AsyncGenerator<string> {
    for (;;) {
      while (this.items.length === 0) await new Promise<void>((r) => { this.wake = r; });
      const x = this.items.shift()!;
      if (x.err) throw x.err;
      if (x.end) return;
      yield x.v!;
    }
  }
}

let t: number;
beforeEach(() => { t = 0; });

describe('L1 · record and replay', () => {
  it('passes chunks through on the first call', async () => {
    const source = vi.fn(fake(['Hel', 'lo', '!']));
    const cache = new StreamCache({ source });
    expect(await collect(cache.stream('hi'))).toEqual(['Hel', 'lo', '!']);
    expect(source).toHaveBeenCalledWith('hi');
  });

  it('replays the same chunks later without calling the source again', async () => {
    const source = vi.fn(fake(['a', 'b']));
    const cache = new StreamCache({ source });
    await collect(cache.stream('p'));
    expect(await collect(cache.stream('p'))).toEqual(['a', 'b']);
    expect(source).toHaveBeenCalledTimes(1);
    expect(cache.stats()).toEqual({ hits: 1, misses: 1, shared: 0, failures: 0 });
  });

  it('different prompts are cached separately; a key function can merge them', async () => {
    const source = vi.fn((p: string) => fake([p.toUpperCase()])());
    const cache = new StreamCache({ source });
    expect(await collect(cache.stream('x'))).toEqual(['X']);
    expect(await collect(cache.stream('y'))).toEqual(['Y']);
    const normalised = new StreamCache({ source, key: (p) => p.trim().toLowerCase() });
    await collect(normalised.stream('Hello'));
    expect(await collect(normalised.stream('  hello '))).toEqual(['HELLO']);
    expect(source).toHaveBeenCalledTimes(3);
  });

  it('an empty stream is cached too', async () => {
    const source = vi.fn(fake([]));
    const cache = new StreamCache({ source });
    expect(await collect(cache.stream('p'))).toEqual([]);
    expect(await collect(cache.stream('p'))).toEqual([]);
    expect(source).toHaveBeenCalledTimes(1);
  });
});

describe('L2 · concurrent identical requests share one stream', () => {
  it('two concurrent readers get the same chunks from one upstream call', async () => {
    const source = vi.fn(fake(['a', 'b', 'c']));
    const cache = new StreamCache({ source });
    const [x, y] = await Promise.all([collect(cache.stream('p')), collect(cache.stream('p'))]);
    expect(x).toEqual(['a', 'b', 'c']);
    expect(y).toEqual(['a', 'b', 'c']);
    expect(source).toHaveBeenCalledTimes(1);
    expect(cache.stats()).toMatchObject({ misses: 1, shared: 1 });
  });

  it('a late joiner first gets what was already streamed, then the live chunks', async () => {
    const ch = new Channel();
    const cache = new StreamCache({ source: () => ch.iter() });
    const first = collect(cache.stream('p'));
    ch.push('a');
    ch.push('b');
    await flush();
    const second = collect(cache.stream('p'));
    ch.push('c');
    ch.end();
    expect(await first).toEqual(['a', 'b', 'c']);
    expect(await second).toEqual(['a', 'b', 'c']);
  });

  it('a reader that stops early does not stop the others, and the result is still cached', async () => {
    const source = vi.fn(fake(['1', '2', '3', '4']));
    const cache = new StreamCache({ source });
    const quitter = (async () => {
      const got: string[] = [];
      for await (const c of cache.stream('p')) { got.push(c); if (got.length === 1) break; }
      return got;
    })();
    const stayer = collect(cache.stream('p'));
    expect(await quitter).toEqual(['1']);
    expect(await stayer).toEqual(['1', '2', '3', '4']);
    expect(await collect(cache.stream('p'))).toEqual(['1', '2', '3', '4']);
    expect(source).toHaveBeenCalledTimes(1);
  });

  it('a stream keeps going to the end even if its only reader stops', async () => {
    const source = vi.fn(fake(['a', 'b', 'c']));
    const cache = new StreamCache({ source });
    for await (const _ of cache.stream('p')) break;
    await flush();
    expect(await collect(cache.stream('p'))).toEqual(['a', 'b', 'c']);
    expect(cache.stats()).toMatchObject({ misses: 1, hits: 1 });
  });
});

describe('L3 · partial failures and TTL', () => {
  it('every reader gets the chunks before the failure, then the same error', async () => {
    const cache = new StreamCache({ source: fake(['a', 'b', 'c'], 2) });
    const seen: string[][] = [[], []];
    const read = async (n: number) => { for await (const c of cache.stream('p')) seen[n]!.push(c); };
    const results = await Promise.allSettled([read(0), read(1)]);
    expect(seen).toEqual([['a', 'b'], ['a', 'b']]);
    for (const r of results) {
      expect(r.status).toBe('rejected');
      expect((r as PromiseRejectedResult).reason.message).toBe('upstream reset');
    }
    expect(cache.stats().failures).toBe(1);
  });

  it('a failed stream is not cached: the next request calls the source again', async () => {
    let calls = 0;
    const cache = new StreamCache({ source: () => (++calls === 1 ? fake(['a', 'b'], 1)() : fake(['ok'])()) });
    await expect(collect(cache.stream('p'))).rejects.toThrow(/upstream reset/);
    expect(cache.size()).toBe(0);
    expect(await collect(cache.stream('p'))).toEqual(['ok']);
    expect(calls).toBe(2);
  });

  it('a source that throws synchronously is a failure too', async () => {
    const cache = new StreamCache({ source: () => { throw new Error('bad request'); } });
    await expect(collect(cache.stream('p'))).rejects.toThrow(/bad request/);
    expect(cache.stats()).toMatchObject({ misses: 1, failures: 1 });
  });

  it('completed entries expire ttlMs after they finished', async () => {
    const source = vi.fn(fake(['a']));
    const cache = new StreamCache({ source, now: () => t, ttlMs: 1000 });
    t = 50;
    await collect(cache.stream('p'));
    t = 1049;
    await collect(cache.stream('p'));
    expect(source).toHaveBeenCalledTimes(1);
    t = 1050;
    expect(cache.size()).toBe(0);
    await collect(cache.stream('p'));
    expect(source).toHaveBeenCalledTimes(2);
    expect(cache.stats()).toEqual({ hits: 1, misses: 2, shared: 0, failures: 0 });
  });

  it('a stream that is still live never expires, however long it runs', async () => {
    const ch = new Channel();
    const source = vi.fn(() => ch.iter());
    const cache = new StreamCache({ source, now: () => t, ttlMs: 10 });
    const first = collect(cache.stream('p'));
    ch.push('a');
    t = 10_000;
    const second = collect(cache.stream('p'));
    ch.end();
    expect(await first).toEqual(['a']);
    expect(await second).toEqual(['a']);
    expect(source).toHaveBeenCalledTimes(1);
  });

  it('size counts completed entries and clear empties the cache', async () => {
    const source = vi.fn((p: string) => fake([p])());
    const cache = new StreamCache({ source });
    await collect(cache.stream('a'));
    await collect(cache.stream('b'));
    expect(cache.size()).toBe(2);
    cache.clear();
    expect(cache.size()).toBe(0);
    await collect(cache.stream('a'));
    expect(source).toHaveBeenCalledTimes(3);
  });
});
