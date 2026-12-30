import { describe, it, expect, vi } from 'vitest';
import {
  balance,
  buildEvalSet,
  buildPrompt,
  filterPairs,
  generateQA,
  jaccard,
  normalizeQuestion,
  stats,
  type Chunk,
  type Difficulty,
  type QAPair,
} from '../src/index';

const c1: Chunk = { id: 'c1', docId: 'refunds', text: 'Refunds are issued within 7 days to the original payment method.' };
const c2: Chunk = { id: 'c2', docId: 'shipping', text: 'Orders above 499 rupees ship free across India.' };

const pair = (question: string, answer: string, over: Partial<QAPair> = {}): QAPair => ({
  question,
  answer,
  chunkId: 'c1',
  docId: 'refunds',
  difficulty: 'medium',
  ...over,
});

describe('L1 · generate QA pairs with a mock LLM', () => {
  it('builds a prompt containing the passage and the requested count', () => {
    const p = buildPrompt(c1, 3);
    expect(p).toContain('Write 3 question-answer pairs');
    expect(p).toContain(c1.text);
    expect(p).toContain('JSON');
  });

  it('parses the JSON reply and attaches chunk and doc ids', async () => {
    const llm = vi.fn(async () => JSON.stringify([{ question: ' How long do refunds take? ', answer: '7 days', difficulty: 'easy' }]));
    const { pairs, failures } = await generateQA([c1], llm, { perChunk: 2 });
    expect(llm).toHaveBeenCalledWith(buildPrompt(c1, 2));
    expect(pairs).toEqual([{ question: 'How long do refunds take?', answer: '7 days', chunkId: 'c1', docId: 'refunds', difficulty: 'easy' }]);
    expect(failures).toEqual([]);
  });

  it('strips ```json fences, skips malformed items and defaults difficulty to medium', async () => {
    const reply = '```json\n[{"question":"Q one is here?","answer":"A"},{"question":"no answer"},{"question":"Q2?","answer":"B","difficulty":"extreme"},42]\n```';
    const { pairs } = await generateQA([c2], async () => reply, { perChunk: 5 });
    expect(pairs.map((p) => [p.question, p.difficulty, p.docId])).toEqual([
      ['Q one is here?', 'medium', 'shipping'],
      ['Q2?', 'medium', 'shipping'],
    ]);
  });

  it('caps each chunk at perChunk pairs', async () => {
    const many = JSON.stringify(Array.from({ length: 5 }, (_, i) => ({ question: `q${i}?`, answer: `a${i}` })));
    const { pairs } = await generateQA([c1, c2], async () => many, { perChunk: 2 });
    expect(pairs.map((p) => `${p.chunkId}:${p.question}`)).toEqual(['c1:q0?', 'c1:q1?', 'c2:q0?', 'c2:q1?']);
  });

  it('records chunks whose reply is not a JSON array, or whose call failed, and keeps going', async () => {
    const llm = vi
      .fn<(p: string) => Promise<string>>()
      .mockResolvedValueOnce('Sure! Here are some questions...')
      .mockRejectedValueOnce(new Error('429'))
      .mockResolvedValueOnce('{"question":"not an array?"}');
    const c3: Chunk = { id: 'c3', docId: 'x', text: 't' };
    const { pairs, failures } = await generateQA([c1, c2, c3], llm, { perChunk: 1 });
    expect(pairs).toEqual([]);
    expect(failures).toEqual(['c1', 'c2', 'c3']);
  });

  it('rejects a non-positive perChunk', async () => {
    await expect(generateQA([c1], async () => '[]', { perChunk: 0 })).rejects.toThrow(RangeError);
  });
});

