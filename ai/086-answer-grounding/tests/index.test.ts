import { describe, it, expect } from 'vitest';
import { splitSentences, contentWords, sentenceSupport, checkGrounding, extractNumbers, extractEntities } from '../src/index';

const sources = [
  'Acme Corp was founded in 2015 in Pune. It has 1,200 employees.',
  'The refund window is 30 days. Refunds are processed within 5 business days.',
];

describe('L1 · sentence overlap score', () => {
  it('splits sentences on . ! ? followed by whitespace, keeping decimals whole', () => {
    expect(splitSentences('Hi there. Price is 3.5 dollars!  Ok?')).toEqual(['Hi there.', 'Price is 3.5 dollars!', 'Ok?']);
    expect(splitSentences('   ')).toEqual([]);
  });

  it('content words are lowercase, unique and without stopwords', () => {
    expect(contentWords('The Refund window is the REFUND window.')).toEqual(['refund', 'window']);
    expect(contentWords('It costs 1,200 or 3.5 units')).toEqual(['costs', '1200', '3.5', 'units']);
  });

  it('scores the share of a sentence\'s content words found in one source sentence', () => {
    expect(sentenceSupport('The refund window is 30 days.', sources)).toBe(1);
    expect(sentenceSupport('Refunds take forever to arrive.', sources)).toBe(0.25);
  });

  it('compares with single source sentences, not whole documents', () => {
    // acme / employees / processed / refunds each appear somewhere, but at most 2 in one sentence
    expect(sentenceSupport('Acme employees processed refunds.', sources)).toBe(0.5);
  });

  it('a sentence with no content words is supported; no sources means no support', () => {
    expect(sentenceSupport('It is.', sources)).toBe(1);
    expect(sentenceSupport('Refund window', [])).toBe(0);
  });

  it('checkGrounding reports per sentence, the mean score and the overall result', () => {
    const r = checkGrounding('The refund window is 30 days. Refunds take forever to arrive.', sources);
    expect(r.sentences.map((s) => [s.score, s.supported])).toEqual([[1, true], [0.25, false]]);
    expect(r.score).toBeCloseTo(0.625);
    expect(r.grounded).toBe(false);
    expect(checkGrounding('Refunds take forever to arrive.', sources, { threshold: 0.25 }).grounded).toBe(true);
  });

  it('an empty answer is trivially grounded', () => {
    expect(checkGrounding('', sources)).toMatchObject({ sentences: [], score: 1, grounded: true });
  });
});

describe('L2 · numeric claims', () => {
  it('extracts numbers with commas, decimals and percents, but not inside words', () => {
    const nums = extractNumbers('We had 1,200 users, 45% growth and $3.50 each in 2023. Version v2 and 5th place.');
    expect(nums.map((n) => n.raw)).toEqual(['1,200', '45%', '3.50', '2023']);
    expect(nums.map((n) => n.value)).toEqual([1200, 45, 3.5, 2023]);
  });

  it('numbers are matched by value, so 1200 is supported by 1,200', () => {
    const r = checkGrounding('Acme has 1200 employees.', sources);
    expect(r.sentences[0]!.unsupportedNumbers).toEqual([]);
    expect(r.grounded).toBe(true);
  });

  it('a wrong number makes a sentence unsupported even with full word overlap', () => {
    const r = checkGrounding('The refund window is 45 days.', sources);
    expect(r.sentences[0]!.score).toBe(0.75);
    expect(r.sentences[0]!.unsupportedNumbers).toEqual(['45']);
    expect(r.sentences[0]!.supported).toBe(false);
    expect(r.grounded).toBe(false);
  });

  it('collects unique unsupported numbers across the answer', () => {
    const r = checkGrounding('Refunds take 7 days. Really 7 days. Or 30 days.', sources, { threshold: 0 });
    expect(r.unsupportedNumbers).toEqual(['7']);
  });
});

describe('L3 · hallucinated entities', () => {
  it('extracts multi-word capitalised names and skips ambiguous sentence starts', () => {
    const e = extractEntities('Acme Corp opened an office in New York. The Globex Group, Acme Corp and I met. Refunds are fast.');
    expect(e).toEqual(['Acme Corp', 'New York', 'Globex Group']);
  });

  it('flags names that never appear in the sources', () => {
    const r = checkGrounding('Acme Corp was founded in Pune by Ravi Kumar.', sources);
    expect(r.unsupportedEntities).toEqual(['Ravi Kumar']);
    expect(r.sentences[0]!.supported).toBe(false);
    expect(r.grounded).toBe(false);
  });

  it('matches names case-insensitively and as whole words only', () => {
    expect(checkGrounding('Founded in 2015 by ACME CORP.', sources).unsupportedEntities).toEqual([]);
    expect(checkGrounding('It was founded in Pun in 2015.', sources).unsupportedEntities).toEqual(['Pun']);
  });

  it('a fully supported answer is grounded', () => {
    const r = checkGrounding('Acme Corp was founded in 2015 in Pune. Refunds are processed within 5 business days.', sources);
    expect(r.grounded).toBe(true);
    expect(r.unsupportedEntities).toEqual([]);
    expect(r.unsupportedNumbers).toEqual([]);
  });
});
