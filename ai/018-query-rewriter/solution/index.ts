export type Turn = { role: 'user' | 'assistant'; content: string };
export type Llm = (prompt: string) => Promise<string>;
export type Scored = { id: string; score: number };
export type Search = (query: string, k: number) => Promise<Scored[]>;
export type Embed = (text: string) => Promise<number[]>;
export type VectorSearch = (vector: number[], k: number) => Promise<Scored[]>;

export type RewriterOptions = {
  llm: Llm;
  maxHistory?: number; // default 6
  search?: Search; // L2
  embed?: Embed; // L3
  vectorSearch?: VectorSearch; // L3
};
export type HydeResult = { results: Scored[]; usedHypothetical: boolean };

// ---------- prompts and parsing ----------

export function buildRewritePrompt(history: Turn[], question: string, maxHistory = 6): string {
  const turns = history.slice(-maxHistory).map((t) => `${t.role}: ${t.content}`);
  return [
    'Rewrite the follow-up question as a standalone search query. Use the conversation for context. Reply with the query only.',
    '',
    'Conversation:',
    ...turns,
    '',
    `Follow-up: ${question}`,
    'Standalone query:',
  ].join('\n');
}

export function buildExpandPrompt(question: string, n: number): string {
  return `Write ${n} different search queries for the question below, one per line.\n\nQuestion: ${question}`;
}

export function buildHydePrompt(question: string): string {
  return `Write a short passage that answers the question.\n\nQuestion: ${question}\nPassage:`;
}

function stripQuotes(s: string): string {
  const t = s.trim();
  const m = /^(["'])([\s\S]*)\1$/.exec(t);
  return (m ? m[2]! : t).trim();
}

/** One query per line; strips "1." / "2)" / "-" / "*" / "•" markers and quotes; drops blanks. */
export function parseQueryList(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => stripQuotes(line.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '')))
    .filter(Boolean);
}

const normalise = (q: string) => q.toLowerCase().replace(/\s+/g, ' ').trim();

function mergeMax(lists: Scored[][], k: number): Scored[] {
  const best = new Map<string, number>();
  for (const list of lists) for (const r of list) best.set(r.id, Math.max(best.get(r.id) ?? -Infinity, r.score));
  return [...best]
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, k);
}

// ---------- the rewriter ----------

export class QueryRewriter {
  private readonly llm: Llm;
  private readonly maxHistory: number;
  private readonly search?: Search;
  private readonly embed?: Embed;
  private readonly vectorSearch?: VectorSearch;

  constructor(opts: RewriterOptions) {
    this.llm = opts.llm;
    this.maxHistory = opts.maxHistory ?? 6;
    this.search = opts.search;
    this.embed = opts.embed;
    this.vectorSearch = opts.vectorSearch;
    if (!Number.isInteger(this.maxHistory) || this.maxHistory < 1) throw new RangeError('maxHistory must be >= 1');
  }

  // L1
  async rewrite(history: Turn[], question: string): Promise<string> {
    const q = question.trim();
    if (!q) throw new Error('question must not be empty');
    if (history.length === 0) return q; // nothing to resolve, save the call
    try {
      const out = stripQuotes(await this.llm(buildRewritePrompt(history, q, this.maxHistory)));
      return out || q;
    } catch {
      return q; // a failed rewrite should degrade search quality, not break it
    }
  }

  // L2
  async expand(question: string, n: number): Promise<string[]> {
    const q = question.trim();
    if (!q) throw new Error('question must not be empty');
    if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be a positive integer');
    let variants: string[] = [];
    try {
      variants = parseQueryList(await this.llm(buildExpandPrompt(q, n)));
    } catch {
      variants = [];
    }
    const seen = new Set([normalise(q)]);
    const out = [q];
    for (const v of variants) {
      if (out.length > n) break;
      const key = normalise(v);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(v);
    }
    return out;
  }

  async multiSearch(question: string, n: number, k: number): Promise<Scored[]> {
    const search = this.search;
    if (!search) throw new Error('multiSearch needs a search function');
    const queries = await this.expand(question, n);
    const settled = await Promise.allSettled(queries.map((q) => search(q, k)));
    const ok = settled.flatMap((s) => (s.status === 'fulfilled' ? [s.value] : []));
    if (ok.length === 0) throw (settled[0] as PromiseRejectedResult).reason;
    return mergeMax(ok, k);
  }

  // L3
  async hydeSearch(question: string, k: number): Promise<HydeResult> {
    const { embed, vectorSearch } = this;
    if (!embed || !vectorSearch) throw new Error('hydeSearch needs embed and vectorSearch');
    const q = question.trim();
    if (!q) throw new Error('question must not be empty');

    // The question embedding and the hypothetical answer don't depend on each other: run them together.
    const [qVec, hypo] = await Promise.all([
      embed(q),
      this.llm(buildHydePrompt(q)).then((s) => s.trim(), () => ''),
    ]);
    const vectors = [qVec];
    if (hypo) vectors.push(await embed(hypo));
    const lists = await Promise.all(vectors.map((v) => vectorSearch(v, k)));
    return { results: mergeMax(lists, k), usedHypothetical: vectors.length === 2 };
  }
}
