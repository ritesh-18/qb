// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface Variant {
  name: string;
  weight: number;
}

export interface Experiment {
  id: string;
  variants: Variant[];
  salt?: string;
}

export interface LayerAssignment {
  experimentId: string;
  variant: string;
}

export interface BucketRange {
  experimentId: string;
  start: number; // inclusive
  end: number; // exclusive
}

export interface SrmResult {
  chiSquare: number;
  degreesOfFreedom: number;
  pValue: number;
  mismatch: boolean;
}

// ---------- L1 ----------

export function hashToUnit(key: string): number {
  throw new Error('TODO');
}

export function assignVariant(experiment: Experiment, userId: string): string {
  throw new Error('TODO');
}

// ---------- L2 ----------

export class ExperimentLayer {
  constructor(
    readonly id: string,
    readonly totalBuckets = 1000,
  ) {
    throw new Error('TODO: implement ExperimentLayer');
  }

  bucketOf(userId: string): number {
    throw new Error('TODO');
  }

  addExperiment(experiment: Experiment, bucketCount: number): BucketRange {
    throw new Error('TODO');
  }

  removeExperiment(experimentId: string): boolean {
    throw new Error('TODO');
  }

  ranges(): BucketRange[] {
    throw new Error('TODO');
  }

  assign(userId: string): LayerAssignment | null {
    throw new Error('TODO');
  }
}

// ---------- L3 ----------

export function chiSquarePValue(x: number, df: number): number {
  throw new Error('TODO');
}

export function srmCheck(
  observed: Record<string, number>,
  expectedWeights: Record<string, number>,
  alpha = 0.001,
): SrmResult {
  throw new Error('TODO');
}
