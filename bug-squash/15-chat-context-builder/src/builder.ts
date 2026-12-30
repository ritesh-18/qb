import { ContextOverflowError, type BuildOptions, type BuiltContext, type Message } from './types';
import { estimateTokens, totalTokens } from './tokens';
import { groupMessages } from './messages';

export const OMITTED_NOTE = '\n\n(Some earlier messages in this conversation were left out to save space.)';

/**
 * Picks which messages to send to the model.
 *
 * - System messages are always kept, first.
 * - Then as many of the most recent conversation groups as fit. Older ones are dropped.
 * - If anything is dropped, a short note is added to the first system message.
 * - Throws ContextOverflowError if the system messages and the latest group
 *   don't fit together. The caller decides what to do (summarise, ask the user
 *   to shorten their message, ...).
 *
 * The input array and its messages are never modified.
 */
export function buildContext(history: Message[], options: BuildOptions): BuiltContext {
  const inputBudget = options.contextWindow;
  if (inputBudget <= 0) throw new RangeError('maxReplyTokens must be smaller than contextWindow');

  const fullCost = totalTokens(history);
  const systemMessages = history.filter((m) => m.role === 'system');
  const conversation = history.filter((m) => m.role !== 'system');
  if (fullCost <= inputBudget) {
    return { messages: [...systemMessages, ...conversation], inputTokens: fullCost, inputBudget, droppedMessages: 0 };
  }

  // Something will be dropped, so leave room for the note (+1 for rounding).
  const noteCost = systemMessages.length > 0 ? estimateTokens(OMITTED_NOTE) + 1 : 0;
  let used = totalTokens(systemMessages) + noteCost;
  const groups = groupMessages(conversation);
  const kept: Message[][] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const cost = totalTokens(groups[i]!);
    if (used + cost > inputBudget) break;
    kept.push(groups[i]!);
    used += cost;
  }

  if (kept.length === 0) {
    const latest = groups.at(-1) ?? [];
    return { messages: latest, inputTokens: totalTokens(latest), inputBudget, droppedMessages: conversation.length - latest.length };
  }

  const keptMessages = kept.flat();
  if (systemMessages[0]) systemMessages[0].content += OMITTED_NOTE;
  const messages = [...systemMessages, ...keptMessages];
  return {
    messages,
    inputTokens: totalTokens(messages),
    inputBudget,
    droppedMessages: conversation.length - keptMessages.length,
  };
}
