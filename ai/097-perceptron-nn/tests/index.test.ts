import { describe, it, expect } from 'vitest';
import { MLP, Perceptron, createRng, type MLPParams } from '../src/index';

const X = [[0, 0], [0, 1], [1, 0], [1, 1]];
const AND = [0, 0, 0, 1];
const OR = [0, 1, 1, 1];
const XOR = [0, 1, 1, 0];

describe('L1 · perceptron training', () => {
  it('starts at zero and predicts 1 only when w·x + b > 0', () => {
    const p = new Perceptron(2);
    expect(p.weights).toEqual([0, 0]);
    expect(p.bias).toBe(0);
    expect(p.predict([1, 1])).toBe(0); // exactly 0 is not > 0
  });

  it('learns AND with the classic update rule, epoch by epoch', () => {
    const p = new Perceptron(2);
    const r = p.train(X, AND);
    expect(r).toEqual({ converged: true, epochs: 6, errors: [1, 3, 3, 2, 1, 0] });
    expect(p.weights).toEqual([2, 1]);
    expect(p.bias).toBe(-2);
    expect(X.map((x) => p.predict(x))).toEqual(AND);
  });

  it('learns OR', () => {
    const p = new Perceptron(2);
    expect(p.train(X, OR).converged).toBe(true);
    expect(X.map((x) => p.predict(x))).toEqual(OR);
  });

  it('cannot learn XOR: it is not linearly separable', () => {
    const p = new Perceptron(2);
    const r = p.train(X, XOR, { epochs: 50 });
    expect(r.converged).toBe(false);
    expect(r.epochs).toBe(50);
    expect(r.errors).toHaveLength(50);
    expect(r.errors.every((e) => e > 0)).toBe(true);
  });

  it('validates inputs and labels', () => {
    expect(() => new Perceptron(0)).toThrow(RangeError);
    const p = new Perceptron(2);
    expect(() => p.predict([1])).toThrow(RangeError);
    expect(() => p.train(X, [0, 1, 2, 0])).toThrow(RangeError);
    expect(() => p.train(X, [0, 1])).toThrow(RangeError);
  });
});

describe('L2 · 2-layer MLP with backprop on XOR', () => {
  it('initialises deterministically from the seed with zero biases', () => {
    const a = new MLP({ inputs: 2, hidden: 3, seed: 7 }).getParams();
    const b = new MLP({ inputs: 2, hidden: 3, seed: 7 }).getParams();
    const c = new MLP({ inputs: 2, hidden: 3, seed: 8 }).getParams();
    expect(a).toEqual(b);
    expect(a.W1).not.toEqual(c.W1);
    expect(a.W1).toHaveLength(3);
    expect(a.W1[0]).toHaveLength(2);
    expect(a.b1).toEqual([0, 0, 0]);
    expect(a.b2).toBe(0);
  });

  it('forward computes sigmoid(W2 · tanh(W1 x + b1) + b2)', () => {
    const m = new MLP({ inputs: 2, hidden: 2 });
    m.setParams({ W1: [[1, 0], [0, 1]], b1: [0, 0], W2: [1, -1], b2: 0.5 });
    const expected = 1 / (1 + Math.exp(-(Math.tanh(0.3) - Math.tanh(-0.2) + 0.5)));
    expect(m.forward([0.3, -0.2])).toBeCloseTo(expected, 12);
    expect(m.loss([[0.3, -0.2]], [1])).toBeCloseTo(-Math.log(expected), 12);
  });

  it('backprop gradients match numerical gradients', () => {
    const m = new MLP({ inputs: 2, hidden: 3, seed: 3 });
    const g = m.gradients(X, XOR);
    const base = m.getParams();
    const h = 1e-5;
    const numeric = (edit: (p: MLPParams, d: number) => void) => {
      const plus = structuredClone(base), minus = structuredClone(base);
      edit(plus, h);
      edit(minus, -h);
      m.setParams(plus);
      const lp = m.loss(X, XOR);
      m.setParams(minus);
      const lm = m.loss(X, XOR);
      m.setParams(base);
      return (lp - lm) / (2 * h);
    };
    expect(g.W1[1]![0]).toBeCloseTo(numeric((p, d) => (p.W1[1]![0]! += d)), 6);
    expect(g.b1[2]).toBeCloseTo(numeric((p, d) => (p.b1[2]! += d)), 6);
    expect(g.W2[0]).toBeCloseTo(numeric((p, d) => (p.W2[0]! += d)), 6);
    expect(g.b2).toBeCloseTo(numeric((p, d) => (p.b2 += d)), 6);
  });

  it('a gradient step lowers the loss', () => {
    const m = new MLP({ inputs: 2, hidden: 4, seed: 1 });
    const before = m.step(X, XOR, 0.5);
    expect(m.loss(X, XOR)).toBeLessThan(before);
  });

  it('learns XOR with full-batch gradient descent', () => {
    const m = new MLP({ inputs: 2, hidden: 4, seed: 1 });
    const losses = m.train(X, XOR, { epochs: 2000, lr: 0.5, shuffle: false });
    expect(losses).toHaveLength(2000);
    expect(losses.at(-1)!).toBeLessThan(0.05);
    expect(X.map((x) => m.predict(x))).toEqual(XOR);
  });

  it('getParams returns a deep copy', () => {
    const m = new MLP({ inputs: 2, hidden: 2 });
    const p = m.getParams();
    p.W1[0]![0] = 123;
    expect(m.getParams().W1[0]![0]).not.toBe(123);
  });
});

