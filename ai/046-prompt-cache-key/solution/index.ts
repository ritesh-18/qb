export type Volatility = 'static' | 'daily' | 'session' | 'request';

export interface Section {
  name: string;
  text: string;
  volatility: Volatility;
}

export interface CacheRules {
  /** Prefixes shorter than this are never cached. */
  minTokens: number;
  /** Above the minimum, the cached length grows in steps of this size. */
  increment: number;
}

export interface SavingsOptions extends CacheRules {
  countTokens: (text: string) => number;
  inputPerMillion: number;
  cachedPerMillion: number;
}

export interface SavingsReport {
  requests: number;
  totalTokens: number;
  cachedTokens: number;
  costWithoutCache: number;
  costWithCache: number;
  savings: number;
  savingsPct: number;
}

export interface BusterWarning {
  section: string;
  match: string;
}

const RANK: Record<Volatility, number> = { static: 0, daily: 1, session: 2, request: 3 };

// ISO dates with optional time, and UUIDs: classic values that silently change every request.
const BUSTERS = [
  /\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?\b/g,
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
];

export function commonPrefixLength(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a.charCodeAt(i) === b.charCodeAt(i)) i++;
  return i;
}

export function commonPrefix(prompts: string[]): string {
  if (prompts.length === 0) return '';
  let len = prompts[0]!.length;
  for (const p of prompts) len = Math.min(len, commonPrefixLength(prompts[0]!, p));
  return prompts[0]!.slice(0, len);
}

export function cacheableLength(prefixTokens: number, rules: CacheRules): number {
  if (!(rules.minTokens >= 1) || !(rules.increment >= 1)) throw new RangeError('minTokens and increment must be >= 1');
  if (prefixTokens < rules.minTokens) return 0;
  return rules.minTokens + Math.floor((prefixTokens - rules.minTokens) / rules.increment) * rules.increment;
}

export function orderSections(sections: Section[]): Section[] {
  // Array.prototype.sort is stable, so sections with equal volatility keep their order.
  return [...sections].sort((a, b) => RANK[a.volatility] - RANK[b.volatility]);
}

export function buildPrompt(sections: Section[], separator = '\n\n'): string {
  return orderSections(sections).map((s) => s.text).join(separator);
}

export function findCacheBusters(text: string): string[] {
  const found: Array<{ index: number; match: string }> = [];
  for (const re of BUSTERS) {
    for (const m of text.matchAll(re)) found.push({ index: m.index!, match: m[0] });
  }
  return found.sort((a, b) => a.index - b.index).map((f) => f.match);
}

export function lintSections(sections: Section[]): BusterWarning[] {
  const out: BusterWarning[] = [];
  for (const s of sections) {
    if (s.volatility !== 'static') continue;
    for (const match of findCacheBusters(s.text)) out.push({ section: s.name, match });
  }
  return out;
}

export function estimateSavings(prompts: string[], opts: SavingsOptions): SavingsReport {
  let totalTokens = 0;
  let cachedTokens = 0;
  prompts.forEach((p, i) => {
    const tokens = opts.countTokens(p);
    totalTokens += tokens;
    let best = 0;
    for (let j = 0; j < i; j++) best = Math.max(best, commonPrefixLength(prompts[j]!, p));
    if (best > 0) cachedTokens += Math.min(tokens, cacheableLength(opts.countTokens(p.slice(0, best)), opts));
  });
  const costWithoutCache = (totalTokens * opts.inputPerMillion) / 1_000_000;
  const costWithCache =
    ((totalTokens - cachedTokens) * opts.inputPerMillion + cachedTokens * opts.cachedPerMillion) / 1_000_000;
  const savings = costWithoutCache - costWithCache;
  return {
    requests: prompts.length,
    totalTokens,
    cachedTokens,
    costWithoutCache,
    costWithCache,
    savings,
    savingsPct: costWithoutCache === 0 ? 0 : (savings / costWithoutCache) * 100,
  };
}
