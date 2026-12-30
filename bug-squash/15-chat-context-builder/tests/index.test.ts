import { describe, it, expect } from 'vitest';
import {
  buildContext,
  totalTokens,
  estimateTokens,
  messageTokens,
  groupMessages,
  findOrphanToolMessages,
  OMITTED_NOTE,
  type Message,
} from '../src/index';
import { text, system, user, assistant, toolResult, longChat, contents, systemPrompt } from './helpers';

describe('token estimates', () => {
  it('about four characters of English per token, rounded up', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('abcde')).toBe(2);
  });

  it('a conversation costs the sum of its messages', () => {
    expect(totalTokens([user(text('a', 10)), assistant(text('b', 6))])).toBe(14 + 10);
  });

  it('a message costs its content, its tool calls and a fixed overhead', () => {
    const m = assistant('', [{ id: 'c1', name: 'track', arguments: '{"orderId":"TB-1"}' }]);
    // 4 overhead + 0 content + 2 ("track") + 5 (18 chars of JSON)
    expect(messageTokens(m)).toBe(11);
  });
});

describe('message groups', () => {
  it('an assistant tool call and its result form one group', () => {
    const groups = groupMessages([
      user('where is my tiffin?'),
      assistant('', [{ id: 'c1', name: 'track_order', arguments: '{}' }]),
      toolResult('c1', 'out for delivery'),
      assistant('It is out for delivery.'),
    ]);
    expect(groups.map((g) => g.length)).toEqual([1, 2, 1]);
  });

  it('plain messages are each their own group', () => {
    const groups = groupMessages([user('hi'), assistant('hello'), user('order status?')]);
    expect(groups.map((g) => g.length)).toEqual([1, 1, 1]);
  });

  it('accepts a call answered by several results', () => {
    const calls = [
      { id: 'c1', name: 'track_order', arguments: '{}' },
      { id: 'c2', name: 'refund_status', arguments: '{}' },
    ];
    expect(findOrphanToolMessages([user('?'), assistant('', calls), toolResult('c1', 'a'), toolResult('c2', 'b')])).toEqual([]);
  });

  it('spots a tool result whose call is missing', () => {
    expect(findOrphanToolMessages([toolResult('c1', 'ok'), user('hi')])).toEqual([0]);
    expect(findOrphanToolMessages([user('hi')])).toEqual([]);
  });
});

describe('short conversations', () => {
  it('are sent unchanged', () => {
    const history = longChat(2);
    const res = buildContext(history, { contextWindow: 4000, maxReplyTokens: 500 });
    expect(res.messages).toEqual(history);
    expect(res.droppedMessages).toBe(0);
  });

  it('put system messages first', () => {
    const history = [user('hi'), system('Reply in Hinglish if the user does.'), assistant('Namaste!')];
    const res = buildContext(history, { contextWindow: 4000, maxReplyTokens: 500 });
    expect(res.messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant']);
  });

  it('reject a reply reservation as big as the window', () => {
    expect(() => buildContext(longChat(1), { contextWindow: 1000, maxReplyTokens: 1000 })).toThrow(RangeError);
  });
});

describe('long conversations', () => {
  const options = { contextWindow: 600, maxReplyTokens: 200 };

  it('stay within the input budget, leaving room for the reply', () => {
    const res = buildContext(longChat(40), options);
    expect(res.inputBudget).toBe(400);
    expect(res.inputTokens).toBeLessThanOrEqual(400);
  });

  it('keep the system prompt first, with a note that messages were left out', () => {
    const res = buildContext(longChat(40), options);
    expect(res.messages[0]!.role).toBe('system');
    expect(res.messages[0]!.content.endsWith(OMITTED_NOTE)).toBe(true);
    expect(res.droppedMessages).toBeGreaterThan(0);
  });

  it('keep the most recent messages, ending with the latest question', () => {
    const history = longChat(40);
    history.push(user(text('user 41: please cancel it', 16)));
    const res = buildContext(history, { contextWindow: 600, maxReplyTokens: 100 });
    expect(contents(res.messages.slice(-3))).toEqual([
      'user 40: where is my order?',
      'assistant 40: checking',
      'user 41: please cancel it',
    ]);
  });

  it('never start with a tool result whose call was dropped', () => {
    const history: Message[] = [systemPrompt(), ...longChat(10).slice(1)];
    history.push(user('Where are both my orders?'));
    history.push(
      assistant('', [
        { id: 'c1', name: 'track_order', arguments: text('{"orderId":"TB-1001"}', 10) },
        { id: 'c2', name: 'track_order', arguments: text('{"orderId":"TB-1002"}', 10) },
      ]),
    );
    history.push(toolResult('c1', text('TB-1001: delivered at 1:05 pm', 30)));
    history.push(toolResult('c2', text('TB-1002: rider is 2 km away', 30)));
    history.push(assistant('One is delivered, the other is 2 km away.'));
    history.push(user('Thanks'));

    for (let window = 160; window <= 400; window += 4) {
      const res = buildContext(history, { contextWindow: window, maxReplyTokens: 50 });
      expect(findOrphanToolMessages(res.messages)).toEqual([]);
    }
  });

  it('do not change the history they are given', () => {
    const history = longChat(40);
    const before = structuredClone(history);
    buildContext(history, options);
    expect(history).toEqual(before);
  });

  it('give the same result every time for the same history', () => {
    const history = longChat(40);
    const first = buildContext(history, options);
    const second = buildContext(history, options);
    expect(second.messages).toEqual(first.messages);
  });
});
