import { describe, it, expect } from 'vitest';
import {
  splitSentences,
  parseCitations,
  contentWords,
  overlapScore,
  verifyCitations,
  report,
  type Source,
} from '../src/index';

const sources: Source[] = [
  { id: 1, text: 'Paris is the capital and largest city of France.' },
  { id: 2, text: 'The Eiffel Tower was completed in 1889.' },
];
const answer =
  'Paris is the capital of France [1]. The Eiffel Tower was finished in 1889 [2]. ' +
  'It is 330 metres tall [2]. Rome is lovely [5]. Berlin is big.';

describe('L1 · parse [n] citations', () => {
  it('splits sentences on . ! ? followed by whitespace', () => {
    expect(splitSentences('One. Two! Three? Four')).toEqual(['One.', 'Two!', 'Three?', 'Four']);
    expect(splitSentences('   ')).toEqual([]);
  });

  it('keeps a citation that comes after the full stop with its sentence', () => {
    expect(splitSentences('Paris is in France. [1] It is big [2].')).toEqual([
      'Paris is in France. [1]',
      'It is big [2].',
    ]);
  });

  it('extracts citations per sentence and strips the markers from the text', () => {
    expect(parseCitations('Paris is the capital of France [1]. It has the Louvre [2][3].')).toEqual([
      { index: 0, text: 'Paris is the capital of France.', citations: [1] },
      { index: 1, text: 'It has the Louvre.', citations: [2, 3] },
    ]);
  });

  it('handles grouped citations, repeats and sentences without citations', () => {
    expect(parseCitations('A and B [1, 2] [2]. No source here.')).toEqual([
      { index: 0, text: 'A and B.', citations: [1, 2] },
      { index: 1, text: 'No source here.', citations: [] },
    ]);
  });

  it('an empty answer has no sentences', () => {
    expect(parseCitations('')).toEqual([]);
  });
});

describe('L2 · verify ids exist and text overlap supports the sentence', () => {
  it('contentWords lowercases, drops stopwords and repeats', () => {
    expect(contentWords('The Tower is the tallest tower in Paris')).toEqual(['tower', 'tallest', 'paris']);
  });

  it('overlapScore is the share of the sentence words found in the source', () => {
    expect(overlapScore('Paris is the capital of France.', sources[0]!.text)).toBe(1);
    expect(overlapScore('The Eiffel Tower was finished in 1889.', sources[1]!.text)).toBe(0.75);
    expect(overlapScore('It is.', 'anything')).toBe(0); // no content words
  });

  it('marks sentences supported when the best cited source reaches the threshold', () => {
    const checks = verifyCitations(answer, sources);
    expect(checks.map((c) => c.supported)).toEqual([true, true, false, false, false]);
    expect(checks[1]).toMatchObject({ bestScore: 0.75, bestSourceId: 2, missingIds: [] });
  });

  it('reports cited ids that do not exist', () => {
    const checks = verifyCitations(answer, sources);
    expect(checks[3]).toMatchObject({ citations: [5], missingIds: [5], bestScore: 0, bestSourceId: null });
  });

  it('uses the best of several cited sources', () => {
    const [c] = verifyCitations('Paris is the capital of France [2][1].', sources);
    expect(c).toMatchObject({ bestSourceId: 1, bestScore: 1, supported: true });
  });

  it('threshold is configurable and validated', () => {
    expect(verifyCitations(answer, sources, { threshold: 0.8 })[1]!.supported).toBe(false);
    expect(() => verifyCitations(answer, sources, { threshold: 2 })).toThrow(RangeError);
  });
});

describe('L3 · report unsupported sentences with scores', () => {
  it('lists every unsupported sentence with a reason and score', () => {
    const r = report(answer, sources);
    expect(r.unsupported).toEqual([
      { index: 2, text: 'It is 330 metres tall.', bestScore: 0, reason: 'low-overlap' },
      { index: 3, text: 'Rome is lovely.', bestScore: 0, reason: 'missing-source' },
      { index: 4, text: 'Berlin is big.', bestScore: 0, reason: 'no-citation' },
    ]);
    expect(r.sentences).toHaveLength(5);
  });

  it('supportRate counts uncited sentences only when citations are required', () => {
    expect(report(answer, sources).supportRate).toBeCloseTo(2 / 5, 12);
    const loose = report(answer, sources, { requireCitation: false });
    expect(loose.supportRate).toBeCloseTo(2 / 4, 12);
    expect(loose.unsupported.map((u) => u.reason)).toEqual(['low-overlap', 'missing-source']);
  });

  it('partial overlap below the threshold is low-overlap with its score', () => {
    const text = 'The tower opened in Paris in 1889 to crowds [2].';
    // content words: tower, opened, paris, 1889, crowds → tower and 1889 are in source 2 → 2/5
    expect(report(text, sources).unsupported).toEqual([
      { index: 0, text: 'The tower opened in Paris in 1889 to crowds.', bestScore: 0.4, reason: 'low-overlap' },
    ]);
    expect(report(text, sources, { threshold: 0.4 }).unsupported).toHaveLength(0); // the threshold is inclusive
  });

  it('a fully supported answer has rate 1 and nothing unsupported', () => {
    const r = report('Paris is the capital of France [1].', sources);
    expect(r).toMatchObject({ unsupported: [], supportRate: 1 });
  });

  it('an empty answer has rate 1', () => {
    expect(report('', sources)).toEqual({ sentences: [], unsupported: [], supportRate: 1 });
  });
});
