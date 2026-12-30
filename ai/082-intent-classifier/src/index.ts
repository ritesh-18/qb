// Write your solution here. Keep exported names and signatures.

export type Embedder = (text: string) => number[];
export type Prediction = { intent: string; score: number };

/** The intent name returned when nothing is close enough (L2). */
export const UNKNOWN = 'unknown';

// L1
export function cosine(a: number[], b: number[]): number {
  throw new Error('TODO');
}

export class IntentClassifier {
  constructor(opts: { embed: Embedder; threshold?: number }) {
    throw new Error('TODO: implement IntentClassifier');
  }

  // L1
  addExample(intent: string, text: string): void {
    throw new Error('TODO');
  }

  intents(): string[] {
    throw new Error('TODO');
  }

  centroid(intent: string): number[] | undefined {
    throw new Error('TODO');
  }

  classify(text: string): Prediction {
    throw new Error('TODO');
  }

  // L2
  scores(text: string): Prediction[] {
    throw new Error('TODO');
  }

  // L3
  margin(text: string): number {
    throw new Error('TODO');
  }

  pickUncertain(texts: string[], k: number): string[] {
    throw new Error('TODO');
  }
}
