import type { Message, ToolCall } from '../src/index';

/** ASCII text that costs exactly `tokens` tokens (4 characters per token). */
export function text(label: string, tokens: number): string {
  return label.padEnd(tokens * 4, '.');
}

export const system = (content: string): Message => ({ role: 'system', content });
export const user = (content: string): Message => ({ role: 'user', content });
export const assistant = (content: string, toolCalls?: ToolCall[]): Message =>
  toolCalls ? { role: 'assistant', content, toolCalls } : { role: 'assistant', content };
export const toolResult = (toolCallId: string, content: string): Message => ({ role: 'tool', content, toolCallId });

/** A fresh copy each time, so one test can't affect another. */
export const systemPrompt = (): Message =>
  system(text('You are the support assistant for TiffinBox, a home-food delivery app in Pune.', 30));

/**
 * A support chat with `turns` user/assistant pairs. Every message costs
 * 4 (overhead) + 16 = 20 tokens.
 */
export function longChat(turns: number): Message[] {
  const history: Message[] = [systemPrompt()];
  for (let i = 1; i <= turns; i++) {
    history.push(user(text(`user ${i}: where is my order?`, 16)));
    history.push(assistant(text(`assistant ${i}: checking`, 16)));
  }
  return history;
}

export const contents = (messages: Message[]) => messages.map((m) => m.content.replace(/\.+$/, ''));
