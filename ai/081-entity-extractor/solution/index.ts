export type EntityType = 'date' | 'amount' | 'email';

export interface Money {
  currency: 'INR' | 'USD';
  value: number;
}

export interface Entity {
  type: EntityType;
  text: string;
  /** UTF-16 offsets, so text.slice(start, end) === entity.text */
  start: number;
  end: number;
  /** L2: ISO date, Money, or lowercased email. */
  normalized: string | Money;
  /** L3: how sure the rule is, 0..1. */
  confidence: number;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const NUM = '(\\d+(?:,\\d+)*(?:\\.\\d+)?)'; // commas only between digits

const MULTIPLIER: Record<string, number> = {
  k: 1e3,
  lakh: 1e5,
  lakhs: 1e5,
  crore: 1e7,
  crores: 1e7,
  cr: 1e7,
  million: 1e6,
  mn: 1e6,
};

interface Rule {
  type: EntityType;
  re: RegExp;
  /** Returns null when the match is not a valid entity (for example 31/02/2024). */
  build: (m: RegExpExecArray) => { normalized: string | Money; confidence: number } | null;
}

// ---------- L2 helpers ----------

const pad = (n: number) => String(n).padStart(2, '0');

function isoDate(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1) return null;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]!;
  return d > days ? null : `${y}-${pad(m)}-${pad(d)}`;
}

const monthIndex = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;

/** Accepts YYYY-MM-DD, DD/MM/YYYY (also - and .), "12 March 2024", "March 12, 2024". */
export function normalizeDate(raw: string): string | null {
  const s = raw.trim();
  let m: RegExpExecArray | null;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) return isoDate(+m[1]!, +m[2]!, +m[3]!);
  // Indian convention: day first.
  if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s))) return isoDate(+m[3]!, +m[2]!, +m[1]!);
  if ((m = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)? ${MONTH},? (\\d{4})$`, 'i').exec(s))) {
    return isoDate(+m[3]!, monthIndex(m[2]!), +m[1]!);
  }
  if ((m = new RegExp(`^${MONTH} (\\d{1,2})(?:st|nd|rd|th)?,? (\\d{4})$`, 'i').exec(s))) {
    return isoDate(+m[3]!, monthIndex(m[1]!), +m[2]!);
  }
  return null;
}

/** Parses "₹1,50,000", "Rs. 500", "INR 2,500.50", "$20", "USD 3k", "2.5 crore". */
export function parseAmount(raw: string): Money | null {
  const s = raw.trim();
  const m = new RegExp(`^(₹|Rs\\.?|INR|\\$|USD)?\\s?${NUM}(?:\\s?([a-z]+))?$`, 'i').exec(s);
  if (!m) return null;
  const marker = m[1]?.toUpperCase();
  const word = m[3]?.toLowerCase();
  if (!marker && !word) return null; // a bare number is not money
  let mult = 1;
  if (word) {
    const found = MULTIPLIER[word];
    if (found === undefined) return null;
    mult = found;
  }
  const currency = marker === '$' || marker === 'USD' ? 'USD' : 'INR';
  const value = Math.round(Number(m[2]!.replace(/,/g, '')) * mult * 100) / 100;
  return Number.isFinite(value) ? { currency, value } : null;
}

// ---------- rules ----------

const RULES: Rule[] = [
  {
    type: 'email',
    re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g,
    build: (m) => ({ normalized: m[0].toLowerCase(), confidence: 0.99 }),
  },
  {
    type: 'date',
    re: /\b\d{4}-\d{2}-\d{2}\b/g,
    build: (m) => {
      const iso = normalizeDate(m[0]);
      return iso ? { normalized: iso, confidence: 0.95 } : null;
    },
  },
  {
    type: 'date',
    re: /\b(\d{1,2})[/.-](\d{1,2})[/.-]\d{4}\b/g,
    build: (m) => {
      const iso = normalizeDate(m[0]);
      if (!iso) return null;
      // 05/03/2024 could be 5 March or May 3; 25/03/2024 can only be day-first.
      return { normalized: iso, confidence: +m[1]! > 12 ? 0.9 : 0.7 };
    },
  },
  {
    type: 'date',
    re: new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)? ${MONTH},? \\d{4}\\b`, 'gi'),
    build: (m) => {
      const iso = normalizeDate(m[0]);
      return iso ? { normalized: iso, confidence: 0.9 } : null;
    },
  },
  {
    type: 'date',
    re: new RegExp(`\\b${MONTH} \\d{1,2}(?:st|nd|rd|th)?,? \\d{4}\\b`, 'gi'),
    build: (m) => {
      const iso = normalizeDate(m[0]);
      return iso ? { normalized: iso, confidence: 0.9 } : null;
    },
  },
  {
    type: 'amount',
    re: new RegExp(`(?:₹|\\bRs\\.?|\\bINR|\\$|\\bUSD)\\s?${NUM}(?:\\s?(?:lakhs?|crores?|cr|k|million|mn)\\b)?`, 'gi'),
    build: (m) => {
      const money = parseAmount(m[0]);
      return money ? { normalized: money, confidence: 0.95 } : null;
    },
  },
  {
    // No currency marker: "lakh" and "crore" are Indian units, so INR, but less certain.
    type: 'amount',
    re: /\b\d+(?:\.\d+)?\s?(?:lakhs?|crores?)\b/gi,
    build: (m) => {
      const money = parseAmount(m[0]);
      return money ? { normalized: money, confidence: 0.75 } : null;
    },
  },
];

// ---------- L1 / L3 ----------

export function extractEntities(text: string, opts: { minConfidence?: number } = {}): Entity[] {
  const min = opts.minConfidence ?? 0;
  if (!(min >= 0 && min <= 1)) throw new RangeError('minConfidence must be between 0 and 1');

  const candidates: Entity[] = [];
  for (const rule of RULES) {
    rule.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = rule.re.exec(text))) {
      const built = rule.build(m);
      if (built) candidates.push({ type: rule.type, text: m[0], start: m.index, end: m.index + m[0].length, ...built });
      if (m[0].length === 0) rule.re.lastIndex++;
    }
  }

  // Resolve overlaps: earliest start wins, then the longest, then the most confident.
  candidates.sort((a, b) => a.start - b.start || b.end - a.end || b.confidence - a.confidence);
  const kept: Entity[] = [];
  let lastEnd = -1;
  for (const c of candidates) {
    if (c.start < lastEnd) continue;
    kept.push(c);
    lastEnd = c.end;
  }
  return kept.filter((e) => e.confidence >= min);
}

export function highlight(
  text: string,
  entities: Entity[],
  render: (e: Entity) => string = (e) => `[[${e.type}:${e.text}]]`,
): string {
  const sorted = [...entities].sort((a, b) => a.start - b.start);
  let out = '';
  let pos = 0;
  for (const e of sorted) {
    if (e.start < 0 || e.end > text.length || e.start >= e.end || text.slice(e.start, e.end) !== e.text) {
      throw new Error(`bad span for "${e.text}"`);
    }
    if (e.start < pos) throw new Error('entities overlap');
    out += text.slice(pos, e.start) + render(e);
    pos = e.end;
  }
  return out + text.slice(pos);
}
