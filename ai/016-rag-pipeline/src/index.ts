// Write your solution here. Keep exported names and signatures.

export type Chunk = { id: string; text: string; score: number };
export type Retriever = (query: string, k: number) => Promise<Chunk[]>;
export type Llm = (prompt: string) => Promise<string>;
export type Citation = { n: number; chunkId: string };

export type RagAnswer = {
  answer: string;
  chunks: Chunk[]; // the chunks shown to the LLM, numbered [1]..[n] in this order
  citations: Citation[]; // L2
  invalidCitations: number[]; // L2
  grounded: boolean; // L2
  refused: boolean; // L3
};

export type RagOptions = { retriever: Retriever; llm: Llm; k?: number; minScore?: number /* L3 */ };

export const REFUSAL = "I don't know based on the provided sources.";

// L1
export function buildPrompt(question: string, chunks: Chunk[]): string {
  throw new Error('TODO');
}

// L2
export function parseCitations(answer: string, chunks: Chunk[]): { citations: Citation[]; invalidCitations: number[] } {
  throw new Error('TODO');
}

export class RagPipeline {
  constructor(opts: RagOptions) {
    throw new Error('TODO: implement RagPipeline');
  }

  // L1, extended in L2 (citations) and L3 (refusal)
  async answer(question: string): Promise<RagAnswer> {
    throw new Error('TODO');
  }

  // L3
  async answerJSON(question: string): Promise<string> {
    throw new Error('TODO');
  }
}
