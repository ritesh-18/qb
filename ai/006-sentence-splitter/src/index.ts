// Write your solution here. Keep exported names and signatures.

export type SentenceSpan = { text: string; start: number; end: number };

// L2: used when no list is passed to the constructor. Matched case-insensitively.
export const DEFAULT_ABBREVIATIONS = [
  'mr.', 'mrs.', 'ms.', 'dr.', 'prof.', 'sr.', 'jr.', 'st.', 'vs.', 'e.g.', 'i.e.', 'inc.', 'ltd.', 'co.', 'fig.',
];

export class SentenceSplitter {
  // L2: custom abbreviations
  constructor(opts: { abbreviations?: string[] } = {}) {
    throw new Error('TODO');
  }

  // L1 (and the L2 rules)
  split(text: string): string[] {
    throw new Error('TODO');
  }

  // L3
  splitWithOffsets(text: string): SentenceSpan[] {
    throw new Error('TODO');
  }
}

// L1: convenience wrapper using the default options
export function splitSentences(text: string): string[] {
  throw new Error('TODO');
}
