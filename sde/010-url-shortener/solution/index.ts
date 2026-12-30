const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const ALIAS_RE = /^[A-Za-z0-9_-]{3,30}$/;

export class InvalidUrlError extends Error {
  override name = 'InvalidUrlError';
}
export class InvalidAliasError extends Error {
  override name = 'InvalidAliasError';
}
export class AliasTakenError extends Error {
  override name = 'AliasTakenError';
}
export class RateLimitError extends Error {
  override name = 'RateLimitError';
  constructor(public readonly retryAfterMs: number) {
    super(`rate limit exceeded, retry after ${retryAfterMs}ms`);
  }
}

export function encodeBase62(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('n must be a non-negative safe integer');
  if (n === 0) return '0';
  let out = '';
  while (n > 0) {
    out = ALPHABET[n % 62] + out;
    n = Math.floor(n / 62);
  }
  return out;
}

export function decodeBase62(s: string): number {
  if (s.length === 0) throw new RangeError('empty code');
  let n = 0;
  for (const ch of s) {
    const d = ALPHABET.indexOf(ch);
    if (d < 0) throw new RangeError(`invalid base62 character: ${ch}`);
    n = n * 62 + d;
  }
  return n;
}

export interface UrlShortenerOptions {
  startCounter?: number;
  now?: () => number; // L3
  rateLimit?: { max: number; windowMs: number }; // L3
}

export interface ShortenOptions {
  alias?: string; // L2
  userId?: string; // L3
  ttlMs?: number; // L3
}

interface Link {
  url: string;
  expiresAt: number;
  generated: boolean;
}

export class UrlShortener {
  private readonly links = new Map<string, Link>(); // code -> link
  private readonly byUrl = new Map<string, string>(); // url -> generated code (for idempotency)
  private readonly clickLog = new Map<string, Record<string, number>>();
  private readonly userLog = new Map<string, number[]>();
  private counter: number;
  private readonly now: () => number;
  private readonly rateLimit?: { max: number; windowMs: number };

  constructor(options: UrlShortenerOptions = {}) {
    const start = options.startCounter ?? 1;
    if (!Number.isSafeInteger(start) || start < 0) throw new RangeError('startCounter must be a non-negative integer');
    this.counter = start;
    this.now = options.now ?? Date.now;
    this.rateLimit = options.rateLimit;
  }

  shorten(url: string, opts: ShortenOptions = {}): string {
    if (opts.userId !== undefined) this.checkRate(opts.userId);
    const normalized = normalizeUrl(url);
    const expiresAt = opts.ttlMs === undefined ? Infinity : this.now() + opts.ttlMs;

    if (opts.alias !== undefined) {
      if (!ALIAS_RE.test(opts.alias)) throw new InvalidAliasError(`invalid alias: ${opts.alias}`);
      const existing = this.live(opts.alias);
      if (existing) {
        if (existing.url === normalized) return opts.alias; // same request again: idempotent
        throw new AliasTakenError(`alias already in use: ${opts.alias}`);
      }
      this.links.set(opts.alias, { url: normalized, expiresAt, generated: false });
      return opts.alias;
    }

    const known = this.byUrl.get(normalized);
    if (known !== undefined && this.live(known)) return known;

    let code: string;
    do {
      code = encodeBase62(this.counter++);
    } while (this.links.has(code)); // skip codes already taken by custom aliases
    this.links.set(code, { url: normalized, expiresAt, generated: true });
    this.byUrl.set(normalized, code);
    return code;
  }

  resolve(code: string): string | undefined {
    const link = this.live(code);
    if (!link) return undefined;
    const day = new Date(this.now()).toISOString().slice(0, 10);
    let perDay = this.clickLog.get(code);
    if (!perDay) {
      perDay = {};
      this.clickLog.set(code, perDay);
    }
    perDay[day] = (perDay[day] ?? 0) + 1;
    return link.url;
  }

  clicks(code: string): Record<string, number> {
    return { ...(this.clickLog.get(code) ?? {}) };
  }

  private live(code: string): Link | undefined {
    const link = this.links.get(code);
    if (!link) return undefined;
    if (link.expiresAt <= this.now()) {
      this.links.delete(code);
      this.clickLog.delete(code);
      if (link.generated && this.byUrl.get(link.url) === code) this.byUrl.delete(link.url);
      return undefined;
    }
    return link;
  }

  /** Sliding log per user. Every shorten call with a userId counts, even one that later fails. */
  private checkRate(userId: string): void {
    if (!this.rateLimit) return;
    const { max, windowMs } = this.rateLimit;
    const t = this.now();
    const log = (this.userLog.get(userId) ?? []).filter((ts) => t - ts < windowMs);
    if (log.length >= max) {
      this.userLog.set(userId, log);
      throw new RateLimitError(log[0]! + windowMs - t);
    }
    log.push(t);
    this.userLog.set(userId, log);
  }
}

function normalizeUrl(raw: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new InvalidUrlError(`invalid url: ${raw}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new InvalidUrlError(`only http and https urls are allowed: ${raw}`);
  }
  return parsed.href;
}
