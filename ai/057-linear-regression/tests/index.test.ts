import { describe, it, expect, beforeEach } from 'vitest';
import { fitSimple, mse, r2Score, LinearRegression } from '../src/index';

// y = 3·x1 − 2·x2 + 5 on a small grid, no noise
function grid(): { X: number[][]; y: number[] } {
  const X: number[][] = [];
  for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) X.push([a, b * 2]);
  return { X, y: X.map(([a, b]) => 3 * a! - 2 * b! + 5) };
}

describe('L1 · closed-form simple regression', () => {
  it('recovers an exact line', () => {
    const fit = fitSimple([0, 1, 2, 3], [1, 3, 5, 7]);
    expect(fit.slope).toBeCloseTo(2, 12);
    expect(fit.intercept).toBeCloseTo(1, 12);
  });

  it('gives the least-squares line for noisy points', () => {
    const fit = fitSimple([1, 2, 3, 4], [2, 4, 5, 4]);
    expect(fit.slope).toBeCloseTo(0.7, 12);
    expect(fit.intercept).toBeCloseTo(2, 12);
  });

  it('mse and r2Score', () => {
    expect(mse([1, 2, 3], [1, 2, 5])).toBeCloseTo(4 / 3, 12);
    expect(r2Score([1, 2, 3], [1, 2, 3])).toBe(1);
    expect(r2Score([1, 2, 3], [2, 2, 2])).toBeCloseTo(0, 12); // predicting the mean
    expect(r2Score([1, 2, 3], [3, 2, 1])).toBeCloseTo(-3, 12); // worse than the mean
  });

  it('rejects mismatched lengths, too few points and a vertical line', () => {
    expect(() => fitSimple([1, 2], [1])).toThrow(RangeError);
    expect(() => fitSimple([1], [1])).toThrow(RangeError);
    expect(() => fitSimple([2, 2, 2], [1, 2, 3])).toThrow(/slope/);
  });
});

describe('L2 · gradient descent with feature normalisation', () => {
  let data: ReturnType<typeof grid>;
  beforeEach(() => { data = grid(); });

  it('recovers the true weights and bias in the original feature scale', () => {
    const m = new LinearRegression({ learningRate: 0.1, epochs: 2000 }).fit(data.X, data.y);
    expect(m.weights[0]).toBeCloseTo(3, 6);
    expect(m.weights[1]).toBeCloseTo(-2, 6);
    expect(m.bias).toBeCloseTo(5, 6);
    expect(m.predict([[10, 10]])[0]).toBeCloseTo(15, 5);
  });

  it('training loss never increases with a sensible learning rate', () => {
    const m = new LinearRegression({ learningRate: 0.05, epochs: 300 }).fit(data.X, data.y);
    const h = m.lossHistory;
    expect(h.length).toBe(300);
    for (let i = 1; i < h.length; i++) expect(h[i]!).toBeLessThanOrEqual(h[i - 1]! + 1e-12);
    expect(h.at(-1)!).toBeLessThan(1e-6);
  });

  it('without normalisation, large-scale features make the same learning rate diverge', () => {
    const X = data.X.map(([a, b]) => [a! * 1000, b!]);
    const y = data.y;
    const raw = new LinearRegression({ learningRate: 0.1, epochs: 50, normalize: false }).fit(X, y);
    const last = raw.lossHistory.at(-1)!;
    expect(!Number.isFinite(last) || last > raw.lossHistory[0]!).toBe(true);
    const norm = new LinearRegression({ learningRate: 0.1, epochs: 2000, normalize: true }).fit(X, y);
    expect(norm.weights[0]).toBeCloseTo(0.003, 8);
  });

  it('a constant feature does not produce NaN', () => {
    const X = data.X.map((r) => [...r, 7]);
    const m = new LinearRegression({ learningRate: 0.1, epochs: 2000 }).fit(X, data.y);
    expect(m.weights.every(Number.isFinite)).toBe(true);
    expect(m.predict([[1, 2, 7]])[0]).toBeCloseTo(3 - 4 + 5, 5);
  });

  it('validates options, shapes, and predict before fit', () => {
    expect(() => new LinearRegression({ learningRate: 0, epochs: 10 })).toThrow(RangeError);
    const m = new LinearRegression({ learningRate: 0.1, epochs: 10 });
    expect(() => m.predict([[1, 2]])).toThrow(/fitted/);
    expect(() => m.fit([[1, 2]], [1, 2])).toThrow(RangeError);
    m.fit(data.X, data.y);
    expect(() => m.predict([[1]])).toThrow(RangeError);
  });
});

describe('L3 · L2 regularisation and early stopping', () => {
  let data: ReturnType<typeof grid>;
  beforeEach(() => { data = grid(); });
  const norm = (w: number[]) => Math.hypot(...w);

  it('ridge shrinks the weights', () => {
    const plain = new LinearRegression({ learningRate: 0.1, epochs: 2000 }).fit(data.X, data.y);
    const ridge = new LinearRegression({ learningRate: 0.1, epochs: 2000, l2: 0.5 }).fit(data.X, data.y);
    expect(norm(ridge.weights)).toBeLessThan(norm(plain.weights) * 0.8);
  });

  it('a huge penalty drives weights to ~0, but the bias (not penalised) becomes the mean of y', () => {
    const m = new LinearRegression({ learningRate: 0.0009, epochs: 20000, l2: 1000 }).fit(data.X, data.y);
    const meanY = data.y.reduce((s, v) => s + v, 0) / data.y.length;
    expect(norm(m.weights)).toBeLessThan(0.01);
    expect(m.bias).toBeCloseTo(meanY, 1);
  });

  it('early stopping stops once validation loss stops improving by minDelta', () => {
    const m = new LinearRegression({ learningRate: 0.1, epochs: 5000, patience: 5, minDelta: 1e-6 });
    m.fit(data.X, data.y, data);
    expect(m.epochsRun).toBeLessThan(5000);
    expect(m.epochsRun).toBe(m.bestEpoch + 5 + 1);
    expect(m.valLossHistory.length).toBe(m.epochsRun);
  });

  it('restores the weights from the best validation epoch', () => {
    // Train on y = 2x, validate on y = x: validation is best when w passes 1, then gets worse.
    const X = [[0], [1], [2], [3], [4]];
    const train = X.map(([x]) => 2 * x!);
    const val = { X, y: X.map(([x]) => x!) };
    const m = new LinearRegression({ learningRate: 0.05, epochs: 500, patience: 10 }).fit(X, train, val);
    const best = Math.min(...m.valLossHistory);
    expect(m.valLossHistory[m.bestEpoch]).toBe(best);
    expect(mse(val.y, m.predict(val.X))).toBeCloseTo(best, 8);
    expect(m.weights[0]!).toBeLessThan(1.6); // not the training optimum of 2
  });

  it('without validation data there is no early stopping', () => {
    const m = new LinearRegression({ learningRate: 0.1, epochs: 100, patience: 1 }).fit(data.X, data.y);
    expect(m.epochsRun).toBe(100);
    expect(m.valLossHistory).toEqual([]);
    expect(m.bestEpoch).toBe(-1);
  });
});
