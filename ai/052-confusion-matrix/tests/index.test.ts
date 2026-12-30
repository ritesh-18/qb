import { describe, it, expect } from 'vitest';
import {
  confusionMatrix,
  accuracy,
  classificationReport,
  thresholdSweep,
  rocCurve,
  rocAuc,
} from '../src/index';

describe('L1 · confusion matrix', () => {
  it('rows are true labels, columns are predicted labels', () => {
    const cm = confusionMatrix(['cat', 'cat', 'dog', 'dog', 'dog'], ['cat', 'dog', 'dog', 'dog', 'cat']);
    expect(cm.labels).toEqual(['cat', 'dog']);
    expect(cm.matrix).toEqual([
      [1, 1],
      [1, 2],
    ]);
  });

  it('sorts numeric labels numerically, not as strings', () => {
    const cm = confusionMatrix([10, 2, 1], [10, 2, 1]);
    expect(cm.labels).toEqual([1, 2, 10]);
    expect(cm.matrix).toEqual([
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ]);
  });

  it('uses the given labels order, including labels that never appear', () => {
    const cm = confusionMatrix(['b', 'a'], ['b', 'b'], ['b', 'a', 'c']);
    expect(cm.labels).toEqual(['b', 'a', 'c']);
    expect(cm.matrix).toEqual([
      [1, 0, 0],
      [1, 0, 0],
      [0, 0, 0],
    ]);
  });

  it('rejects a label missing from the labels list, and mismatched lengths', () => {
    expect(() => confusionMatrix(['a', 'z'], ['a', 'a'], ['a'])).toThrow(RangeError);
    expect(() => confusionMatrix(['a'], ['a', 'b'])).toThrow(RangeError);
  });

  it('accuracy counts exact matches; an empty input throws', () => {
    expect(accuracy([1, 2, 3, 4], [1, 2, 0, 4])).toBe(0.75);
    expect(() => accuracy([], [])).toThrow(RangeError);
  });

  it('empty input with no labels gives an empty matrix', () => {
    expect(confusionMatrix([], [])).toEqual({ labels: [], matrix: [] });
  });
});

describe('L2 · precision, recall, F1 with macro and micro averages', () => {
  // true:  a a a a b b c
  // pred:  a a b c b b b
  const yTrue = ['a', 'a', 'a', 'a', 'b', 'b', 'c'];
  const yPred = ['a', 'a', 'b', 'c', 'b', 'b', 'b'];

  it('per-class precision, recall, F1 and support', () => {
    const r = classificationReport(yTrue, yPred);
    const [a, b, c] = r.perClass;
    expect(a).toMatchObject({ label: 'a', precision: 1, recall: 0.5, support: 4 });
    expect(a!.f1).toBeCloseTo(2 / 3, 10);
    expect(b).toMatchObject({ label: 'b', precision: 0.5, recall: 1, support: 2 });
    expect(c).toMatchObject({ label: 'c', precision: 0, recall: 0, f1: 0, support: 1 });
  });

  it('macro F1 is the mean of per-class F1, not the F1 of macro P and R', () => {
    const r = classificationReport(yTrue, yPred);
    expect(r.macro.precision).toBeCloseTo(0.5, 10);
    expect(r.macro.recall).toBeCloseTo(0.5, 10);
    expect(r.macro.f1).toBeCloseTo((2 / 3 + 2 / 3 + 0) / 3, 10); // 0.444..., not 0.5
  });

  it('micro precision = recall = F1 = accuracy for single-label multiclass', () => {
    const r = classificationReport(yTrue, yPred);
    expect(r.accuracy).toBeCloseTo(4 / 7, 10);
    expect(r.micro.precision).toBeCloseTo(4 / 7, 10);
    expect(r.micro.recall).toBeCloseTo(4 / 7, 10);
    expect(r.micro.f1).toBeCloseTo(4 / 7, 10);
  });

  it('weighted averages use support as the weight', () => {
    const r = classificationReport(yTrue, yPred);
    expect(r.weighted.recall).toBeCloseTo((0.5 * 4 + 1 * 2 + 0 * 1) / 7, 10);
    expect(r.weighted.f1).toBeCloseTo(((2 / 3) * 4 + (2 / 3) * 2) / 7, 10);
  });

  it('zero division gives 0, never NaN (class never predicted, class never present)', () => {
    const r = classificationReport(['x', 'x'], ['x', 'x'], ['x', 'y']);
    const y = r.perClass[1]!;
    expect(y).toEqual({ label: 'y', precision: 0, recall: 0, f1: 0, support: 0 });
    expect(r.macro.f1).toBe(0.5); // the empty class still counts in the macro mean
    expect(Number.isNaN(r.weighted.f1)).toBe(false);
  });
});

