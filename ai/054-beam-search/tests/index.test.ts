import { describe, it, expect, vi } from 'vitest';
import { greedyDecode, beamSearch, type NextTokenModel } from '../src/index';

// Vocabulary: 0 = EOS, 1 = A, 2 = B, 3 = C
const EOS = 0, A = 1, B = 2, C = 3;
const VOCAB = 4;

/**
 * A mock language model defined by a table: generated-prefix → probabilities over the vocabulary.
 * Prefixes not in the table end the sentence (EOS with probability 1). The prompt is ignored
 * except for its length, so we can strip it off.
 */
function tableModel(table: Record<string, Partial<Record<number, number>>>, promptLen = 0): NextTokenModel {
  return vi.fn((tokens: readonly number[]) => {
    const key = tokens.slice(promptLen).join(',');
    const row = table[key] ?? { [EOS]: 1 };
    return Array.from({ length: VOCAB }, (_, t) => Math.log(row[t] ?? 0));
  });
}

// Greedy takes A (0.5) but the best full sentence is "B" (0.4 × 0.9 = 0.36 > 0.5 × 0.4 = 0.2).
const trap = () =>
  tableModel({
    '': { [A]: 0.5, [B]: 0.4, [EOS]: 0.1 },
    '1': { [B]: 0.4, [C]: 0.3, [EOS]: 0.3 },
    '1,2': { [EOS]: 1 },
    '2': { [EOS]: 0.9, [A]: 0.1 },
  });

describe('L1 · greedy decoding', () => {
  it('picks the most likely token each step and stops at EOS (not included)', () => {
    expect(greedyDecode(trap(), [], { maxTokens: 10, eosId: EOS })).toEqual([A, B]);
  });

  it('passes prompt + generated tokens to the model', () => {
    const model = tableModel({ '': { [C]: 1 }, '3': { [EOS]: 1 } }, 2);
    expect(greedyDecode(model, [9, 9], { maxTokens: 5, eosId: EOS })).toEqual([C]);
    expect(model).toHaveBeenNthCalledWith(1, [9, 9]);
    expect(model).toHaveBeenNthCalledWith(2, [9, 9, C]);
  });

  it('stops at maxTokens, and maxTokens 0 never calls the model', () => {
    const model = tableModel({ '': { [A]: 1 }, '1': { [A]: 1 }, '1,1': { [A]: 1 }, '1,1,1': { [A]: 1 } });
    expect(greedyDecode(model, [], { maxTokens: 3, eosId: EOS })).toEqual([A, A, A]);
    expect(model).toHaveBeenCalledTimes(3);
    const m2 = tableModel({});
    expect(greedyDecode(m2, [], { maxTokens: 0, eosId: EOS })).toEqual([]);
    expect(m2).not.toHaveBeenCalled();
  });

  it('breaks ties by the lowest token id', () => {
    const model = tableModel({ '': { [B]: 0.5, [C]: 0.5 } });
    expect(greedyDecode(model, [], { maxTokens: 5, eosId: EOS })).toEqual([B]);
  });

  it('rejects a negative maxTokens', () => {
    expect(() => greedyDecode(trap(), [], { maxTokens: -1, eosId: EOS })).toThrow(RangeError);
  });
});

