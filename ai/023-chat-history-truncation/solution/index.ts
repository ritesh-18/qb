export type Role = 'system' | 'user' | 'assistant';
export type Message = { role: Role; content: string };
export type CountTokens = (text: string) => number;

/** Fixed cost per message for role and separators. */
export const MESSAGE_OVERHEAD = 4;
export const SUMMARY_PREFIX = 'Summary of the earlier conversation: ';

export type SummarizeInput = { previousSummary: string | null; messages: Message[] };
export type Summarize = (input: SummarizeInput) => Promise<string>;

// ---------- L1 ----------

export class BufferMemory {
  private items: Message[] = [];

  constructor(private readonly maxMessages: number) {
    if (!Number.isInteger(maxMessages) || maxMessages < 1) throw new RangeError('maxMessages must be >= 1');
  }

  add(message: Message): void {
    this.items.push(message);
    if (this.items.length > this.maxMessages) this.items.splice(0, this.items.length - this.maxMessages);
  }

  getMessages(): Message[] {
    return [...this.items];
  }

  clear(): void {
    this.items = [];
  }
}

// ---------- L2 ----------

export type TokenWindowOptions = { maxTokens: number; countTokens: CountTokens };

/**
 * Splits history into: system messages (always kept), the newest contiguous run of
 * other messages that fits `budget`, and the older ones that do not.
 */
function splitWindow(all: Message[], budget: number, cost: (m: Message) => number) {
  const system = all.filter((m) => m.role === 'system');
  const rest = all.filter((m) => m.role !== 'system');
  let left = budget - system.reduce((s, m) => s + cost(m), 0);
  let start = rest.length;
  // Walk back from the newest; stop at the first that does not fit, so there is no gap.
  while (start > 0 && cost(rest[start - 1]!) <= left) {
    left -= cost(rest[start - 1]!);
    start--;
  }
  return { system, dropped: rest.slice(0, start), kept: rest.slice(start), left };
}

export class TokenWindowMemory {
  protected all: Message[] = [];
  protected readonly maxTokens: number;
  protected readonly countTokens: CountTokens;

  constructor(opts: TokenWindowOptions) {
    if (!(opts.maxTokens > 0)) throw new RangeError('maxTokens must be > 0');
    this.maxTokens = opts.maxTokens;
    this.countTokens = opts.countTokens;
  }

  cost(m: Message): number {
    return this.countTokens(m.content) + MESSAGE_OVERHEAD;
  }

  add(message: Message): void {
    this.all.push(message);
  }

  /** System messages first (original order), then the newest messages that fit. */
  getMessages(): Message[] {
    const { system, kept, dropped } = splitWindow(this.all, this.maxTokens, (m) => this.cost(m));
    const sysCost = system.reduce((s, m) => s + this.cost(m), 0);
    if (sysCost > this.maxTokens) throw new Error('system messages exceed the token budget');
    const nonSystem = kept.length + dropped.length;
    if (nonSystem > 0 && kept.length === 0) throw new Error('latest message does not fit the token budget');
    return [...system, ...kept];
  }

  totalTokens(): number {
    return this.getMessages().reduce((s, m) => s + this.cost(m), 0);
  }
}

// ---------- L3 ----------

export type SummaryOptions = TokenWindowOptions & {
  summarize: Summarize;
  /** Tokens held back for the summary message. */
  summaryReserve: number;
};

export class SummaryMemory {
  private pending: Message[] = []; // not yet summarized
  private summary: string | null = null;
  private inFlight: Promise<void> | null = null;
  private calls = 0;
  private readonly opts: SummaryOptions;

  constructor(opts: SummaryOptions) {
    if (!(opts.maxTokens > 0)) throw new RangeError('maxTokens must be > 0');
    if (opts.summaryReserve < 0 || opts.summaryReserve >= opts.maxTokens) throw new RangeError('bad summaryReserve');
    this.opts = opts;
  }

  private cost(m: Message): number {
    return this.opts.countTokens(m.content) + MESSAGE_OVERHEAD;
  }

  add(message: Message): void {
    this.pending.push(message);
  }

  get summaryCalls(): number {
    return this.calls;
  }

  get currentSummary(): string | null {
    return this.summary;
  }

  async getMessages(): Promise<Message[]> {
    // Share one in-flight summarization between concurrent callers.
    while (this.inFlight) await this.inFlight;
    const budget = this.opts.maxTokens - this.opts.summaryReserve;
    const { system, dropped, kept } = splitWindow(this.pending, budget, (m) => this.cost(m));
    if (system.reduce((s, m) => s + this.cost(m), 0) > budget) throw new Error('system messages exceed the token budget');
    if (kept.length === 0 && dropped.length > 0) throw new Error('latest message does not fit the token budget');

    if (dropped.length > 0) {
      this.inFlight = (async () => {
        this.calls++;
        const next = await this.opts.summarize({ previousSummary: this.summary, messages: dropped });
        // Commit only after success: if summarize throws, nothing is lost.
        this.summary = next;
        const droppedSet = new Set(dropped);
        this.pending = this.pending.filter((m) => !droppedSet.has(m));
      })();
      try {
        await this.inFlight;
      } finally {
        this.inFlight = null;
      }
      return this.getMessages();
    }

    const out = [...system];
    if (this.summary !== null) out.push({ role: 'system', content: SUMMARY_PREFIX + this.summary });
    return [...out, ...kept];
  }
}
