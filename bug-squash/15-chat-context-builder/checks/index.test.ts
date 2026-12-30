import { describe, it, expect } from 'vitest';
import {
  buildContext,
  estimateTokens,
  groupMessages,
  ContextOverflowError,
  OMITTED_NOTE,
  type Message,
} from '../src/index';
import { text, user, assistant, toolResult, longChat, systemPrompt } from '../tests/helpers';

const bytes = (s: string) => Buffer.byteLength(s, 'utf8');

describe('checks: non-English text', () => {
  it('Hindi text is estimated from its UTF-8 size, not its character count', () => {
    const hindi = 'मेरा खाना अभी तक नहीं आया, कृपया जल्दी भेजिए';
    expect(estimateTokens(hindi)).toBe(Math.ceil(bytes(hindi) / 4));
  });

  it('a long Hindi chat stays within budget when measured in bytes', () => {
    const history: Message[] = [systemPrompt()];
    for (let i = 0; i < 30; i++) {
      history.push(user('मेरा खाना अभी तक नहीं आया, कृपया जल्दी भेजिए। ऑर्डर नंबर TB-' + (1000 + i)));
      history.push(assistant('माफ़ कीजिए, मैं अभी आपका ऑर्डर देख रहा हूँ।'));
    }
    const res = buildContext(history, { contextWindow: 900, maxReplyTokens: 300 });
    const realCost = res.messages.reduce((sum, m) => sum + 4 + Math.ceil(bytes(m.content) / 4), 0);
    expect(realCost).toBeLessThanOrEqual(600);
  });
});

describe('checks: when even the latest message does not fit', () => {
  it('throws ContextOverflowError instead of dropping the system prompt', () => {
    const history = [...longChat(3), user(text('Here is my full order log: ', 2000))];
    expect(() => buildContext(history, { contextWindow: 1500, maxReplyTokens: 500 })).toThrow(ContextOverflowError);
  });

  it('the error says how many tokens were needed', () => {
    const history = [systemPrompt(), user(text('log', 1000))];
    try {
      buildContext(history, { contextWindow: 800, maxReplyTokens: 200 });
      expect.unreachable('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(ContextOverflowError);
      expect((e as ContextOverflowError).budgetTokens).toBe(600);
      expect((e as ContextOverflowError).neededTokens).toBeGreaterThan(1000);
    }
  });
});

describe('checks: earlier fixes hold up', () => {
  it('parallel tool calls and all their results form one group', () => {
    const groups = groupMessages([
      assistant('', [
        { id: 'a', name: 'track_order', arguments: '{}' },
        { id: 'b', name: 'track_order', arguments: '{}' },
        { id: 'c', name: 'refund_status', arguments: '{}' },
      ]),
      toolResult('a', '1'),
      toolResult('b', '2'),
      toolResult('c', '3'),
      user('ok'),
    ]);
    expect(groups.map((g) => g.length)).toEqual([4, 1]);
  });

  it('the omitted note appears exactly once, however often the context is built', () => {
    const history = longChat(40);
    let res = buildContext(history, { contextWindow: 600, maxReplyTokens: 200 });
    for (let i = 0; i < 5; i++) res = buildContext(history, { contextWindow: 600, maxReplyTokens: 200 });
    expect(res.messages[0]!.content.split(OMITTED_NOTE).length).toBe(2);
    expect(history[0]!.content.includes(OMITTED_NOTE)).toBe(false);
  });

  it('a bigger reply reservation keeps fewer messages', () => {
    const history = longChat(40);
    const small = buildContext(history, { contextWindow: 1000, maxReplyTokens: 100 });
    const big = buildContext(history, { contextWindow: 1000, maxReplyTokens: 500 });
    expect(big.messages.length).toBeLessThan(small.messages.length);
    expect(big.inputTokens).toBeLessThanOrEqual(500);
  });
});
