// Write your solution here. Keep exported names and signatures.

export const STOPWORDS: ReadonlySet<string> = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'for', 'with', 'by', 'from', 'is', 'are',
  'was', 'were', 'be', 'been', 'it', 'its', 'this', 'that', 'these', 'those', 'as', 'i', 'you', 'we', 'they',
  'he', 'she', 'our', 'your', 'their', 'not', 'no', 'do', 'does', 'did', 'has', 'have', 'had', 'will', 'can',
  'may', 'if', 'then', 'so', 'than', 'also',
]);

export type SentenceReport = {
  text: string;
  score: number;
  supported: boolean;
  unsupportedNumbers: string[]; // L2
  unsupportedEntities: string[]; // L3
};

export type GroundingReport = {
  sentences: SentenceReport[];
  score: number;
  grounded: boolean;
  unsupportedNumbers: string[]; // L2
  unsupportedEntities: string[]; // L3
};

// L1
export function splitSentences(text: string): string[] {
  throw new Error('TODO');
}

export function contentWords(text: string): string[] {
  throw new Error('TODO');
}

export function sentenceSupport(sentence: string, sources: string[]): number {
  throw new Error('TODO');
}

export function checkGrounding(answer: string, sources: string[], opts?: { threshold?: number }): GroundingReport {
  throw new Error('TODO');
}

// L2
export function extractNumbers(text: string): Array<{ raw: string; value: number }> {
  throw new Error('TODO');
}

// L3
export function extractEntities(text: string): string[] {
  throw new Error('TODO');
}
