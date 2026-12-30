import { describe, it, expect, beforeEach } from 'vitest';
import { tokenize, NaiveBayes } from '../src/index';

const docs = [
  'Win money now!',
  'Free money offer',
  'Win a FREE prize now',
  'Meeting at noon',
  'Lunch at noon tomorrow',
  'Project meeting notes',
];
const labels = ['spam', 'spam', 'spam', 'ham', 'ham', 'ham'];
// vocabulary: 14 words. spam has 11 tokens, ham has 10.

describe('L1 · multinomial Naive Bayes with Laplace smoothing', () => {
  let nb: NaiveBayes;
  beforeEach(() => { nb = new NaiveBayes().fit(docs, labels); });

  it('tokenize lowercases and keeps runs of letters and digits (any script)', () => {
    expect(tokenize('Win $100 NOW!!')).toEqual(['win', '100', 'now']);
    expect(tokenize('नमस्ते duniya, café')).toEqual(['नमस्ते', 'duniya', 'café']);
    expect(tokenize('  ...  ')).toEqual([]);
  });

  it('learns classes (sorted), priors and the vocabulary', () => {
    expect(nb.classes).toEqual(['ham', 'spam']);
    expect(nb.prior('spam')).toBe(0.5);
    expect(nb.vocabularySize).toBe(14);
  });

  it('wordProb uses (count + alpha) / (total + alpha·|V|)', () => {
    expect(nb.wordProb('money', 'spam')).toBeCloseTo(3 / 25, 12);
    expect(nb.wordProb('money', 'ham')).toBeCloseTo(1 / 24, 12);
    expect(nb.wordProb('never-seen', 'spam')).toBeCloseTo(1 / 25, 12);
  });

  it('predicts the obvious class', () => {
    expect(nb.predict('free money')).toBe('spam');
    expect(nb.predict('meeting tomorrow at noon')).toBe('ham');
  });

  it('alpha changes the smoothing', () => {
    const sharp = new NaiveBayes({ alpha: 0.01 }).fit(docs, labels);
    expect(sharp.wordProb('money', 'ham')).toBeCloseTo(0.01 / (10 + 0.01 * 14), 12);
  });

  it('rejects bad input', () => {
    expect(() => new NaiveBayes({ alpha: 0 })).toThrow(RangeError);
    expect(() => new NaiveBayes().fit(['a'], [])).toThrow(RangeError);
    expect(() => nb.wordProb('money', 'eggs')).toThrow(RangeError);
  });
});

describe('L2 · log-probabilities and unseen words', () => {
  let nb: NaiveBayes;
  beforeEach(() => { nb = new NaiveBayes().fit(docs, labels); });

  it('predictProba normalises the posterior over classes', () => {
    const p = nb.predictProba('money');
    const spam = 0.5 * (3 / 25), ham = 0.5 * (1 / 24);
    expect(p.spam).toBeCloseTo(spam / (spam + ham), 12);
    expect(p.ham! + p.spam!).toBeCloseTo(1, 12);
  });

  it('predictLogProba is the log of predictProba', () => {
    const lp = nb.predictLogProba('win now');
    const p = nb.predictProba('win now');
    expect(Math.exp(lp.spam!)).toBeCloseTo(p.spam!, 12);
    expect(lp.spam!).toBeLessThanOrEqual(0);
  });

  it('unseen words are ignored, and an empty document returns the priors', () => {
    expect(nb.predictProba('money zzz qqq')).toEqual(nb.predictProba('money'));
    const p = nb.predictProba('');
    expect(p.spam).toBeCloseTo(0.5, 12);
  });

  it('a very long document does not underflow', () => {
    const long = 'free money '.repeat(2000);
    expect(nb.predict(long)).toBe('spam');
    const lp = nb.predictLogProba(long);
    expect(Number.isFinite(lp.spam!)).toBe(true);
    expect(lp.spam!).toBeCloseTo(0, 6);
    expect(Number.isFinite(lp.ham!)).toBe(true);
    expect(lp.ham!).toBeLessThan(-1000);
  });

  it('predict before fit throws', () => {
    expect(() => new NaiveBayes().predict('x')).toThrow(/fitted/);
  });
});

describe('L3 · top features and explanations', () => {
  let nb: NaiveBayes;
  beforeEach(() => { nb = new NaiveBayes().fit(docs, labels); });

  it('topFeatures ranks words by log P(w|c) − log P(w|rest), ties alphabetical', () => {
    expect(nb.topFeatures('spam', 3).map((f) => f.word)).toEqual(['free', 'money', 'now']);
    expect(nb.topFeatures('ham', 3).map((f) => f.word)).toEqual(['at', 'meeting', 'noon']);
    const [top] = nb.topFeatures('spam', 1);
    expect(top!.score).toBeCloseTo(Math.log(3 / 25) - Math.log(1 / 24), 12);
  });

  it('topFeatures pools all other classes into "rest"', () => {
    const three = new NaiveBayes().fit([...docs, 'invoice payment due', 'payment overdue invoice'], [...labels, 'bill', 'bill']);
    const words = three.topFeatures('bill', 2).map((f) => f.word);
    expect(words).toEqual(['invoice', 'payment']);
    expect(() => three.topFeatures('nope', 2)).toThrow(RangeError);
  });

  it('explain lists the words that pushed towards the prediction over the runner-up', () => {
    const e = nb.explain('free money now at', 2);
    expect(e.predicted).toBe('spam');
    expect(e.runnerUp).toBe('ham');
    expect(e.contributions.map((c) => c.word)).toEqual(['free', 'money']);
    expect(e.contributions[0]!.contribution).toBeCloseTo(Math.log(3 / 25) - Math.log(1 / 24), 12);
  });

  it('contributions are count-weighted and add up to the log-odds (minus the prior ratio)', () => {
    const text = 'money money at';
    const e = nb.explain(text, 10);
    const money = e.contributions.find((c) => c.word === 'money')!;
    expect(money.count).toBe(2);
    const lp = nb.predictLogProba(text);
    const total = e.contributions.reduce((s, c) => s + c.contribution, 0);
    const priorRatio = Math.log(nb.prior(e.predicted) / nb.prior(e.runnerUp));
    expect(total + priorRatio).toBeCloseTo(lp[e.predicted]! - lp[e.runnerUp]!, 10);
  });

  it('explanations need at least two classes', () => {
    const one = new NaiveBayes().fit(['a b', 'b c'], ['x', 'x']);
    expect(() => one.explain('a')).toThrow(/2 classes/);
  });
});
