// Write your solution here. Keep exported names and signatures.

export type Vec = ArrayLike<number>;
export type Hit = { index: number; score: number };
export type QuantizedVec = { data: Int8Array; scale: number };

// L1
export function dot(a: Vec, b: Vec): number {
  throw new Error('TODO');
}

export function norm(a: Vec): number {
  throw new Error('TODO');
}

export function cosine(a: Vec, b: Vec): number {
  throw new Error('TODO');
}

export function normalize(a: Vec): number[] {
  throw new Error('TODO');
}

// L2
export class VectorMatrix {
  constructor(readonly dim: number, capacity = 16) {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }

  add(v: Vec): number {
    throw new Error('TODO');
  }

  row(i: number): Float32Array {
    throw new Error('TODO');
  }

  topK(query: Vec, k: number): Hit[] {
    throw new Error('TODO');
  }

  topKBatch(queries: Vec[], k: number): Hit[][] {
    throw new Error('TODO');
  }

  bytes(): number {
    throw new Error('TODO');
  }
}

// L3
export function quantizeInt8(v: Vec): QuantizedVec {
  throw new Error('TODO');
}

export function dequantize(q: QuantizedVec): Float32Array {
  throw new Error('TODO');
}

export class Int8Matrix {
  constructor(readonly dim: number) {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }

  add(v: Vec): number {
    throw new Error('TODO');
  }

  topK(query: Vec, k: number): Hit[] {
    throw new Error('TODO');
  }

  bytes(): number {
    throw new Error('TODO');
  }
}

export function recallAtK(truth: number[][], approx: number[][]): number {
  throw new Error('TODO');
}
