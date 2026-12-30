// Write your solution here. Keep exported names and signatures.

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

// L1
export function confusionMatrix(yTrue: Label[], yPred: Label[], labels?: Label[]): ConfusionMatrix {
  throw new Error('TODO');
}

// L1
export function accuracy(yTrue: Label[], yPred: Label[]): number {
  throw new Error('TODO');
}

// L2
export function classificationReport(yTrue: Label[], yPred: Label[], labels?: Label[]): ClassificationReport {
  throw new Error('TODO');
}

// L3
export function thresholdSweep(yTrue: number[], scores: number[], thresholds: number[]): SweepRow[] {
  throw new Error('TODO');
}

// L3
export function rocCurve(yTrue: number[], scores: number[]): RocCurve {
  throw new Error('TODO');
}

// L3
export function rocAuc(yTrue: number[], scores: number[]): number {
  throw new Error('TODO');
}
