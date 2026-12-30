import { describe, it, expect } from 'vitest';
import { sigmoid, logLoss, LogisticRegression, binaryMetrics, SoftmaxRegression } from '../src/index';

const X1 = [[-3], [-2], [-1], [1], [2], [3]];
const y1 = [0, 0, 0, 1, 1, 1];
const norm = (w: number[]) => Math.hypot(...w);

describe('L1 · binary logistic regression with gradient descent', () => {
  it('sigmoid is correct, symmetric and finite at the extremes', () => {
    expect(sigmoid(0)).toBe(0.5);
    expect(sigmoid(2)).toBeCloseTo(1 / (1 + Math.exp(-2)), 15);
    expect(sigmoid(-2)).toBeCloseTo(1 - sigmoid(2), 15);
    expect(sigmoid(1000)).toBe(1);
    expect(sigmoid(-1000)).toBe(0);
    expect(Number.isNaN(sigmoid(-800))).toBe(false);
  });

  it('logLoss matches the formula and clamps probabilities of exactly 0 or 1', () => {
    expect(logLoss([1, 0], [0.8, 0.4])).toBeCloseTo((-Math.log(0.8) - Math.log(0.6)) / 2, 12);
    const worst = logLoss([1], [0]);
    expect(Number.isFinite(worst)).toBe(true);
    expect(worst).toBeCloseTo(-Math.log(1e-15), 6);
  });

  it('learns a separable 1-D problem', () => {
    const m = new LogisticRegression({ learningRate: 0.5, epochs: 200 }).fit(X1, y1);
    expect(m.predict(X1)).toEqual(y1);
    const p = m.predictProba([[-5], [0], [5]]);
    expect(p[0]!).toBeLessThan(0.05);
    expect(p[2]!).toBeGreaterThan(0.95);
    expect(m.weights[0]!).toBeGreaterThan(0);
  });

  it('the first step matches the gradient (1/n) Σ (p − y)·x from zero weights', () => {
    const m = new LogisticRegression({ learningRate: 1, epochs: 1 }).fit([[1], [2]], [0, 1]);
    // p = 0.5 for both: gw = ((0.5)(1) + (−0.5)(2)) / 2 = −0.25, gb = 0
    expect(m.weights[0]).toBeCloseTo(0.25, 12);
    expect(m.bias).toBeCloseTo(0, 12);
    expect(m.lossHistory.length).toBe(1);
  });

  it('training loss decreases', () => {
    const h = new LogisticRegression({ learningRate: 0.5, epochs: 50 }).fit(X1, y1).lossHistory;
    expect(h.at(-1)!).toBeLessThan(h[0]!);
    expect(h[0]!).toBeLessThan(Math.log(2)); // better than the all-0.5 start
  });

  it('rejects non-binary labels, bad options, and predict before fit', () => {
    expect(() => new LogisticRegression({ learningRate: 0.1, epochs: 5 }).fit([[1], [2]], [0, 2])).toThrow(RangeError);
    expect(() => new LogisticRegression({ learningRate: -1, epochs: 5 })).toThrow(RangeError);
    expect(() => new LogisticRegression({ learningRate: 0.1, epochs: 5 }).predict([[1]])).toThrow(/fitted/);
  });
});

