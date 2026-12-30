import { describe, expect, it } from 'vitest';
import { ScriptedLLM, ToolRegistry, runAgent, validateArgs, type Message } from '../src/index';
import { call, makeRegistry, ticks } from '../tests/helpers';

function walletRegistry() {
  const wallet = { balance: 1000 as unknown };
  const registry = new ToolRegistry().register({
    name: 'top_up_wallet',
    description: 'Add rupees to the customer wallet',
    parameters: { properties: { amount: { type: 'number' } }, required: ['amount'] },
    handler: async (args) => {
      wallet.balance = (wallet.balance as number) + (args.amount as number);
      return { balance: wallet.balance };
    },
  });
  return { registry, wallet };
}

describe('checks: arguments are validated before the handler runs', () => {
  it('rejects a string amount instead of passing it to the handler', async () => {
    const { registry, wallet } = walletRegistry();
    const result = await registry.execute(call('c1', 'top_up_wallet', { amount: '500' }));
    expect(result.ok).toBe(false);
    expect(result.output).toContain('"amount" must be number');
    expect(wallet.balance).toBe(1000);
  });

  it('rejects a missing required argument in the agent loop', async () => {
    const { registry, wallet } = walletRegistry();
    const llm = new ScriptedLLM([{ toolCalls: [call('c1', 'top_up_wallet', {})] }, { content: 'done' }]);
    const result = await runAgent({ llm, registry, userMessage: 'add money' });
    const tool = result.messages.find((m) => m.role === 'tool');
    expect(tool && 'content' in tool ? tool.content : '').toContain('missing required argument "amount"');
    expect(wallet.balance).toBe(1000);
  });
});

describe('checks: conversation history', () => {
  it('does not modify the history array passed in', async () => {
    const { registry } = makeRegistry();
    const history: Message[] = [{ role: 'user', content: 'earlier question' }, { role: 'assistant', content: 'earlier answer' }];
    const llm = new ScriptedLLM([{ toolCalls: [call('c1', 'get_weather', { city: 'Shimla' })] }, { content: 'Cold.' }]);
    const result = await runAgent({ llm, registry, userMessage: 'Shimla?', history, system: 'Be brief.' });
    expect(history).toHaveLength(2);
    expect(result.messages).toHaveLength(7);
  });

  it('two runs from the same history do not see each other', async () => {
    const { registry } = makeRegistry();
    const history: Message[] = [{ role: 'user', content: 'hello' }, { role: 'assistant', content: 'hi' }];
    const modelA = new ScriptedLLM([{ toolCalls: [call('a1', 'get_weather', { city: 'Delhi' })] }, { content: 'A' }]);
    const modelB = new ScriptedLLM([{ content: 'B' }]);
    await runAgent({ llm: modelA, registry, userMessage: 'Delhi weather?', history });
    await runAgent({ llm: modelB, registry, userMessage: 'Delhi weather?', history });
    expect(modelB.calls[0]!.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
  });
});

describe('checks: edge cases for the visible fixes', () => {
  it('maxSteps of 1 means exactly one model call', async () => {
    const { registry } = makeRegistry();
    const llm = new ScriptedLLM([{ toolCalls: [call('c1', 'get_weather', { city: 'Delhi' })] }]);
    const result = await runAgent({ llm, registry, userMessage: 'x', maxSteps: 1 });
    expect(llm.calls).toHaveLength(1);
    expect(result.stopReason).toBe('max_steps');
  });

  it('a handler that throws synchronously becomes an error result', async () => {
    const registry = new ToolRegistry().register({
      name: 'boom',
      description: '',
      parameters: { properties: {} },
      handler: () => {
        throw new Error('sync failure');
      },
    });
    expect(await registry.execute(call('c1', 'boom', {}))).toEqual({ ok: false, output: 'tool error: sync failure' });
  });

  it('three parallel calls finishing in reverse order keep their ids', async () => {
    const registry = new ToolRegistry().register({
      name: 'echo',
      description: '',
      parameters: { properties: { n: { type: 'number' } }, required: ['n'] },
      handler: async (args) => {
        await ticks(10 - (args.n as number) * 3);
        return `n=${String(args.n)}`;
      },
    });
    const llm = new ScriptedLLM([{ toolCalls: [call('x1', 'echo', { n: 1 }), call('x2', 'echo', { n: 2 }), call('x3', 'echo', { n: 3 })] }, { content: 'ok' }]);
    const result = await runAgent({ llm, registry, userMessage: 'go' });
    const tools = result.messages.filter((m) => m.role === 'tool').map((m) => [m.toolCallId, m.content]);
    expect(tools).toEqual([['x1', 'n=1'], ['x2', 'n=2'], ['x3', 'n=3']]);
  });

  it('a required boolean set to false is valid', () => {
    const schema = { properties: { dryRun: { type: 'boolean' as const } }, required: ['dryRun'] };
    expect(validateArgs(schema, { dryRun: false }).valid).toBe(true);
  });
});
