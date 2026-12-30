import { describe, it, expect, vi } from 'vitest';
import {
  QueryRewriter,
  buildRewritePrompt,
  buildExpandPrompt,
  buildHydePrompt,
  parseQueryList,
  type Turn,
  type Search,
  type Embed,
  type VectorSearch,
} from '../src/index';

const history: Turn[] = [
  { role: 'user', content: 'Tell me about the Pixel 9' },
  { role: 'assistant', content: 'The Pixel 9 is a phone made by Google.' },
];
const llmSaying = (text: string) => vi.fn(async (_p: string) => text);

describe('L1 · rewrite a follow-up using chat history', () => {
  it('buildRewritePrompt has the documented format and keeps only the last maxHistory turns', () => {
    const turns: Turn[] = [{ role: 'user', content: 'old' }, ...history];
    expect(buildRewritePrompt(turns, 'how much is it?', 2)).toBe(
      [
        'Rewrite the follow-up question as a standalone search query. Use the conversation for context. Reply with the query only.',
        '',
        'Conversation:',
        'user: Tell me about the Pixel 9',
        'assistant: The Pixel 9 is a phone made by Google.',
        '',
        'Follow-up: how much is it?',
        'Standalone query:',
      ].join('\n'),
    );
  });

  it('sends the prompt to the LLM and returns its cleaned answer', async () => {
    const llm = llmSaying('  "Pixel 9 price"  ');
    const r = new QueryRewriter({ llm });
    expect(await r.rewrite(history, ' how much is it? ')).toBe('Pixel 9 price');
    expect(llm).toHaveBeenCalledWith(buildRewritePrompt(history, 'how much is it?', 6));
  });

  it('with no history, returns the question without calling the LLM', async () => {
    const llm = llmSaying('x');
    expect(await new QueryRewriter({ llm }).rewrite([], ' what is RAG? ')).toBe('what is RAG?');
    expect(llm).not.toHaveBeenCalled();
  });

  it('falls back to the original question if the LLM fails or returns nothing', async () => {
    const failing = new QueryRewriter({ llm: async () => { throw new Error('timeout'); } });
    expect(await failing.rewrite(history, 'how much is it?')).toBe('how much is it?');
    expect(await new QueryRewriter({ llm: llmSaying('  ""  ') }).rewrite(history, 'how much?')).toBe('how much?');
  });

  it('rejects an empty question and a bad maxHistory', async () => {
    await expect(new QueryRewriter({ llm: llmSaying('x') }).rewrite(history, '  ')).rejects.toThrow(/question/);
    expect(() => new QueryRewriter({ llm: llmSaying('x'), maxHistory: 0 })).toThrow(RangeError);
  });
});