describe('L2 · beam search with length normalisation', () => {
  it('finds the sentence greedy misses', () => {
    const [best, second] = beamSearch(trap(), [], { beamWidth: 2, maxTokens: 10, eosId: EOS, lengthPenalty: 0 });
    expect(best!.tokens).toEqual([B]);
    expect(best!.logProb).toBeCloseTo(Math.log(0.36), 10);
    expect(best!.finished).toBe(true);
    expect(best!.length).toBe(2); // B + EOS
    expect(second!.tokens).toEqual([A, B]);
  });

  it('beamWidth 1 behaves like greedy', () => {
    const [h] = beamSearch(trap(), [], { beamWidth: 1, maxTokens: 10, eosId: EOS });
    expect(h!.tokens).toEqual(greedyDecode(trap(), [], { maxTokens: 10, eosId: EOS }));
  });

  // "" ends now with p=0.5, or "A A A" ends with p = 0.5 × 0.9 × 0.9 = 0.405.
  const shortVsLong = () =>
    tableModel({
      '': { [EOS]: 0.5, [A]: 0.5 },
      '1': { [A]: 0.9, [EOS]: 0.1 },
      '1,1': { [A]: 0.9, [EOS]: 0.1 },
      '1,1,1': { [EOS]: 1 },
    });

  it('without normalisation (alpha 0) the shortest output wins', () => {
    const [best] = beamSearch(shortVsLong(), [], { beamWidth: 2, maxTokens: 10, eosId: EOS, lengthPenalty: 0 });
    expect(best!.tokens).toEqual([]);
    expect(best!.score).toBeCloseTo(Math.log(0.5), 10);
  });

  it('with alpha 1 (the default) the score is logProb / length and the long output wins', () => {
    const [best] = beamSearch(shortVsLong(), [], { beamWidth: 2, maxTokens: 10, eosId: EOS });
    expect(best!.tokens).toEqual([A, A, A]);
    expect(best!.length).toBe(4);
    expect(best!.score).toBeCloseTo(Math.log(0.405) / 4, 10);
  });

  it('hypotheses cut by maxTokens are returned as unfinished', () => {
    const model = tableModel({ '': { [A]: 1 }, '1': { [A]: 1 }, '1,1': { [A]: 1 } });
    const [h] = beamSearch(model, [], { beamWidth: 2, maxTokens: 2, eosId: EOS });
    expect(h).toEqual({ tokens: [A, A], logProb: 0, length: 2, score: 0, finished: false });
  });

  it('results are sorted by score and respect beamWidth', () => {
    const hs = beamSearch(trap(), [], { beamWidth: 3, maxTokens: 10, eosId: EOS, lengthPenalty: 0 });
    expect(hs.length).toBeLessThanOrEqual(3);
    for (let i = 1; i < hs.length; i++) expect(hs[i - 1]!.score).toBeGreaterThanOrEqual(hs[i]!.score);
  });

  it('rejects bad options', () => {
    expect(() => beamSearch(trap(), [], { beamWidth: 0, maxTokens: 5, eosId: EOS })).toThrow(RangeError);
    expect(() => beamSearch(trap(), [], { beamWidth: 2, maxTokens: 5, eosId: EOS, numReturn: 3 })).toThrow(RangeError);
  });
});

describe('L3 · stop sequences, n-best and diversity', () => {
  it('greedy stops on a stop sequence and removes it from the output', () => {
    const model = tableModel({ '': { [A]: 1 }, '1': { [B]: 1 }, '1,2': { [C]: 1 }, '1,2,3': { [A]: 1 } });
    expect(greedyDecode(model, [], { maxTokens: 10, eosId: EOS, stopSequences: [[B, C]] })).toEqual([A]);
  });

  it('beam search finishes a hypothesis on a stop sequence and trims it', () => {
    const model = tableModel({ '': { [A]: 1 }, '1': { [B]: 1 }, '1,2': { [C]: 1 }, '1,2,3': { [A]: 1 } });
    const [h] = beamSearch(model, [], { beamWidth: 1, maxTokens: 10, eosId: EOS, stopSequences: [[C], [9, 9]] });
    expect(h).toMatchObject({ tokens: [A, B], length: 3, finished: true });
  });

  it('numReturn limits the n-best list', () => {
    const hs = beamSearch(trap(), [], { beamWidth: 3, maxTokens: 10, eosId: EOS, lengthPenalty: 0, numReturn: 1 });
    expect(hs.map((h) => h.tokens)).toEqual([[B]]);
  });

  it('removes duplicate outputs, keeping the better-scoring one', () => {
    // "A" can end with EOS (0.6 × 0.6) or with the stop token C (0.6 × 0.4): both print as [A].
    const model = tableModel({ '': { [A]: 0.6, [B]: 0.4 }, '1': { [EOS]: 0.6, [C]: 0.4 }, '2': { [EOS]: 1 } });
    const hs = beamSearch(model, [], { beamWidth: 3, maxTokens: 5, eosId: EOS, lengthPenalty: 0, stopSequences: [[C]] });
    expect(hs.map((h) => h.tokens)).toEqual([[B], [A]]);
    expect(hs[1]!.logProb).toBeCloseTo(Math.log(0.36), 10);
  });

  // Both first tokens are equally likely, and both beams then prefer C.
  const sameNext = () =>
    tableModel({ '': { [A]: 0.5, [B]: 0.5 }, '1': { [C]: 0.6, [A]: 0.4 }, '2': { [C]: 0.6, [B]: 0.4 } });

  it('without a diversity penalty, both beams pick the same next token', () => {
    const hs = beamSearch(sameNext(), [], { beamWidth: 2, maxTokens: 2, eosId: EOS });
    expect(hs.map((h) => h.tokens)).toEqual([[A, C], [B, C]]);
  });

  it('a diversity penalty pushes the second beam to a different token', () => {
    const hs = beamSearch(sameNext(), [], { beamWidth: 2, maxTokens: 2, eosId: EOS, diversityPenalty: 1 });
    expect(hs.map((h) => h.tokens)).toEqual([[A, C], [A, A]]);
    // the stored logProb is the real one, not the penalised one
    expect(hs[1]!.logProb).toBeCloseTo(Math.log(0.5 * 0.4), 10);
  });
});
