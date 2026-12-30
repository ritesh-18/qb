// Reference solution: blocklist moderation with obfuscation handling, severities and allowlist context.

export type Severity = 'low' | 'medium' | 'high';
export type TermConfig = { term: string; category?: string; severity?: Severity };
export type ModerationMatch = {
  term: string;
  category: string;
  severity: Severity;
  start: number;
  end: number;
  text: string;
};
export type ModerationResult = {
  flagged: boolean;
  action: 'allow' | 'flag' | 'block';
  maxSeverity: Severity | null;
  categories: string[];
  matches: ModerationMatch[];
};
export type FilterOptions = {
  terms: Array<string | TermConfig>;
  detectObfuscation?: boolean; // L2
  allowlist?: string[]; // L3
  blockAt?: Severity; // L3
};

const RANK: Record<Severity, number> = { low: 1, medium: 2, high: 3 };

// Leetspeak → letter. '1' becomes a special marker that can stand for either 'i' or 'l'.
const ONE = '\u0131';
const LEET: Record<string, string> = { '0': 'o', '1': ONE, '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' };
const WORDISH = /[\p{L}\p{N}@$]/u;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

type Term = { term: string; category: string; severity: Severity; plain: RegExp; skeleton: RegExp };

export class ModerationFilter {
  private readonly terms: Term[];
  private readonly obfuscation: boolean;
  private readonly allowlist: RegExp[];
  private readonly blockAt: Severity;

  constructor(opts: FilterOptions) {
    this.obfuscation = opts.detectObfuscation ?? false;
    this.blockAt = opts.blockAt ?? 'high';
    this.terms = opts.terms.map((t) => {
      const cfg = typeof t === 'string' ? { term: t } : t;
      const term = cfg.term.trim().toLowerCase();
      if (!/[\p{L}\p{N}]/u.test(term)) throw new RangeError(`invalid term: "${cfg.term}"`);
      return {
        term,
        category: cfg.category ?? 'general',
        severity: cfg.severity ?? 'medium',
        plain: plainRegex(term),
        skeleton: skeletonRegex(term),
      };
    });
    this.allowlist = (opts.allowlist ?? []).map(plainRegex);
  }

  check(text: string): ModerationResult {
    const allowed = this.allowedSpans(text);
    const matches: ModerationMatch[] = [];
    for (const t of this.terms) {
      const spans = this.obfuscation ? findSkeleton(text, t.skeleton) : findPlain(text, t.plain);
      for (const [start, end] of spans) {
        if (allowed.some(([s, e]) => s <= start && end <= e)) continue; // inside an allowed phrase
        matches.push({ term: t.term, category: t.category, severity: t.severity, start, end, text: text.slice(start, end) });
      }
    }
    matches.sort((a, b) => a.start - b.start || b.end - a.end);

    let maxSeverity: Severity | null = null;
    for (const m of matches) if (!maxSeverity || RANK[m.severity] > RANK[maxSeverity]) maxSeverity = m.severity;
    const action = !maxSeverity ? 'allow' : RANK[maxSeverity] >= RANK[this.blockAt] ? 'block' : 'flag';
    return {
      flagged: matches.length > 0,
      action,
      maxSeverity,
      categories: [...new Set(matches.map((m) => m.category))].sort(),
      matches,
    };
  }

  mask(text: string): string {
    const chars = text.split('');
    for (const m of this.check(text).matches) for (let i = m.start; i < m.end; i++) chars[i] = '*';
    return chars.join('');
  }

  private allowedSpans(text: string): Array<[number, number]> {
    return this.allowlist.flatMap((re) => findPlain(text, re));
  }
}

// ---------- L1: plain matching with word boundaries ----------

function plainRegex(term: string): RegExp {
  const body = term.trim().split(/\s+/).map(escapeRe).join('\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'giu');
}

function findPlain(text: string, re: RegExp): Array<[number, number]> {
  return [...text.matchAll(new RegExp(re.source, re.flags))].map((m) => [m.index!, m.index! + m[0].length]);
}

// ---------- L2: skeleton matching ----------

/**
 * Term → regex over the skeleton. A run of one letter in the term matches exactly 1 or 3+
 * copies in the text ("stuuupid"), but not 2, so "good" doesn't match "god".
 */
function skeletonRegex(term: string): RegExp {
  const letters = Array.from(term.replace(/[^\p{L}\p{N}]/gu, ''));
  let src = '';
  for (let i = 0; i < letters.length; ) {
    let j = i;
    while (j < letters.length && letters[j] === letters[i]) j++;
    const c = letters[i]!;
    const cls = c === 'i' || c === 'l' ? `[${c}${ONE}]` : escapeRe(c);
    const n = j - i;
    src += n === 1 ? `${cls}(?:${cls}${cls}+)?` : `${cls}{${n},}`;
    i = j;
  }
  return new RegExp(src, 'gu');
}

type Skeleton = { s: string; starts: number[]; ends: number[] };

/** Lowercased, leet-mapped letters only, each remembering where it came from in the original. */
function buildSkeleton(text: string): Skeleton {
  let s = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let i = 0;
  for (const ch of text) {
    const lower = ch.toLowerCase();
    const mapped = LEET[lower] ?? (/[\p{L}\p{N}]/u.test(lower) ? lower : null);
    if (mapped !== null) {
      s += mapped;
      // one entry per UTF-16 unit, so regex indexes into `s` map straight back to `text`
      for (let k = 0; k < mapped.length; k++) {
        starts.push(i);
        ends.push(i + ch.length);
      }
    }
    i += ch.length;
  }
  return { s, starts, ends };
}

function findSkeleton(text: string, re: RegExp): Array<[number, number]> {
  const sk = buildSkeleton(text);
  const out: Array<[number, number]> = [];
  const r = new RegExp(re.source, re.flags);
  let m: RegExpExecArray | null;
  while ((m = r.exec(sk.s))) {
    const start = sk.starts[m.index]!;
    const end = sk.ends[m.index + m[0].length - 1]!;
    const before = start > 0 ? text[start - 1]! : '';
    const after = end < text.length ? text[end]! : '';
    if (!WORDISH.test(before) && !WORDISH.test(after)) {
      out.push([start, end]);
      r.lastIndex = m.index + m[0].length;
    } else {
      r.lastIndex = m.index + 1; // boundary failed: retry from the next skeleton position
    }
  }
  return out;
}
