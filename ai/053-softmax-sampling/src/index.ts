// Write your solution here. Keep exported names and signatures.

export interface SamplingOptions {
  /** 0 means greedy (argmax). Default 1. */
  temperature?: number;
  /** Keep only the k highest logits. */
  topK?: number;
  /** Keep the smallest set of top tokens whose probability adds up to at least topP. */
  topP?: number;
}

export interface PenaltyOptions {
  /** Token ids generated so far. */
  generated: number[];
  /** CTRL-style: positive logits are divided by it, negative logits multiplied. Default 1 (off). */
  repetitionPenalty?: number;
  /** Subtracted once from every token that appeared at least once. Default 0. */
  presencePenalty?: number;
  /** Subtracted once per occurrence. Default 0. */
  frequencyPenalty?: number;
  /** Added to the logit of the given token id. A bias of -100 or less bans the token. */
  logitBias?: Record<number, number>;
}

// L1
export function softmax(logits: number[]): number[] {
  throw new Error('TODO');
}

// L1
export function argmax(xs: number[]): number {
  throw new Error('TODO');
}

// L2: a small seeded random number generator returning values in [0, 1)
export function mulberry32(seed: number): () => number {
  throw new Error('TODO');
}

// L2
export function filterLogits(logits: number[], opts: SamplingOptions = {}): number[] {
  throw new Error('TODO');
}

// L2
export function sample(logits: number[], opts: SamplingOptions, rng: () => number): number {
  throw new Error('TODO');
}

// L3
export function applyPenalties(logits: number[], opts: PenaltyOptions): number[] {
  throw new Error('TODO');
}
