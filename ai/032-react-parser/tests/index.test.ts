import { describe, it, expect, vi } from 'vitest';
import {
  parseReAct,
  ReActParseError,
  runReAct,
  truncateObservation,
  renderScratchpad,
  MaxStepsError,
  PARSE_ERROR_OBSERVATION,
} from '../src/index';

describe('L1 · parse the standard format', () => {
  it('parses Thought / Action / Action Input', () => {
    const out = 'Thought: I need the weather\nAction: weather\nAction Input: Delhi';
    expect(parseReAct(out)).toEqual({
      type: 'action',
      thought: 'I need the weather',
      action: 'weather',
      actionInput: 'Delhi',
    });
  });

  it('parses a Final Answer, with or without a thought', () => {
    expect(parseReAct('Thought: done\nFinal Answer: 42')).toEqual({
      type: 'final',
      thought: 'done',
      answer: '42',
    });
    expect(parseReAct('Final Answer: Paris')).toEqual({ type: 'final', answer: 'Paris' });
  });

  it('throws ReActParseError when there is no Action and no Final Answer', () => {
    expect(() => parseReAct('I think the answer is 4.')).toThrow(ReActParseError);
    expect(() => parseReAct('')).toThrow(ReActParseError);
  });

  it('throws when an Action has no Action Input', () => {
    expect(() => parseReAct('Thought: x\nAction: search')).toThrow(/Action Input/);
  });

  it('throws when an Action and a Final Answer are both present', () => {
    const out = 'Action: search\nAction Input: q\nFinal Answer: guess';
    expect(() => parseReAct(out)).toThrow(/both/);
  });
});

describe('L2 · robust to formatting variants', () => {
  it('accepts any case, markdown bold and extra spaces', () => {
    const out = '  **thought:** check it\n**Action**: Search\nACTION INPUT :   cats  ';
    expect(parseReAct(out)).toEqual({
      type: 'action',
      thought: 'check it',
      action: 'Search',
      actionInput: 'cats',
    });
  });

  it('keeps a multi-line Action Input and strips a code fence', () => {
    const out = 'Action: http_post\nAction Input: ```json\n{\n  "a": 1\n}\n```';
    expect(parseReAct(out)).toMatchObject({ action: 'http_post', actionInput: '{\n  "a": 1\n}' });
  });

  it('keeps a multi-line Final Answer, even if it contains label-like words', () => {
    const out = 'Final Answer: Step 1\nAction: is a word here\nThe end.';
    expect(parseReAct(out)).toEqual({
      type: 'final',
      answer: 'Step 1\nAction: is a word here\nThe end.',
    });
  });

  it('ignores an Observation the model invented, and everything after it', () => {
    const out = 'Action: calc\nAction Input: 2+2\nObservation: 4\nFinal Answer: 4';
    expect(parseReAct(out)).toEqual({ type: 'action', action: 'calc', actionInput: '2+2' });
  });

  it('takes only the first action when the model writes two', () => {
    const out = 'Action: a\nAction Input: 1\nThought: also\nAction: b\nAction Input: 2';
    expect(parseReAct(out)).toMatchObject({ action: 'a', actionInput: '1' });
  });

  it('accepts Action_Input, strips quotes around the tool name, handles CRLF', () => {
    const out = 'Action: `search`\r\nAction_Input: llamas\r\n';
    expect(parseReAct(out)).toMatchObject({ action: 'search', actionInput: 'llamas' });
  });
});

describe('L3 · the ReAct loop', () => {
  it('truncateObservation keeps short text and cuts long text', () => {
    expect(truncateObservation('abc', 5)).toBe('abc');
    expect(truncateObservation('abcdefgh', 5)).toBe('abcde...[truncated]');
  });

  it('renderScratchpad uses the exact format', () => {
    expect(renderScratchpad([{ thought: 't', action: 'a', actionInput: 'i', observation: 'o' }])).toBe(
      'Thought: t\nAction: a\nAction Input: i\nObservation: o\n',
    );
    expect(renderScratchpad([])).toBe('');
  });

  it('runs a tool, feeds the observation back, and returns the final answer', async () => {
    const llm = vi
      .fn<(p: string) => Promise<string>>()
      .mockResolvedValueOnce('Thought: look up\nAction: lookup\nAction Input: capital of France')
      .mockResolvedValueOnce('Final Answer: Paris');
    const lookup = vi.fn(async (q: string) => `result for ${q}: Paris`);
    const res = await runReAct({ llm, tools: { lookup }, question: 'Capital of France?' });

    expect(res.answer).toBe('Paris');
    expect(lookup).toHaveBeenCalledWith('capital of France');
    expect(llm.mock.calls[0]![0]).toBe('Question: Capital of France?\n');
    expect(llm.mock.calls[1]![0]).toBe(
      'Question: Capital of France?\nThought: look up\nAction: lookup\nAction Input: capital of France\nObservation: result for capital of France: Paris\n',
    );
    expect(res.steps).toHaveLength(1);
  });

  it('truncates long observations in the scratchpad', async () => {
    const llm = vi
      .fn<(p: string) => Promise<string>>()
      .mockResolvedValueOnce('Action: dump\nAction Input: x')
      .mockResolvedValueOnce('Final Answer: ok');
    const res = await runReAct({
      llm,
      tools: { dump: () => 'x'.repeat(100) },
      question: 'q',
      maxObservationChars: 10,
    });
    expect(res.steps[0]!.observation).toBe('xxxxxxxxxx...[truncated]');
    expect(llm.mock.calls[1]![0]).toContain('Observation: xxxxxxxxxx...[truncated]\n');
  });

  it('turns unknown tools, tool errors and parse errors into observations', async () => {
    const llm = vi
      .fn<(p: string) => Promise<string>>()
      .mockResolvedValueOnce('Action: nope\nAction Input: 1')
      .mockResolvedValueOnce('Action: boom\nAction Input: 1')
      .mockResolvedValueOnce('I am confused')
      .mockResolvedValueOnce('Final Answer: done');
    const res = await runReAct({
      llm,
      tools: {
        boom: () => {
          throw new Error('disk full');
        },
      },
      question: 'q',
    });
    expect(res.answer).toBe('done');
    expect(res.steps.map((s) => s.observation)).toEqual([
      'Error: unknown tool "nope". Available: boom',
      'Error: disk full',
      PARSE_ERROR_OBSERVATION,
    ]);
  });

  it('throws MaxStepsError with the trace when it never finishes', async () => {
    const llm = vi.fn(async () => 'Action: echo\nAction Input: again');
    const p = runReAct({ llm, tools: { echo: (s) => s }, question: 'q', maxSteps: 3 });
    await expect(p).rejects.toThrow(MaxStepsError);
    await p.catch((e: MaxStepsError) => expect(e.steps).toHaveLength(3));
    expect(llm).toHaveBeenCalledTimes(3);
  });
});
