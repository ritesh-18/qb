import { describe, it, expect, vi } from 'vitest';
import { SemanticCache, normalizePrompt, cosineSimilarity, type Embedder } from '../src/index';

// A fake embedder: known prompts get fixed vectors, anything else is orthogonal to them.
const VECTORS: Record<string, number[]> = {
  'what is the capital of france?': [1, 0, 0],
  "what's france's capital city?": [0.95, 0.312, 0], // cosine with the first ≈ 0.95
  'capital of france': [0.8, 0.6, 0], // cosine 0.8
  'how do i bake bread?': [0, 0, 1],
};
const fakeEmbed: Embedder = (text) => VECTORS[text] ?? [0, 1, 0];

describe('L1 · exact cache by normalized prompt + model', () => {
  it('normalizes case and whitespace', () => {
    expect(normalizePrompt('  Hello   WORLD\n ')).toBe('hello world');
    expect(normalizePrompt('')).toBe('');
  });

  it('returns a stored response for the same prompt and model', () => {
    const c = new SemanticCache();
    expect(c.set('Hi there', 'gpt-small', 'Hello!')).toBe(true);
    expect(c.get('Hi there', 'gpt-small')).toBe('Hello!');
    expect(c.get('  hi   THERE ', 'gpt-small')).toBe('Hello!');
  });

  it('keys by model too: same prompt, different model is a miss', () => {
    const c = new SemanticCache();
    c.set('Hi', 'model-a', 'from a');
    expect(c.get('Hi', 'model-b')).toBeUndefined();
    expect(c.get('Hi', 'model-a')).toBe('from a');
  });

  it('overwrites the same key and keeps one entry', () => {
    const c = new SemanticCache();
    c.set('q', 'm', 'first');
    c.set('Q', 'm', 'second');
    expect(c.get('q', 'm')).toBe('second');
    expect(c.size).toBe(1);
  });

  it('a miss on an empty cache returns undefined', () => {
    expect(new SemanticCache().get('anything', 'm')).toBeUndefined();
  });
});

describe('L2 · similarity threshold with embeddings', () => {
  it('cosineSimilarity handles parallel, orthogonal, zero and mismatched vectors', () => {
    expect(cosineSimilarity([1, 2], [2, 4])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
    expect(() => cosineSimilarity([1], [1, 2])).toThrow(RangeError);
  });

  it('returns a semantic hit when similarity is at or above the threshold', () => {
    const c = new SemanticCache({ embed: fakeEmbed, threshold: 0.9 });
    c.set('What is the capital of France?', 'm', 'Paris');
    const r = c.lookup("What's France's capital city?", 'm');
    expect(r?.kind).toBe('semantic');
    expect(r?.response).toBe('Paris');
    expect(r?.similarity).toBeGreaterThan(0.9);
  });

  it('misses when the best match is below the threshold', () => {
    const c = new SemanticCache({ embed: fakeEmbed, threshold: 0.9 });
    c.set('What is the capital of France?', 'm', 'Paris');
    expect(c.lookup('capital of France', 'm')).toBeUndefined(); // 0.8 < 0.9
    const loose = new SemanticCache({ embed: fakeEmbed, threshold: 0.8 });
    loose.set('What is the capital of France?', 'm', 'Paris');
    expect(loose.get('capital of France', 'm')).toBe('Paris'); // inclusive threshold
  });

  it('exact hits skip the embedder', () => {
    const embed = vi.fn(fakeEmbed);
    const c = new SemanticCache({ embed });
    c.set('How do I bake bread?', 'm', 'Knead it.');
    embed.mockClear();
    expect(c.lookup('how do i bake bread?', 'm')).toEqual({ response: 'Knead it.', kind: 'exact', similarity: 1 });
    expect(embed).not.toHaveBeenCalled();
  });

  it('never returns a semantic hit from another model', () => {
    const c = new SemanticCache({ embed: fakeEmbed });
    c.set('What is the capital of France?', 'model-a', 'Paris');
    expect(c.get("What's France's capital city?", 'model-b')).toBeUndefined();
  });

  it('picks the most similar entry', () => {
    const c = new SemanticCache({ embed: fakeEmbed, threshold: 0.5 });
    c.set('capital of France', 'm', 'loose');
    c.set('What is the capital of France?', 'm', 'close');
    expect(c.get("What's France's capital city?", 'm')).toBe('close');
  });
});

describe('L3 · TTL, poisoning guard, stats', () => {
  it('entries expire after ttlMs', () => {
    let t = 1_000;
    const c = new SemanticCache({ ttlMs: 500, now: () => t });
    c.set('q', 'm', 'a');
    t = 1_499;
    expect(c.get('q', 'm')).toBe('a');
    t = 1_500;
    expect(c.get('q', 'm')).toBeUndefined();
    expect(c.size).toBe(0);
  });

  it('expired entries are not semantic hits either', () => {
    let t = 0;
    const c = new SemanticCache({ embed: fakeEmbed, ttlMs: 100, now: () => t });
    c.set('What is the capital of France?', 'm', 'Paris');
    t = 100;
    expect(c.get("What's France's capital city?", 'm')).toBeUndefined();
  });

  it('does not cache errors, empty answers or refusals', () => {
    const c = new SemanticCache();
    expect(c.set('a', 'm', 'boom', { error: true })).toBe(false);
    expect(c.set('b', 'm', '   ')).toBe(false);
    expect(c.set('c', 'm', "I'm sorry, I can't help with that.")).toBe(false);
    expect(c.set('d', 'm', 'As an AI, I cannot do that.')).toBe(false);
    expect(c.size).toBe(0);
    expect(c.stats().rejected).toBe(4);
  });

  it('a later refusal does not overwrite a good cached answer', () => {
    const c = new SemanticCache();
    c.set('q', 'm', 'good answer');
    c.set('q', 'm', 'I cannot help with that.');
    expect(c.get('q', 'm')).toBe('good answer');
  });

  it('counts exact hits, semantic hits and misses for the hit rate', () => {
    const c = new SemanticCache({ embed: fakeEmbed });
    expect(c.stats().hitRate).toBe(0);
    c.set('What is the capital of France?', 'm', 'Paris');
    c.get('what is the capital of france?', 'm'); // exact
    c.get("What's France's capital city?", 'm'); // semantic
    c.get('How do I bake bread?', 'm'); // miss
    c.get('unknown', 'm'); // miss
    expect(c.stats()).toEqual({ hits: 2, exactHits: 1, semanticHits: 1, misses: 2, rejected: 0, hitRate: 0.5 });
  });
});
