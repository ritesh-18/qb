export type Turn = { role: 'user' | 'assistant'; content: string; pinned?: boolean };
export type Summary = { level: number; text: string; turns: number };
export type SummarizeInput = { texts: string[]; level: number; pinned: string[] };
export type SummarizeFn = (input: SummarizeInput) => Promise<string>;

export interface MemoryOptions {
  countTokens: (text: string) => number;
  summarize: SummarizeFn;
  maxTokens: number;
  keepRecent: number;
  fanout?: number; // L2, default Infinity
  maxPinnedTokens?: number; // L3, default Infinity
}

export interface ContextView {
  pinned: string[];
  summaries: Summary[];
  recent: Turn[];
}

const isCount = (n: number) => Number.isInteger(n) && n >= 0;

export class RollingMemory {
  private readonly opts: Required<MemoryOptions>;
  private readonly pinned: string[] = [];
  private summaries: Summary[] = [];
  private readonly recent: Turn[] = [];
  private queue: Promise<void> = Promise.resolve();

  constructor(opts: MemoryOptions) {
    const o = { fanout: Infinity, maxPinnedTokens: Infinity, ...opts };
    if (!(o.maxTokens > 0)) throw new RangeError('maxTokens must be > 0');
    if (!isCount(o.keepRecent)) throw new RangeError('keepRecent must be an integer >= 0');
    if (!(o.fanout >= 2)) throw new RangeError('fanout must be >= 2');
    this.opts = o;
  }

  /** Adds are serialized: a second add waits until the first one's summarization has finished. */
  add(turn: Turn): Promise<void> {
    const run = this.queue.then(() => this.doAdd({ ...turn }));
    this.queue = run.catch(() => undefined); // one failed summary must not block later adds
    return run;
  }

  context(): ContextView {
    return {
      pinned: [...this.pinned],
      summaries: this.summaries.map((s) => ({ ...s })),
      recent: this.recent.map((t) => ({ ...t })),
    };
  }

  tokens(): number {
    const c = this.opts.countTokens;
    let total = 0;
    for (const p of this.pinned) total += c(p);
    for (const s of this.summaries) total += c(s.text);
    for (const t of this.recent) total += c(t.content);
    return total;
  }

  // L3
  pin(fact: string): void {
    if (this.pinned.includes(fact)) return;
    if (!this.fitsPinned(fact)) throw new RangeError('pinned facts would exceed maxPinnedTokens');
    this.pinned.push(fact);
  }

  unpin(fact: string): boolean {
    const i = this.pinned.indexOf(fact);
    if (i < 0) return false;
    this.pinned.splice(i, 1);
    return true;
  }

  private fitsPinned(fact: string): boolean {
    const used = this.pinned.reduce((n, p) => n + this.opts.countTokens(p), 0);
    return used + this.opts.countTokens(fact) <= this.opts.maxPinnedTokens;
  }

  private async doAdd(turn: Turn): Promise<void> {
    this.recent.push(turn);
    if (this.tokens() <= this.opts.maxTokens || this.recent.length <= this.opts.keepRecent) return;

    const older = this.recent.slice(0, this.recent.length - this.opts.keepRecent);
    const texts: string[] = [];
    for (const t of older) {
      // Pinned turns survive verbatim instead of being squeezed into a summary.
      if (t.pinned && (this.pinned.includes(t.content) || this.fitsPinned(t.content))) {
        if (!this.pinned.includes(t.content)) this.pinned.push(t.content);
      } else {
        texts.push(`${t.role}: ${t.content}`);
      }
    }
    // Only drop the turns once the summary exists, so a failed LLM call loses nothing.
    if (texts.length > 0) {
      const text = await this.opts.summarize({ texts, level: 0, pinned: [...this.pinned] });
      this.summaries.push({ level: 0, text, turns: texts.length });
    }
    this.recent.splice(0, older.length);
    await this.rollUp(0);
  }

  /** L2: when `fanout` summaries share a level, merge them into one summary one level up. */
  private async rollUp(level: number): Promise<void> {
    for (let l = level; ; l++) {
      const group = this.summaries.filter((s) => s.level === l);
      if (group.length < this.opts.fanout) return;
      const text = await this.opts.summarize({ texts: group.map((s) => s.text), level: l + 1, pinned: [...this.pinned] });
      const merged: Summary = { level: l + 1, text, turns: group.reduce((n, s) => n + s.turns, 0) };
      const at = this.summaries.indexOf(group[0]!);
      this.summaries = this.summaries.filter((s) => s.level !== l);
      this.summaries.splice(at, 0, merged);
    }
  }
}