describe('L3 · threshold sweep and ROC AUC', () => {
  const y = [0, 0, 1, 1];
  const s = [0.1, 0.4, 0.35, 0.8];

  it('thresholdSweep predicts positive when score >= threshold', () => {
    const rows = thresholdSweep(y, s, [0.35, 0.5]);
    expect(rows[0]).toEqual({ threshold: 0.35, tp: 2, fp: 1, tn: 1, fn: 0, precision: 2 / 3, recall: 1, fpr: 0.5 });
    expect(rows[1]).toEqual({ threshold: 0.5, tp: 1, fp: 0, tn: 2, fn: 1, precision: 1, recall: 0.5, fpr: 0 });
  });

  it('rocCurve starts at (0,0) with threshold Infinity and ends at (1,1)', () => {
    const roc = rocCurve(y, s);
    expect(roc.thresholds).toEqual([Infinity, 0.8, 0.4, 0.35, 0.1]);
    expect(roc.fpr).toEqual([0, 0, 0.5, 0.5, 1]);
    expect(roc.tpr).toEqual([0, 0.5, 0.5, 1, 1]);
  });

  it('rocAuc matches the textbook example, and perfect / inverted rankings', () => {
    expect(rocAuc(y, s)).toBeCloseTo(0.75, 10);
    expect(rocAuc([0, 0, 1, 1], [0.1, 0.2, 0.8, 0.9])).toBe(1);
    expect(rocAuc([0, 0, 1, 1], [0.9, 0.8, 0.2, 0.1])).toBe(0);
  });

  it('tied scores form one point, so ties count as half', () => {
    expect(rocAuc([0, 1], [0.5, 0.5])).toBeCloseTo(0.5, 10);
    const roc = rocCurve([0, 1, 1], [0.5, 0.5, 0.9]);
    expect(roc.thresholds).toEqual([Infinity, 0.9, 0.5]);
    expect(rocAuc([0, 1, 1], [0.5, 0.5, 0.9])).toBeCloseTo(0.75, 10);
  });

  it('AUC is the probability a random positive outranks a random negative', () => {
    const yy = [1, 0, 1, 0, 1, 0, 0, 1];
    const ss = [0.9, 0.7, 0.6, 0.6, 0.3, 0.2, 0.8, 0.5];
    let wins = 0, pairs = 0;
    for (let i = 0; i < yy.length; i++) for (let j = 0; j < yy.length; j++) {
      if (yy[i] === 1 && yy[j] === 0) {
        pairs++;
        wins += ss[i]! > ss[j]! ? 1 : ss[i] === ss[j] ? 0.5 : 0;
      }
    }
    expect(rocAuc(yy, ss)).toBeCloseTo(wins / pairs, 10);
  });

  it('needs both classes and 0/1 labels', () => {
    expect(() => rocAuc([1, 1], [0.2, 0.3])).toThrow(RangeError);
    expect(() => rocCurve([0, 2], [0.2, 0.3])).toThrow(RangeError);
    expect(() => thresholdSweep([0, 1], [0.2], [0.5])).toThrow(RangeError);
  });
});
