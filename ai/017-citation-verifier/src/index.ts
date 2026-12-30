// Write your solution here. Keep exported names and signatures.

export type CitedSentence = { index: number; text: string; citations: number[] };
export type Source = { id: number; text: string };
export type SentenceCheck = CitedSentence & {
  missingIds: number[];
  bestScore: number;
  bestSourceId: number | null;
  supported: boolean;
};
export type UnsupportedReason = 'no-citation' | 'missing-source' | 'low-overlap';
export type Unsupported = { index: number; text: string; bestScore: number; reason: UnsupportedReason };
export type Report = { sentences: SentenceCheck[]; unsupported: Unsupported[]; supportRate: number };

export type VerifyOptions = { threshold?: number }; // default 0.5
export type ReportOptions = VerifyOptions & { requireCitation?: boolean }; // default true

// Given to you: words ignored when measuring overlap.
export const STOPWORDS: ReadonlySet<string> = new Set(
  ('a an the is are was were be been being it its of in on at to for and or but with as by this that these ' +
    'those from has have had do does did not no so than then there their they he she we you i').split(' '),
);

// L1
export function splitSentences(text: string): string[] {
  throw new Error('TODO');
}

export function parseCitations(answer: string): CitedSentence[] {
  throw new Error('TODO');
}

// L2
export function contentWords(text: string): string[] {
  throw new Error('TODO');
}

export function overlapScore(sentence: string, source: string): number {
  throw new Error('TODO');
}

export function verifyCitations(answer: string, sources: Source[], opts: VerifyOptions = {}): SentenceCheck[] {
  throw new Error('TODO');
}

// L3
export function report(answer: string, sources: Source[], opts: ReportOptions = {}): Report {
  throw new Error('TODO');
}