describe('L2 · multi-query expansion and deduped results', () => {
  it('parseQueryList strips list markers, quotes and blank lines', () => {
    expect(parseQueryList('1. pixel 9 price\n2) "pixel 9 cost"\n\n- google phone price\n* • x')).toEqual([
      'pixel 9 price',
      'pixel 9 cost',
      'google phone price',
      '• x',
    ]);
  });

  it('expand returns the original first, then up to n unique variants', async () => {
    const llm = llmSaying('1. Pixel 9 price\n2. pixel   9 PRICE\n3. What is the pixel 9 price?\n4. google pixel cost\n5. extra');
    const r = new QueryRewriter({ llm });
    const out = await r.expand('What is the Pixel 9 price?', 2);
    expect(out).toEqual(['What is the Pixel 9 price?', 'Pixel 9 price', 'google pixel cost']);
    expect(llm).toHaveBeenCalledWith(buildExpandPrompt('What is the Pixel 9 price?', 2));
  });

  it('expand falls back to just the question when the LLM fails', async () => {
    const r = new QueryRewriter({ llm: async () => { throw new Error('down'); } });
    expect(await r.expand('q', 3)).toEqual(['q']);
    await expect(r.expand('q', 0)).rejects.toThrow(RangeError);
  });

  it('multiSearch searches every query and merges by id with the max score', async () => {
    const results: Record<string, { id: string; score: number }[]> = {
      q: [{ id: 'a', score: 0.5 }, { id: 'b', score: 0.4 }],
      v1: [{ id: 'b', score: 0.9 }, { id: 'c', score: 0.3 }],
      v2: [{ id: 'd', score: 0.4 }],
    };
    const search = vi.fn<Search>(async (query) => results[query] ?? []);
    const r = new QueryRewriter({ llm: llmSaying('v1\nv2'), search });
    expect(await r.multiSearch('q', 2, 3)).toEqual([
      { id: 'b', score: 0.9 },
      { id: 'a', score: 0.5 },
      { id: 'd', score: 0.4 },
    ]);
    expect(search).toHaveBeenCalledTimes(3);
    expect(search).toHaveBeenCalledWith('v1', 3);
  });

  it('multiSearch tolerates some failed searches but not all', async () => {
    const search = vi.fn<Search>(async (query) => {
      if (query === 'v1') throw new Error('shard down');
      return [{ id: query, score: 1 }];
    });
    const r = new QueryRewriter({ llm: llmSaying('v1'), search });
    expect(await r.multiSearch('q', 1, 5)).toEqual([{ id: 'q', score: 1 }]);

    const allFail = new QueryRewriter({ llm: llmSaying('v1'), search: async () => { throw new Error('index down'); } });
    await expect(allFail.multiSearch('q', 1, 5)).rejects.toThrow(/index down/);
    await expect(new QueryRewriter({ llm: llmSaying('') }).multiSearch('q', 1, 1)).rejects.toThrow(/search/);
  });
});

describe('L3 · HyDE: embed a hypothetical answer and merge', () => {
  const vecOf: Record<string, number[]> = { 'pixel price?': [1, 0], 'The Pixel 9 costs $799.': [0, 1] };
  const makeEmbed = () => vi.fn<Embed>(async (t) => vecOf[t] ?? [9, 9]);
  const vectorSearch = vi.fn<VectorSearch>(async (v) =>
    v[0] === 1 ? [{ id: 'faq', score: 0.6 }, { id: 'spec', score: 0.5 }] : [{ id: 'pricing', score: 0.8 }, { id: 'faq', score: 0.7 }],
  );

  it('generates a hypothetical answer with the HyDE prompt and embeds it', async () => {
    const llm = llmSaying(' The Pixel 9 costs $799. ');
    const embed = makeEmbed();
    const r = new QueryRewriter({ llm, embed, vectorSearch });
    await r.hydeSearch('pixel price?', 3);
    expect(llm).toHaveBeenCalledWith(buildHydePrompt('pixel price?'));
    expect(embed).toHaveBeenCalledWith('pixel price?');
    expect(embed).toHaveBeenCalledWith('The Pixel 9 costs $799.');
  });

  it('merges results of the question vector and the hypothetical vector by max score', async () => {
    const r = new QueryRewriter({ llm: llmSaying('The Pixel 9 costs $799.'), embed: makeEmbed(), vectorSearch });
    expect(await r.hydeSearch('pixel price?', 3)).toEqual({
      results: [{ id: 'pricing', score: 0.8 }, { id: 'faq', score: 0.7 }, { id: 'spec', score: 0.5 }],
      usedHypothetical: true,
    });
  });

  it('falls back to the question vector alone if the LLM fails or returns nothing', async () => {
    for (const llm of [async () => { throw new Error('down'); }, llmSaying('   ')]) {
      const embed = makeEmbed();
      const r = new QueryRewriter({ llm, embed, vectorSearch });
      expect(await r.hydeSearch('pixel price?', 2)).toEqual({
        results: [{ id: 'faq', score: 0.6 }, { id: 'spec', score: 0.5 }],
        usedHypothetical: false,
      });
      expect(embed).toHaveBeenCalledTimes(1);
    }
  });

  it('requires embed and vectorSearch', async () => {
    await expect(new QueryRewriter({ llm: llmSaying('x') }).hydeSearch('q', 1)).rejects.toThrow(/embed/);
  });
});