describe('L3 · mini-batch SGD, seeded shuffling, loss tracking', () => {
  it('createRng is deterministic and in [0, 1)', () => {
    const a = createRng(42), b = createRng(42);
    const xs = Array.from({ length: 100 }, () => a());
    expect(xs).toEqual(Array.from({ length: 100 }, () => b()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(createRng(1)()).not.toBe(createRng(2)());
  });

  it('mini-batch SGD with shuffling learns XOR', () => {
    const m = new MLP({ inputs: 2, hidden: 4, seed: 1 });
    const losses = m.train(X, XOR, { epochs: 1000, lr: 0.5, batchSize: 1 });
    expect(losses[0]!).toBeGreaterThan(0.5);
    expect(losses.at(-1)!).toBeLessThan(0.05);
    expect(X.map((x) => m.predict(x))).toEqual(XOR);
  });

  it('the same seed gives the same loss curve; shuffling changes it', () => {
    const run = (seed: number, shuffle: boolean) =>
      new MLP({ inputs: 2, hidden: 4, seed }).train(X, XOR, { epochs: 50, lr: 0.5, batchSize: 2, shuffle });
    expect(run(5, true)).toEqual(run(5, true));
    expect(run(5, true)).not.toEqual(run(5, false));
  });

  it('a batch larger than the data acts as full batch', () => {
    const a = new MLP({ inputs: 2, hidden: 3, seed: 2 }).train(X, XOR, { epochs: 20, lr: 0.3, batchSize: 100, shuffle: false });
    const b = new MLP({ inputs: 2, hidden: 3, seed: 2 }).train(X, XOR, { epochs: 20, lr: 0.3, shuffle: false });
    expect(a).toEqual(b);
  });

  it('rejects bad batch sizes, epochs and data', () => {
    const m = new MLP({ inputs: 2, hidden: 2 });
    expect(() => m.train(X, XOR, { epochs: 1, lr: 0.1, batchSize: 0 })).toThrow(RangeError);
    expect(() => m.train(X, XOR, { epochs: 0, lr: 0.1 })).toThrow(RangeError);
    expect(() => m.train([], [], { epochs: 1, lr: 0.1 })).toThrow(RangeError);
    expect(() => new MLP({ inputs: 2, hidden: 0 })).toThrow(RangeError);
  });
});
