// Write your solution here. Keep exported names and signatures.

export type Point = number[];

export interface KMeansOptions {
  /** Random number generator returning values in [0, 1). */
  rng: () => number;
  /** L2: 'kmeans++'. Default 'random'. */
  init?: 'random' | 'kmeans++';
  /** Default 100. */
  maxIter?: number;
  /** L2: stop when no centroid moves more than this (Euclidean). Default 0. */
  tol?: number;
  /** L2: run this many times and keep the lowest inertia. Default 1. */
  nInit?: number;
}

export interface KMeansResult {
  centroids: Point[];
  labels: number[];
  inertia: number;
  iterations: number;
  converged: boolean;
}

export interface ElbowPoint {
  k: number;
  inertia: number;
}

// L1
export function initRandom(points: Point[], k: number, rng: () => number): number[] {
  throw new Error('TODO');
}

// L1 (init: 'kmeans++', tol and nInit: L2)
export function kmeans(points: Point[], k: number, opts: KMeansOptions): KMeansResult {
  throw new Error('TODO');
}

// L2
export function initPlusPlus(points: Point[], k: number, rng: () => number): number[] {
  throw new Error('TODO');
}

// L3
export function silhouetteScore(points: Point[], labels: number[]): number {
  throw new Error('TODO');
}

// L3
export function elbowCurve(points: Point[], ks: number[], opts: KMeansOptions): ElbowPoint[] {
  throw new Error('TODO');
}

// L3
export function chooseElbow(curve: ElbowPoint[]): number {
  throw new Error('TODO');
}