describe('L2 · dedupe and quality filter', () => {
  it('normalizes questions and measures word overlap', () => {
    expect(normalizeQuestion('  What is   RAG?! ')).toBe('what is rag');
    expect(jaccard('What is RAG?', 'what is rag')).toBe(1);
    expect(jaccard('a b c d', 'a b x y')).toBeCloseTo(2 / 6);
    expect(jaccard('', '')).toBe(1);
  });

  it('rejects with the first matching reason, in order', () => {
    const { kept, rejected } = filterPairs(
      [
        pair('Refunds take how long', '7 days'), // no ?
        pair('How long?', '7 days'), // < 4 words
        pair('How long do refunds take?', '   '), // empty
        pair('Are refunds issued within 7 days?', '7 days'), // gives the answer away
        pair('Where do refunds go to?', 'a gift card voucher'), // not in the passage
        pair('How long do refunds take?', '7 days'),
      ],
      [c1],
    );
    expect(rejected.map((r) => r.reason)).toEqual(['not-a-question', 'too-short', 'empty-answer', 'answer-in-question', 'ungrounded']);
    expect(kept.map((p) => p.question)).toEqual(['How long do refunds take?']);
  });

  it('removes exact and near duplicates, keeping the first', () => {
    const { kept, rejected } = filterPairs(
      [
        pair('How long do refunds take?', '7 days'),
        pair('how long do refunds take', '7 days'), // exact after normalizing (and no "?" check happens first)
        pair('How long do the refunds take?', 'within 7 days'), // near duplicate: 5/6 words shared
        pair('Where is the refund issued to?', 'original payment method'),
      ],
      [c1],
    );
    expect(kept.map((p) => p.question)).toEqual(['How long do refunds take?', 'Where is the refund issued to?']);
    expect(rejected.map((r) => r.reason)).toEqual(['not-a-question', 'duplicate']);
  });

  it('grounding uses the pair\'s own chunk and respects the threshold', () => {
    const p = pair('Which method gets the refund money?', 'original payment card'); // 2 of 3 words in c1
    expect(filterPairs([p], [c1], { minGrounding: 0.6 }).kept).toHaveLength(1);
    expect(filterPairs([p], [c1], { minGrounding: 0.7 }).rejected[0]!.reason).toBe('ungrounded');
    expect(filterPairs([{ ...p, chunkId: 'missing' }], [c1]).rejected[0]!.reason).toBe('ungrounded');
  });

  it('the answer-in-question check uses whole words', () => {
    const p = pair('When does the refund process start?', 'art');
    // "art" is inside "start" but is not a word of the question, so it fails grounding instead
    expect(filterPairs([p], [c1]).rejected[0]!.reason).toBe('ungrounded');
  });
});

describe('L3 · balance by document and difficulty', () => {
  const mk = (docId: string, difficulty: Difficulty, n: number) => pair(`${docId} ${difficulty} ${n}?`, 'x', { docId, difficulty });

  it('stats counts pairs per document and difficulty', () => {
    expect(stats([mk('a', 'easy', 1), mk('a', 'easy', 2), mk('b', 'hard', 1)])).toEqual({
      a: { easy: 2, medium: 0, hard: 0 },
      b: { easy: 0, medium: 0, hard: 1 },
    });
    expect(stats([])).toEqual({});
  });

  it('takes difficulties round-robin within each doc', () => {
    const input = [mk('a', 'easy', 1), mk('a', 'easy', 2), mk('a', 'easy', 3), mk('a', 'hard', 1), mk('a', 'medium', 1)];
    expect(balance(input, { perDoc: 4 }).map((p) => p.question)).toEqual(['a easy 1?', 'a medium 1?', 'a hard 1?', 'a easy 2?']);
  });

  it('caps every document at perDoc so one big doc cannot dominate', () => {
    const input = [...Array.from({ length: 10 }, (_, i) => mk('big', 'easy', i)), mk('small', 'hard', 1)];
    const out = balance(input, { perDoc: 3 });
    expect(stats(out)).toEqual({ big: { easy: 3, medium: 0, hard: 0 }, small: { easy: 0, medium: 0, hard: 1 } });
    expect(out.map((p) => p.docId)).toEqual(['big', 'big', 'big', 'small']); // docs in first-seen order
  });

  it('rejects a non-positive perDoc', () => {
    expect(() => balance([], { perDoc: 0 })).toThrow(RangeError);
  });

  it('buildEvalSet runs generate → filter → balance end to end', async () => {
    const replies: Record<string, unknown[]> = {
      c1: [
        { question: 'How long do refunds take?', answer: '7 days', difficulty: 'easy' },
        { question: 'How long do the refunds take?', answer: '7 days', difficulty: 'easy' },
        { question: 'Where is the refund money sent?', answer: 'original payment method', difficulty: 'medium' },
      ],
      c2: [{ question: 'Is shipping free?', answer: 'yes' }],
    };
    const llm = async (prompt: string) => JSON.stringify(prompt.includes('Refunds') ? replies.c1 : replies.c2);
    const out = await buildEvalSet([c1, c2], llm, { perChunk: 3, perDoc: 5 });
    expect(out.pairs.map((p) => p.question)).toEqual(['How long do refunds take?', 'Where is the refund money sent?']);
    expect(out.rejected.map((r) => r.reason)).toEqual(['duplicate', 'too-short']);
    expect(out.failures).toEqual([]);
    expect(out.stats).toEqual({ refunds: { easy: 1, medium: 1, hard: 0 } });
  });
});
