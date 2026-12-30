// Write your solution here. Keep exported names and signatures.

export interface Variant {
  name: string;
  weight: number;
}

export interface VariantResult {
  variant: string;
  exposures: number;
  conversions: number;
  rate: number;
}

export interface Significance {
  z: number;
  pValue: number;
  significant: boolean;
  /** Relative change of treatment over control: (p2 - p1) / p1. */
  lift: number;
}

export interface VariantComparison extends Significance {
  variant: string;
}

// L1
export function fnv1a(s: string): number {
  throw new Error('TODO');
}

// L3
export function normalCdf(x: number): number {
  throw new Error('TODO');
}

// L3
export function twoProportionZTest(c1: number, n1: number, c2: number, n2: number, alpha = 0.05): Significance {
  throw new Error('TODO');
}

export class Experiment {
  constructor(
    readonly id: string,
    variants: Variant[],
  ) {
    throw new Error('TODO: implement Experiment');
  }

  // L1
  assign(userId: string): string {
    throw new Error('TODO');
  }

  // L2
  recordExposure(userId: string): string {
    throw new Error('TODO');
  }

  recordOutcome(userId: string, success: boolean): void {
    throw new Error('TODO');
  }

  results(): VariantResult[] {
    throw new Error('TODO');
  }

  // L3
  analyze(control: string, alpha = 0.05): VariantComparison[] {
    throw new Error('TODO');
  }
}
