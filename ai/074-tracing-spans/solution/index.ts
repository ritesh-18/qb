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

class SpanImpl implements Span {
  endTime: number | undefined;
  status: SpanStatus = 'unset';
  private readonly attrs: Record<string, AttrValue> = {};

  constructor(
    private readonly tracer: Tracer,
    readonly id: string,
    readonly name: string,
    readonly parentId: string | null,
    readonly startTime: number,
  ) {}

  get duration(): number | undefined {
    return this.endTime === undefined ? undefined : this.endTime - this.startTime;
  }

  get attributes(): Readonly<Record<string, AttrValue>> {
    return { ...this.attrs };
  }

  child(name: string): Span {
    return this.tracer.startSpan(name, this);
  }

  end(): void {
    if (this.endTime !== undefined) throw new Error(`span ${this.id} already ended`);
    this.endTime = this.tracer.clock();
    if (this.status === 'unset') this.status = 'ok';
  }

  setAttribute(key: string, value: AttrValue): Span {
    if (this.endTime !== undefined) throw new Error(`span ${this.id} has ended`);
    this.attrs[key] = value;
    return this;
  }

  setAttributes(attrs: Record<string, AttrValue>): Span {
    for (const [k, v] of Object.entries(attrs)) this.setAttribute(k, v);
    return this;
  }

  recordLLM({ model, inputTokens, outputTokens }: LLMUsage): Span {
    for (const n of [inputTokens, outputTokens]) {
      if (!Number.isInteger(n) || n < 0) throw new RangeError('token counts must be non-negative integers');
    }
    const price = this.tracer.priceOf(model);
    // Missing prices must be loud: silently counting $0 is a classic cost-report bug.
    if (!price) throw new Error(`no pricing for model ${model}`);
    const cost = (inputTokens * price.inputPer1M + outputTokens * price.outputPer1M) / 1_000_000;
    return this.setAttributes({
      'llm.model': model,
      'llm.input_tokens': inputTokens,
      'llm.output_tokens': outputTokens,
      'llm.cost_usd': cost,
    });
  }

  recordError(err: unknown): Span {
    const e = err instanceof Error ? err : new Error(String(err));
    this.setAttributes({ 'error.type': e.name, 'error.message': e.message });
    this.status = 'error';
    return this;
  }
}

export class Tracer {
  private readonly all: SpanImpl[] = [];
  private readonly byId = new Map<string, SpanImpl>();
  private readonly childrenOf = new Map<string, SpanImpl[]>();
  private seq = 0;

  constructor(private readonly opts: TracerOptions) {}

  /** @internal */
  clock(): number {
    return this.opts.now();
  }

  /** @internal */
  priceOf(model: string): ModelPrice | undefined {
    return this.opts.pricing?.[model];
  }

  startSpan(name: string, parent?: Span): Span {
    const span = new SpanImpl(this, `span-${++this.seq}`, name, parent?.id ?? null, this.opts.now());
    this.all.push(span);
    this.byId.set(span.id, span);
    if (parent) {
      const list = this.childrenOf.get(parent.id) ?? [];
      list.push(span);
      this.childrenOf.set(parent.id, list);
    }
    return span;
  }

  async run<T>(name: string, fn: (span: Span) => T | Promise<T>, parent?: Span): Promise<T> {
    const span = this.startSpan(name, parent);
    try {
      return await fn(span);
    } catch (e) {
      span.recordError(e);
      throw e;
    } finally {
      if (span.endTime === undefined) span.end();
    }
  }

  spans(): Span[] {
    return [...this.all];
  }

  getSpan(id: string): Span | undefined {
    return this.byId.get(id);
  }

  // ---------- L3 ----------

  exportTree(): SpanNode[] {
    const toNode = (s: SpanImpl): SpanNode => ({
      id: s.id,
      name: s.name,
      duration: s.duration ?? null,
      status: s.status,
      attributes: { ...s.attributes },
      children: (this.childrenOf.get(s.id) ?? []).map(toNode),
    });
    return this.all.filter((s) => s.parentId === null).map(toNode);
  }

  slowestPath(rootId: string): string[] {
    let cur = this.mustGet(rootId);
    if (cur.duration === undefined) throw new Error(`span ${rootId} is still open`);
    const path = [cur.name];
    while (true) {
      let best: SpanImpl | undefined;
      for (const c of this.childrenOf.get(cur.id) ?? []) {
        // Strict > keeps the earliest child on ties; open children are ignored.
        if (c.duration !== undefined && (!best || c.duration > best.duration!)) best = c;
      }
      if (!best) return path;
      path.push(best.name);
      cur = best;
    }
  }

  /** Time spent in this span and not in any child. Parallel children overlap, so merge intervals. */
  selfTime(id: string): number {
    const s = this.mustGet(id);
    if (s.endTime === undefined) throw new Error(`span ${id} is still open`);
    const intervals = (this.childrenOf.get(id) ?? [])
      .map((c) => [Math.max(c.startTime, s.startTime), Math.min(c.endTime ?? s.endTime!, s.endTime!)] as const)
      .filter(([a, b]) => b > a)
      .sort((x, y) => x[0] - y[0]);
    let covered = 0;
    let curStart = -Infinity;
    let curEnd = -Infinity;
    for (const [a, b] of intervals) {
      if (a > curEnd) {
        if (curEnd > curStart) covered += curEnd - curStart;
        curStart = a;
        curEnd = b;
      } else {
        curEnd = Math.max(curEnd, b);
      }
    }
    if (curEnd > curStart) covered += curEnd - curStart;
    return s.duration! - covered;
  }

  totals(rootId: string): Totals {
    const t: Totals = { inputTokens: 0, outputTokens: 0, costUsd: 0 };
    const visit = (s: SpanImpl) => {
      const a = s.attributes;
      t.inputTokens += Number(a['llm.input_tokens'] ?? 0);
      t.outputTokens += Number(a['llm.output_tokens'] ?? 0);
      t.costUsd += Number(a['llm.cost_usd'] ?? 0);
      for (const c of this.childrenOf.get(s.id) ?? []) visit(c);
    };
    visit(this.mustGet(rootId));
    return t;
  }

  private mustGet(id: string): SpanImpl {
    const s = this.byId.get(id);
    if (!s) throw new Error(`unknown span ${id}`);
    return s;
  }
}