describe('L2 · regularisation, thresholds and metrics', () => {
  it('without regularisation, weights keep growing on separable data', () => {
    const short = new LogisticRegression({ learningRate: 0.5, epochs: 200 }).fit(X1, y1);
    const long = new LogisticRegression({ learningRate: 0.5, epochs: 2000 }).fit(X1, y1);
    expect(norm(long.weights)).toBeGreaterThan(norm(short.weights) * 1.3);
  });

  it('L2 regularisation keeps weights bounded and smaller', () => {
    const a = new LogisticRegression({ learningRate: 0.5, epochs: 2000, l2: 0.1 }).fit(X1, y1);
    const b = new LogisticRegression({ learningRate: 0.5, epochs: 4000, l2: 0.1 }).fit(X1, y1);
    const plain = new LogisticRegression({ learningRate: 0.5, epochs: 2000 }).fit(X1, y1);
    expect(norm(a.weights)).toBeCloseTo(norm(b.weights), 4); // converged
    expect(norm(a.weights)).toBeLessThan(norm(plain.weights));
    expect(a.predict(X1)).toEqual(y1);
  });

  it('predict uses the threshold with >=', () => {
    const m = new LogisticRegression({ learningRate: 0.5, epochs: 200 }).fit(X1, y1);
    const p = m.predictProba([[0.5]])[0]!;
    expect(m.predict([[0.5]], p)).toEqual([1]);
    expect(m.predict([[0.5]], p + 1e-9)).toEqual([0]);
  });

  it('binaryMetrics computes accuracy, precision, recall and F1', () => {
    const r = binaryMetrics([1, 1, 1, 0, 0], [1, 0, 1, 1, 0]);
    expect(r.accuracy).toBeCloseTo(0.6, 12);
    expect(r.precision).toBeCloseTo(2 / 3, 12);
    expect(r.recall).toBeCloseTo(2 / 3, 12);
    expect(r.f1).toBeCloseTo(2 / 3, 12);
    expect(binaryMetrics([0, 0], [0, 0])).toEqual({ accuracy: 1, precision: 0, recall: 0, f1: 0 });
  });
});

describe('L3 · multiclass softmax regression', () => {
  // three well-separated blobs
  const X3 = [[0, 0], [0.5, 0.2], [0.2, 0.4], [5, 5], [5.3, 4.8], [4.7, 5.2], [0, 5], [0.4, 5.3], [-0.3, 4.7]];
  const y3 = [0, 0, 0, 1, 1, 1, 2, 2, 2];

  it('classifies three blobs and each row of probabilities sums to 1', () => {
    const m = new SoftmaxRegression({ learningRate: 0.1, epochs: 500 }).fit(X3, y3);
    expect(m.predict(X3)).toEqual(y3);
    for (const row of m.predictProba(X3)) expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(m.weights.length).toBe(3);
    expect(m.biases.length).toBe(3);
  });

  it('loss starts at about log(k) and decreases', () => {
    const h = new SoftmaxRegression({ learningRate: 0.1, epochs: 100 }).fit(X3, y3).lossHistory;
    expect(h[0]!).toBeLessThan(Math.log(3));
    expect(h.at(-1)!).toBeLessThan(h[0]! / 2);
  });

  it('is numerically stable with very large features', () => {
    const big = X3.map((r) => r.map((v) => v * 1000));
    const m = new SoftmaxRegression({ learningRate: 0.1, epochs: 20 }).fit(big, y3);
    const p = m.predictProba(big);
    expect(p.flat().every(Number.isFinite)).toBe(true);
    expect(m.lossHistory.every(Number.isFinite)).toBe(true);
  });

  it('with 2 classes it matches logistic regression at half the learning rate', () => {
    const lr = new LogisticRegression({ learningRate: 0.4, epochs: 100 }).fit(X1, y1);
    const sm = new SoftmaxRegression({ learningRate: 0.2, epochs: 100 }).fit(X1, y1);
    const a = lr.predictProba([[-1.5], [0.3], [2]]);
    const b = sm.predictProba([[-1.5], [0.3], [2]]).map((r) => r[1]!);
    a.forEach((v, i) => expect(b[i]).toBeCloseTo(v, 9));
  });

  it('numClasses can include classes with no examples; bad labels throw', () => {
    const m = new SoftmaxRegression({ learningRate: 0.1, epochs: 10 }).fit(X3, y3, 4);
    expect(m.predictProba([[0, 0]])[0]!.length).toBe(4);
    expect(() => new SoftmaxRegression({ learningRate: 0.1, epochs: 10 }).fit(X3, y3, 2)).toThrow(RangeError);
    expect(() => new SoftmaxRegression({ learningRate: 0.1, epochs: 10 }).fit([[1], [2]], [0, 1.5])).toThrow(RangeError);
  });
});
