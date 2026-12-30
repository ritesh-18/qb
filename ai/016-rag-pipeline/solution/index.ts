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

export type RagOptions = { retriever: Retriever; llm: Llm; k?: number; minScore?: number };

export const REFUSAL = "I don't know based on the provided sources.";

// ---------- L1 ----------

export function buildPrompt(question: string, chunks: Chunk[]): string {
  const sources = chunks.map((c, i) => `[${i + 1}] ${c.text}`).join('\n');
  return [
    `Answer the question using only the sources below. Cite sources by number, like [1]. If the sources do not contain the answer, say "${REFUSAL}"`,
    '',
    'Sources:',
    sources,
    '',
    `Question: ${question}`,
    'Answer:',
  ].join('\n');
}

// ---------- L2 ----------

export function parseCitations(answer: string, chunks: Chunk[]): { citations: Citation[]; invalidCitations: number[] } {
  const citations: Citation[] = [];
  const invalid: number[] = [];
  const seen = new Set<number>();
  for (const m of answer.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)) {
    for (const part of m[1]!.split(',')) {
      const n = Number(part.trim());
      if (seen.has(n)) continue;
      seen.add(n);
      const chunk = chunks[n - 1];
      if (n >= 1 && chunk) citations.push({ n, chunkId: chunk.id });
      else invalid.push(n);
    }
  }
  return { citations, invalidCitations: invalid };
}

// ---------- the pipeline ----------

export class RagPipeline {
  private readonly retriever: Retriever;
  private readonly llm: Llm;
  private readonly k: number;
  private readonly minScore: number;

  constructor(opts: RagOptions) {
    this.retriever = opts.retriever;
    this.llm = opts.llm;
    this.k = opts.k ?? 4;
    this.minScore = opts.minScore ?? -Infinity;
    if (!Number.isInteger(this.k) || this.k < 1) throw new RangeError('k must be a positive integer');
  }

  async answer(question: string): Promise<RagAnswer> {
    const q = question.trim();
    if (!q) throw new Error('question must not be empty');

    const retrieved = await this.retriever(q, this.k);
    const seen = new Set<string>();
    const chunks = retrieved
      .filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)))
      .filter((c) => c.score >= this.minScore)
      .slice(0, this.k);

    // L3: don't spend an LLM call (or risk a made-up answer) when retrieval found nothing good.
    if (chunks.length === 0) {
      return { answer: REFUSAL, chunks: [], citations: [], invalidCitations: [], grounded: false, refused: true };
    }

    const answer = (await this.llm(buildPrompt(q, chunks))).trim();
    if (answer === REFUSAL) {
      return { answer, chunks, citations: [], invalidCitations: [], grounded: false, refused: true };
    }
    const { citations, invalidCitations } = parseCitations(answer, chunks);
    return {
      answer,
      chunks,
      citations,
      invalidCitations,
      grounded: citations.length > 0 && invalidCitations.length === 0,
      refused: false,
    };
  }

  async answerJSON(question: string): Promise<string> {
    const r = await this.answer(question);
    const byId = new Map(r.chunks.map((c) => [c.id, c]));
    return JSON.stringify({
      answer: r.answer,
      refused: r.refused,
      sources: r.citations.map((c) => ({ n: c.n, id: c.chunkId, text: byId.get(c.chunkId)!.text })),
    });
  }
}
