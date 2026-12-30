// Write your solution here. Keep exported names and signatures.

/** Given the full sequence so far (prompt + generated), return a log-probability for every token id. */
export type NextTokenModel = (tokens: readonly number[]) => number[];

export interface GreedyOptions {
  maxTokens: number;
  eosId: number;
  /** L3: stop when the output ends with one of these; the stop sequence is removed from the output. */
  stopSequences?: number[][];
}

export interface BeamOptions extends GreedyOptions {
  beamWidth: number;
  /** alpha in score = logProb / length^alpha. Default 1. 0 disables normalisation. */
  lengthPenalty?: number;
  /** L3: how many hypotheses to return (<= beamWidth). Default beamWidth. */
  numReturn?: number;
  /** L3: penalty per earlier pick in the same step that chose the same token. Default 0. */
  diversityPenalty?: number;
}

export interface Hypothesis {
  /** Generated tokens, without the EOS token and without a matched stop sequence. */
  tokens: number[];
  /** Sum of log-probabilities of every generated token, including EOS / stop tokens. */
  logProb: number;
  /** Number of tokens the model generated for this hypothesis, including EOS / stop tokens. */
  length: number;
  score: number;
  /** true if it ended with EOS or a stop sequence, false if it ran out of maxTokens. */
  finished: boolean;
}

// L1 (stopSequences: L3)
export function greedyDecode(model: NextTokenModel, prompt: number[], opts: GreedyOptions): number[] {
  throw new Error('TODO');
}

// L2 (stopSequences, numReturn, diversityPenalty and de-duplication: L3)
export function beamSearch(model: NextTokenModel, prompt: number[], opts: BeamOptions): Hypothesis[] {
  throw new Error('TODO');
}
