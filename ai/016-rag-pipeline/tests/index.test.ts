import { describe, it, expect, vi } from 'vitest';
import { RagPipeline, buildPrompt, parseCitations, REFUSAL, type Chunk, type Retriever } from '../src/index';

const chunks: Chunk[] = [
  { id: 'c-paris', text: 'Paris is the capital of France.', score: 0.92 },
  { id: 'c-eiffel', text: 'The Eiffel Tower is in Paris.', score: 0.81 },
  { id: 'c-rome', text: 'Rome is the capital of Italy.', score: 0.35 },
];
const retrieverOf = (cs: Chunk[]) => vi.fn<Retriever>(async (_q, k) => cs.slice(0, k));
const llmSaying = (text: string) => vi.fn(async (_prompt: string) => text);

describe('L1 · retrieve → build prompt → call the LLM', () => {
  it('buildPrompt has the exact documented format', () => {
    expect(buildPrompt('What is the capital of France?', chunks.slice(0, 2))).toBe(
      [
        `Answer the question using only the sources below. Cite sources by number, like [1]. If the sources do not contain the answer, say "${REFUSAL}"`,
        '',
        'Sources:',
        '[1] Paris is the capital of France.',
        '[2] The Eiffel Tower is in Paris.',
        '',
        'Question: What is the capital of France?',
        'Answer:',
      ].join('\n'),
    );
  });

  it('retrieves k chunks, prompts the LLM with them and returns its trimmed answer', async () => {
    const retriever = retrieverOf(chunks);
    const llm = llmSaying('  Paris [1].  ');
    const rag = new RagPipeline({ retriever, llm, k: 2 });
    const res = await rag.answer('  capital of France?  ');
    expect(retriever).toHaveBeenCalledWith('capital of France?', 2);
    expect(llm).toHaveBeenCalledWith(buildPrompt('capital of France?', chunks.slice(0, 2)));
    expect(res.answer).toBe('Paris [1].');
    expect(res.chunks.map((c) => c.id)).toEqual(['c-paris', 'c-eiffel']);
  });

  it('defaults to k = 4', async () => {
    const retriever = retrieverOf(chunks);
    await new RagPipeline({ retriever, llm: llmSaying('x') }).answer('q');
    expect(retriever).toHaveBeenCalledWith('q', 4);
  });

  it('drops duplicate chunk ids so the same source is not numbered twice', async () => {
    const llm = llmSaying('ok [1]');
    const rag = new RagPipeline({ retriever: retrieverOf([chunks[0]!, chunks[0]!, chunks[1]!]), llm });
    const res = await rag.answer('q');
    expect(res.chunks.map((c) => c.id)).toEqual(['c-paris', 'c-eiffel']);
  });

  it('rejects an empty question without calling anything', async () => {
    const retriever = retrieverOf(chunks);
    await expect(new RagPipeline({ retriever, llm: llmSaying('x') }).answer('   ')).rejects.toThrow(/question/);
    expect(retriever).not.toHaveBeenCalled();
  });

  it('rejects a bad k', () => {
    expect(() => new RagPipeline({ retriever: retrieverOf([]), llm: llmSaying(''), k: 0 })).toThrow(RangeError);
  });
});

describe('L2 · citations mapped to chunks and verified', () => {
  it('parseCitations maps [n] to the nth chunk, unique, in order of first use', () => {
    const r = parseCitations('Paris [2]. It is the capital [1][2].', chunks);
    expect(r.citations).toEqual([{ n: 2, chunkId: 'c-eiffel' }, { n: 1, chunkId: 'c-paris' }]);
    expect(r.invalidCitations).toEqual([]);
  });

  it('supports grouped citations like [1, 3]', () => {
    expect(parseCitations('Both [1, 3].', chunks).citations.map((c) => c.n)).toEqual([1, 3]);
  });

  it('reports numbers that point at no chunk', () => {
    const r = parseCitations('Made up [0] and [7] and [7] and [1].', chunks);
    expect(r.invalidCitations).toEqual([0, 7]);
    expect(r.citations).toEqual([{ n: 1, chunkId: 'c-paris' }]);
  });

  it('an answer is grounded only with at least one valid and no invalid citation', async () => {
    const run = async (text: string) =>
      (await new RagPipeline({ retriever: retrieverOf(chunks), llm: llmSaying(text), k: 2 }).answer('q')).grounded;
    expect(await run('Paris [1].')).toBe(true);
    expect(await run('Paris.')).toBe(false);
    expect(await run('Paris [1] and [3].')).toBe(false); // only 2 chunks were in the prompt
  });

  it('answer() fills citations and invalidCitations', async () => {
    const res = await new RagPipeline({ retriever: retrieverOf(chunks), llm: llmSaying('A [2] B [9]'), k: 3 }).answer('q');
    expect(res.citations).toEqual([{ n: 2, chunkId: 'c-eiffel' }]);
    expect(res.invalidCitations).toEqual([9]);
    expect(res.refused).toBe(false);
  });
});

describe('L3 · refusal on weak retrieval, answer with sources JSON', () => {
  it('drops chunks below minScore', async () => {
    const llm = llmSaying('Paris [1].');
    const res = await new RagPipeline({ retriever: retrieverOf(chunks), llm, minScore: 0.5 }).answer('q');
    expect(res.chunks.map((c) => c.id)).toEqual(['c-paris', 'c-eiffel']);
  });

  it('refuses without calling the LLM when no chunk reaches minScore', async () => {
    const llm = llmSaying('should not be used');
    const res = await new RagPipeline({ retriever: retrieverOf([chunks[2]!]), llm, minScore: 0.5 }).answer('q');
    expect(llm).not.toHaveBeenCalled();
    expect(res).toEqual({ answer: REFUSAL, chunks: [], citations: [], invalidCitations: [], grounded: false, refused: true });
  });

  it('refuses when retrieval returns nothing at all', async () => {
    const llm = llmSaying('x');
    const res = await new RagPipeline({ retriever: retrieverOf([]), llm }).answer('q');
    expect(res.refused).toBe(true);
    expect(llm).not.toHaveBeenCalled();
  });

  it('marks the LLM saying the refusal sentence as refused', async () => {
    const res = await new RagPipeline({ retriever: retrieverOf(chunks), llm: llmSaying(` ${REFUSAL} `) }).answer('q');
    expect(res.refused).toBe(true);
    expect(res.grounded).toBe(false);
  });

  it('answerJSON returns the answer with only the cited sources', async () => {
    const rag = new RagPipeline({ retriever: retrieverOf(chunks), llm: llmSaying('Paris [2][1].'), k: 3 });
    expect(JSON.parse(await rag.answerJSON('q'))).toEqual({
      answer: 'Paris [2][1].',
      refused: false,
      sources: [
        { n: 2, id: 'c-eiffel', text: 'The Eiffel Tower is in Paris.' },
        { n: 1, id: 'c-paris', text: 'Paris is the capital of France.' },
      ],
    });
  });

  it('answerJSON for a refusal has no sources', async () => {
    const rag = new RagPipeline({ retriever: retrieverOf([]), llm: llmSaying('x') });
    expect(JSON.parse(await rag.answerJSON('q'))).toEqual({ answer: REFUSAL, refused: true, sources: [] });
  });
});
