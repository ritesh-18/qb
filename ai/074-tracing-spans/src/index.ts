// Write your solution here. Keep exported names and signatures.
// Tip: implement Span as a private class (for example `class SpanImpl implements Span`).

export type AttrValue = string | number | boolean;
export type SpanStatus = 'unset' | 'ok' | 'error';

export interface ModelPrice {
  inputPer1M: number;
  outputPer1M: number;
}

export interface TracerOptions {
  now: () => number;
  /** L2: USD per 1M tokens, by model name. */
  pricing?: Record<string, ModelPrice>;
}

export interface LLMUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface Span {
  readonly id: string;
  readonly name: string;
  readonly parentId: string | null;
  readonly startTime: number;
  readonly endTime: number | undefined;
  readonly duration: number | undefined;
  readonly status: SpanStatus;
  readonly attributes: Readonly<Record<string, AttrValue>>;
  child(name: string): Span;
  end(): void;
  // L2
  setAttribute(key: string, value: AttrValue): Span;
  setAttributes(attrs: Record<string, AttrValue>): Span;
  recordLLM(usage: LLMUsage): Span;
  recordError(err: unknown): Span;
}

export interface SpanNode {
  id: string;
  name: string;
  duration: number | null;
  status: SpanStatus;
  attributes: Record<string, AttrValue>;
  children: SpanNode[];
}

export interface Totals {
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export class Tracer {
  constructor(opts: TracerOptions) {
    throw new Error('TODO: implement Tracer');
  }

  // L1
  startSpan(name: string, parent?: Span): Span {
    throw new Error('TODO');
  }

  async run<T>(name: string, fn: (span: Span) => T | Promise<T>, parent?: Span): Promise<T> {
    throw new Error('TODO');
  }

  spans(): Span[] {
    throw new Error('TODO');
  }

  getSpan(id: string): Span | undefined {
    throw new Error('TODO');
  }

  // L3
  exportTree(): SpanNode[] {
    throw new Error('TODO');
  }

  slowestPath(rootId: string): string[] {
    throw new Error('TODO');
  }

  selfTime(id: string): number {
    throw new Error('TODO');
  }

  totals(rootId: string): Totals {
    throw new Error('TODO');
  }
}
