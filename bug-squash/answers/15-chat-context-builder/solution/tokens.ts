import type { Message } from './types';

/** Fixed cost of each message (role markers and separators in the chat format). */
export const MESSAGE_OVERHEAD = 4;

/**
 * A cheap, conservative token estimate, used instead of a real tokenizer.
 * Byte-pair tokenizers work on UTF-8 bytes; on average one token covers
 * about 4 bytes.
 */
export function estimateTokens(text: string): number {
  if (text.length === 0) return 0;
  return Math.ceil(Buffer.byteLength(text, 'utf8') / 4);
}

export function messageTokens(message: Message): number {
  let total = MESSAGE_OVERHEAD + estimateTokens(message.content);
  for (const call of message.toolCalls ?? []) {
    total += estimateTokens(call.name) + estimateTokens(call.arguments);
  }
  return total;
}

export function totalTokens(messages: Message[]): number {
  return messages.reduce((sum, m) => sum + messageTokens(m), 0);
}
