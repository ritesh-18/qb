import type { LLM, Message, ToolCall, Usage } from './llm';
import type { ToolRegistry } from './registry';

export interface AgentOptions {
  llm: LLM;
  registry: ToolRegistry;
  userMessage: string;
  system?: string;
  /** Earlier turns of the conversation. Not modified. */
  history?: Message[];
  /** Maximum number of model calls in this turn. */
  maxSteps?: number;
}

export interface AgentResult {
  answer: string;
  /** The full conversation after this turn, including history. */
  messages: Message[];
  steps: number;
  stopReason: 'done' | 'max_steps';
  usage: Usage;
}

export async function runAgent(options: AgentOptions): Promise<AgentResult> {
  const maxSteps = options.maxSteps ?? 8;
  const messages: Message[] = [...(options.history ?? [])];
  if (options.system && messages[0]?.role !== 'system') {
    messages.unshift({ role: 'system', content: options.system });
  }
  messages.push({ role: 'user', content: options.userMessage });

  const usage: Usage = { inputTokens: 0, outputTokens: 0 };
  let steps = 0;

  while (steps < maxSteps) {
    steps++;
    const response = await options.llm.complete(messages, options.registry.specs());
    usage.inputTokens += response.usage.inputTokens;
    usage.outputTokens += response.usage.outputTokens;

    if (response.toolCalls.length === 0) {
      messages.push({ role: 'assistant', content: response.content });
      return { answer: response.content, messages, steps, stopReason: 'done', usage };
    }

    messages.push({ role: 'assistant', content: response.content, toolCalls: response.toolCalls });
    messages.push(...(await runToolCalls(options.registry, response.toolCalls)));
  }

  return { answer: '', messages, steps, stopReason: 'max_steps', usage };
}

/** Runs all tool calls of one model turn in parallel. One tool message per call. */
async function runToolCalls(registry: ToolRegistry, calls: ToolCall[]): Promise<Message[]> {
  const outputs: string[] = [];
  await Promise.all(
    calls.map(async (call, i) => {
      const result = await registry.execute(call);
      outputs[i] = result.output;
    }),
  );
  return calls.map((call, i) => ({ role: 'tool', toolCallId: call.id, content: outputs[i] ?? '' }));
}
