export type FinishReason = 'stop' | 'tool_calls' | 'length' | 'content_filter';
export type ToolCallDelta = { index: number; id?: string; name?: string; arguments?: string };
export type StreamChunk = {
  role?: 'assistant';
  content?: string | null;
  toolCalls?: ToolCallDelta[];
  finishReason?: FinishReason | null;
};
export type AssembledToolCall = { index: number; id: string; name: string; arguments: string };
export type FinalToolCall = AssembledToolCall & { args?: unknown; error?: string };
export type FinalMessage = {
  role: 'assistant';
  content: string;
  toolCalls: FinalToolCall[];
  finishReason: FinishReason;
  complete: boolean;
};
export type AggregatorEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_call_start'; index: number; id: string; name: string }
  | { type: 'tool_call_delta'; index: number; delta: string }
  | { type: 'tool_call_end'; index: number }
  | { type: 'finish'; reason: FinishReason };

type Slot = { index: number; id: string; name: string; arguments: string; started: boolean };

export class MessageAggregator {
  private textParts: string[] = [];
  private readonly slots = new Map<number, Slot>();
  private finish: FinishReason | null = null;
  private readonly emit: (e: AggregatorEvent) => void;

  constructor(opts: { onEvent?: (e: AggregatorEvent) => void } = {}) {
    this.emit = opts.onEvent ?? (() => {});
  }

  // ---------- L1 ----------

  push(chunk: StreamChunk): void {
    if (this.finish !== null) throw new Error('stream already finished');
    if (chunk.content) {
      this.textParts.push(chunk.content);
      this.emit({ type: 'text', delta: chunk.content });
    }
    for (const d of chunk.toolCalls ?? []) this.applyToolDelta(d);
    if (chunk.finishReason) this.end(chunk.finishReason);
  }

  get text(): string {
    return this.textParts.join('');
  }

  // ---------- L2 ----------

  private applyToolDelta(d: ToolCallDelta): void {
    if (!Number.isInteger(d.index) || d.index < 0) throw new RangeError(`bad tool call index: ${d.index}`);
    let slot = this.slots.get(d.index);
    if (!slot) {
      slot = { index: d.index, id: '', name: '', arguments: '', started: false };
      this.slots.set(d.index, slot);
    }
    if (d.id) {
      if (slot.id && slot.id !== d.id) throw new Error(`tool call id conflict at index ${d.index}`);
      slot.id = d.id;
    }
    if (d.name) slot.name += d.name;
    if (!slot.started && slot.id && slot.name) {
      slot.started = true;
      this.emit({ type: 'tool_call_start', index: slot.index, id: slot.id, name: slot.name });
    }
    if (d.arguments) {
      slot.arguments += d.arguments;
      this.emit({ type: 'tool_call_delta', index: slot.index, delta: d.arguments });
    }
  }

  toolCalls(): AssembledToolCall[] {
    return [...this.slots.values()]
      .sort((a, b) => a.index - b.index)
      .map(({ index, id, name, arguments: args }) => ({ index, id, name, arguments: args }));
  }

  parsedToolCalls(): Array<{ id: string; name: string; args: unknown }> {
    return this.toolCalls().map((c) => {
      try {
        return { id: c.id, name: c.name, args: JSON.parse(c.arguments || '{}') };
      } catch {
        throw new Error(`invalid arguments for tool "${c.name}"`);
      }
    });
  }

  // ---------- L3 ----------

  get finishReason(): FinishReason | null {
    return this.finish;
  }

  private end(reason: FinishReason): void {
    this.finish = reason;
    for (const c of this.toolCalls()) this.emit({ type: 'tool_call_end', index: c.index });
    this.emit({ type: 'finish', reason });
  }

  result(): FinalMessage {
    if (this.finish === null) throw new Error('stream not finished');
    const reason = this.finish;
    const toolCalls: FinalToolCall[] = this.toolCalls().map((c) => {
      if (!c.id || !c.name) return { ...c, error: 'missing id or name' };
      try {
        return { ...c, args: JSON.parse(c.arguments || '{}') };
      } catch {
        return { ...c, error: reason === 'length' ? 'arguments truncated' : 'invalid JSON arguments' };
      }
    });
    return {
      role: 'assistant',
      content: this.text,
      toolCalls,
      finishReason: reason,
      complete: reason === 'stop' || reason === 'tool_calls',
    };
  }
}
