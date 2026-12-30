// Write your solution here. Keep exported names and signatures.

export type Chunk = { id: string; docId: string; text: string };
export type Difficulty = 'easy' | 'medium' | 'hard';
export type QAPair = { question: string; answer: string; chunkId: string; docId: string; difficulty: Difficulty };
export type Complete = (prompt: string) => Promise<string>;

export type RejectReason = 'not-a-question' | 'too-short' | 'empty-answer' | 'answer-in-question' | 'ungrounded' | 'duplicate';
export type Rejection = { pair: QAPair; reason: RejectReason };

export interface FilterOptions {
  minQuestionWords?: number; // default 4
  minGrounding?: number; // default 0.5
  dupThreshold?: number; // default 0.8
}

export type Stats = Record<string, Record<Difficulty, number>>;

// L1
export function buildPrompt(chunk: Chunk, n: number): string {
  throw new Error('TODO');
}

export function parsePairs(raw: string, chunk: Chunk): QAPair[] | null {
  throw new Error('TODO');
}

export async function generateQA(
  chunks: Chunk[],
  llm: Complete,
  opts: { perChunk: number },
): Promise<{ pairs: QAPair[]; failures: string[] }> {
  throw new Error('TODO');
}

// L2
export function normalizeQuestion(text: string): string {
  throw new Error('TODO');
}

export function jaccard(a: string, b: string): number {
  throw new Error('TODO');
}

export function filterPairs(pairs: QAPair[], chunks: Chunk[], opts: FilterOptions = {}): { kept: QAPair[]; rejected: Rejection[] } {
  throw new Error('TODO');
}

// L3
export function stats(pairs: QAPair[]): Stats {
  throw new Error('TODO');
}

export function balance(pairs: QAPair[], opts: { perDoc: number }): QAPair[] {
  throw new Error('TODO');
}

export async function buildEvalSet(
  chunks: Chunk[],
  llm: Complete,
  opts: { perChunk: number; perDoc: number } & FilterOptions,
): Promise<{ pairs: QAPair[]; rejected: Rejection[]; failures: string[]; stats: Stats }> {
  throw new Error('TODO');
}
