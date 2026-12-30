import type { Message } from './types';

/**
 * Splits a conversation into groups that must be kept or dropped together.
 * An assistant message with tool calls and the tool results that answer it
 * form one group. Every other message is a group on its own.
 */
export function groupMessages(messages: Message[]): Message[][] {
  const groups: Message[][] = [];
  for (const message of messages) {
    const current = groups.at(-1);
    if (message.role === 'tool' && current && answersCallIn(current, message)) {
      current.push(message);
    } else {
      groups.push([message]);
    }
  }
  return groups;
}

function answersCallIn(group: Message[], toolMessage: Message): boolean {
  const caller = group[group.length - 1]!;
  if (caller.role !== 'assistant') return false;
  return (caller.toolCalls ?? []).some((call) => call.id === toolMessage.toolCallId);
}

/**
 * Indexes of tool messages that don't follow the assistant message that
 * called them. Chat APIs reject a request that contains any.
 */
export function findOrphanToolMessages(messages: Message[]): number[] {
  const orphans: number[] = [];
  let openCalls = new Set<string>();
  messages.forEach((message, index) => {
    if (message.role === 'assistant') {
      openCalls = new Set((message.toolCalls ?? []).map((c) => c.id));
    } else if (message.role === 'tool') {
      if (message.toolCallId === undefined || !openCalls.has(message.toolCallId)) orphans.push(index);
    } else {
      openCalls = new Set();
    }
  });
  return orphans;
}
