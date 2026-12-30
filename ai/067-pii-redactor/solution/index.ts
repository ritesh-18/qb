// Reference solution: PII detection, redaction and reversible tokenisation.

export type PiiType = 'EMAIL' | 'PHONE' | 'PAN' | 'AADHAAR' | 'CARD';
export type PiiMatch = { type: PiiType; value: string; start: number; end: number };

// Priority order: when two patterns overlap, the earlier type wins.
const PRIORITY: PiiType[] = ['EMAIL', 'CARD', 'AADHAAR', 'PAN', 'PHONE'];

const PATTERNS: Record<PiiType, RegExp> = {
  EMAIL: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g,
  // 13-19 digits with optional single space/hyphen separators; checked with Luhn afterwards
  CARD: /(?<!\d[ -]?)(?:\d[ -]?){12,18}\d(?![ -]?\d)/g,
  // 12 digits, first digit 2-9, groups of 4 with the same separator (or none)
  AADHAAR: /(?<!\d[ -]?)[2-9]\d{3}([ -]?)\d{4}\1\d{4}(?![ -]?\d)/g,
  // 5 letters, 4 digits, 1 letter
  PAN: /\b[A-Z]{5}\d{4}[A-Z]\b/g,
  // Indian mobile: optional +91 or 0, then 10 digits starting 6-9, optional break after 5 digits
  PHONE: /(?<![\d+])(?:\+91[ -]?|0)?[6-9]\d{4}[ -]?\d{5}(?!\d)/g,
};

// ---------- L2 helper ----------

export function luhnValid(input: string): boolean {
  const digits = input.replace(/[ -]/g, '');
  if (!/^\d{2,}$/.test(digits)) return false;
  let sum = 0;
  // from the right, double every second digit; subtract 9 if the result is above 9
  for (let i = 0; i < digits.length; i++) {
    let d = digits.charCodeAt(digits.length - 1 - i) - 48;
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

// ---------- L1 + L2 ----------

export function detect(text: string, types: PiiType[] = PRIORITY): PiiMatch[] {
  const accepted: PiiMatch[] = [];
  const overlaps = (s: number, e: number) => accepted.some((m) => s < m.end && m.start < e);
  for (const type of PRIORITY) {
    if (!types.includes(type)) continue;
    const re = new RegExp(PATTERNS[type].source, 'g');
    for (const m of text.matchAll(re)) {
      const start = m.index!;
      const end = start + m[0].length;
      if (type === 'CARD' && !luhnValid(m[0])) continue;
      if (overlaps(start, end)) continue;
      accepted.push({ type, value: m[0], start, end });
    }
  }
  return accepted.sort((a, b) => a.start - b.start);
}

function replaceMatches(text: string, matches: PiiMatch[], replacement: (m: PiiMatch) => string): string {
  let out = '';
  let last = 0;
  for (const m of matches) {
    out += text.slice(last, m.start) + replacement(m);
    last = m.end;
  }
  return out + text.slice(last);
}

export function redact(text: string, opts: { types?: PiiType[] } = {}): { text: string; found: PiiMatch[] } {
  const found = detect(text, opts.types);
  return { text: replaceMatches(text, found, (m) => `[${m.type}]`), found };
}

// ---------- L3 ----------

/** Key used to decide that two spellings are the same value. */
function normalizeValue(type: PiiType, value: string): string {
  switch (type) {
    case 'EMAIL':
      return value.toLowerCase();
    case 'PHONE':
      return value.replace(/\D/g, '').slice(-10); // drop +91 / 0 prefix
    case 'CARD':
    case 'AADHAAR':
      return value.replace(/\D/g, '');
    case 'PAN':
      return value;
  }
}

const TOKEN_RE = /<(EMAIL|PHONE|PAN|AADHAAR|CARD)_(\d+)>/g;

export class PiiVault {
  private readonly byKey = new Map<string, string>(); // `${type}:${normalized}` → token
  private readonly byToken = new Map<string, { type: PiiType; value: string }>();
  private readonly counters = new Map<PiiType, number>();

  tokenize(text: string, opts: { types?: PiiType[] } = {}): string {
    return replaceMatches(text, detect(text, opts.types), (m) => {
      const key = `${m.type}:${normalizeValue(m.type, m.value)}`;
      let token = this.byKey.get(key);
      if (!token) {
        const n = (this.counters.get(m.type) ?? 0) + 1;
        this.counters.set(m.type, n);
        token = `<${m.type}_${n}>`;
        this.byKey.set(key, token);
        this.byToken.set(token, { type: m.type, value: m.value }); // keep the first spelling seen
      }
      return token;
    });
  }

  restore(text: string): string {
    // One pass over the text: restored values are never scanned again.
    return text.replace(TOKEN_RE, (tok) => this.byToken.get(tok)?.value ?? tok);
  }

  mappings(): Array<{ token: string; type: PiiType; value: string }> {
    return [...this.byToken].map(([token, { type, value }]) => ({ token, type, value }));
  }

  get size(): number {
    return this.byToken.size;
  }

  clear(): void {
    this.byKey.clear();
    this.byToken.clear();
    this.counters.clear();
  }
}
