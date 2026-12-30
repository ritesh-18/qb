export type Label = string | number;

export interface ConfusionMatrix {
  labels: Label[];
  /** matrix[i][j] = number of items whose TRUE label is labels[i] and PREDICTED label is labels[j]. */
  matrix: number[][];
}

export interface ClassMetrics {
  label: Label;
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface Averages {
  precision: number;
  recall: number;
  f1: number;
}

export interface ClassificationReport {
  perClass: ClassMetrics[];
  macro: Averages;
  micro: Averages;
  weighted: Averages;
  accuracy: number;
}

export interface SweepRow {
  threshold: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number;
  recall: number;
  fpr: number;
}

export interface RocCurve {
  thresholds: number[];
  fpr: number[];
  tpr: number[];
}

const safeDiv = (a: number, b: number) => (b === 0 ? 0 : a / b);
const f1Of = (p: number, r: number) => safeDiv(2 * p * r, p + r);

function sortLabels(labels: Label[]): Label[] {
  return [...labels].sort((a, b) => {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    const sa = String(a), sb = String(b);
    return sa < sb ? -1 : sa > sb ? 1 : 0;
  });
}

function checkLengths(yTrue: unknown[], yPred: unknown[]) {
  if (yTrue.length !== yPred.length) {
    throw new RangeError(`length mismatch: ${yTrue.length} true vs ${yPred.length} predicted`);
  }
}

// ---------- L1 ----------

export function confusionMatrix(yTrue: Label[], yPred: Label[], labels?: Label[]): ConfusionMatrix {
  checkLengths(yTrue, yPred);
  const order = labels ? [...labels] : sortLabels([...new Set([...yTrue, ...yPred])]);
  const index = new Map<Label, number>();
  order.forEach((l, i) => {
    if (index.has(l)) throw new RangeError(`duplicate label ${String(l)}`);
    index.set(l, i);
  });
  const matrix = order.map(() => order.map(() => 0));
  for (let k = 0; k < yTrue.length; k++) {
    const i = index.get(yTrue[k]!);
    const j = index.get(yPred[k]!);
    if (i === undefined || j === undefined) {
      throw new RangeError(`label not in labels list: ${String(i === undefined ? yTrue[k] : yPred[k])}`);
    }
    matrix[i]![j]!++;
  }
  return { labels: order, matrix };
}

export function accuracy(yTrue: Label[], yPred: Label[]): number {
  checkLengths(yTrue, yPred);
  if (yTrue.length === 0) throw new RangeError('accuracy of an empty set is undefined');
  let ok = 0;
  for (let i = 0; i < yTrue.length; i++) if (yTrue[i] === yPred[i]) ok++;
  return ok / yTrue.length;
}

// ---------- L2 ----------

export function classificationReport(yTrue: Label[], yPred: Label[], labels?: Label[]): ClassificationReport {
  const { labels: order, matrix } = confusionMatrix(yTrue, yPred, labels);
  const n = order.length;
  let sumTp = 0, sumFp = 0, sumFn = 0;
  const perClass: ClassMetrics[] = order.map((label, i) => {
    const tp = matrix[i]![i]!;
    let rowSum = 0, colSum = 0;
    for (let j = 0; j < n; j++) {
      rowSum += matrix[i]![j]!; // everything that truly is class i
      colSum += matrix[j]![i]!; // everything predicted as class i
    }
    const fp = colSum - tp;
    const fn = rowSum - tp;
    sumTp += tp; sumFp += fp; sumFn += fn;
    const precision = safeDiv(tp, tp + fp);
    const recall = safeDiv(tp, tp + fn);
    return { label, precision, recall, f1: f1Of(precision, recall), support: rowSum };
  });

  const mean = (k: keyof Averages) => safeDiv(perClass.reduce((s, c) => s + c[k], 0), n);
  const totalSupport = perClass.reduce((s, c) => s + c.support, 0);
  const wmean = (k: keyof Averages) => safeDiv(perClass.reduce((s, c) => s + c[k] * c.support, 0), totalSupport);

  const microP = safeDiv(sumTp, sumTp + sumFp);
  const microR = safeDiv(sumTp, sumTp + sumFn);
  return {
    perClass,
    // macro F1 is the mean of per-class F1 (the sklearn definition), not the F1 of macro P and R.
    macro: { precision: mean('precision'), recall: mean('recall'), f1: mean('f1') },
    micro: { precision: microP, recall: microR, f1: f1Of(microP, microR) },
    weighted: { precision: wmean('precision'), recall: wmean('recall'), f1: wmean('f1') },
    accuracy: safeDiv(sumTp, yTrue.length),
  };
}

// ---------- L3 ----------

function checkBinary(yTrue: number[], scores: number[]) {
  checkLengths(yTrue, scores);
  for (const y of yTrue) if (y !== 0 && y !== 1) throw new RangeError(`binary labels must be 0 or 1, got ${y}`);
}

export function thresholdSweep(yTrue: number[], scores: number[], thresholds: number[]): SweepRow[] {
  checkBinary(yTrue, scores);
  return thresholds.map((threshold) => {
    let tp = 0, fp = 0, tn = 0, fn = 0;
    for (let i = 0; i < yTrue.length; i++) {
      const predictedPositive = scores[i]! >= threshold;
      if (yTrue[i] === 1) predictedPositive ? tp++ : fn++;
      else predictedPositive ? fp++ : tn++;
    }
    return {
      threshold, tp, fp, tn, fn,
      precision: safeDiv(tp, tp + fp),
      recall: safeDiv(tp, tp + fn),
      fpr: safeDiv(fp, fp + tn),
    };
  });
}

export function rocCurve(yTrue: number[], scores: number[]): RocCurve {
  checkBinary(yTrue, scores);
  const P = yTrue.filter((y) => y === 1).length;
  const N = yTrue.length - P;
  if (P === 0 || N === 0) throw new RangeError('ROC needs at least one positive and one negative');

  const order = yTrue.map((_, i) => i).sort((a, b) => scores[b]! - scores[a]!);
  const thresholds = [Infinity];
  const fpr = [0];
  const tpr = [0];
  let tp = 0, fp = 0;
  for (let k = 0; k < order.length; k++) {
    const i = order[k]!;
    if (yTrue[i] === 1) tp++; else fp++;
    // Only emit a point after the LAST item of a group of tied scores.
    const next = order[k + 1];
    if (next !== undefined && scores[next] === scores[i]) continue;
    thresholds.push(scores[i]!);
    fpr.push(fp / N);
    tpr.push(tp / P);
  }
  return { thresholds, fpr, tpr };
}

export function rocAuc(yTrue: number[], scores: number[]): number {
  const { fpr, tpr } = rocCurve(yTrue, scores);
  let area = 0;
  for (let i = 1; i < fpr.length; i++) {
    area += (fpr[i]! - fpr[i - 1]!) * (tpr[i]! + tpr[i - 1]!) / 2; // trapezoid: ties become diagonal steps
  }
  return area;
}
