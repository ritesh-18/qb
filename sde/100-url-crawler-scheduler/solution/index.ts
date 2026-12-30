export interface FetchResult {
  status: number;
  links: string[];
}

export type Fetcher = (url: string) => Promise<FetchResult>;

export interface CrawlerOptions {
  fetch: Fetcher;
  maxDepth: number;
  maxPages?: number;
  // L2
  concurrency?: number;
  politenessDelayMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  // L3
  robots?: (host: string) => Promise<string[]>;
  score?: (url: string, depth: number) => number;
}

export interface CrawlResult {
  visited: string[];
  failed: string[];
  blocked: string[];
  depthOf: Record<string, number>;
}

export interface FrontierItem {
  url: string;
  depth: number;
}

export interface CrawlState {
  frontier: FrontierItem[];
  seen: string[];
  visited: string[];
  failed: string[];
  blocked: string[];
  depthOf: Record<string, number>;
}

/** Resolve against base, keep only http(s), drop the #fragment. Returns null for anything unusable. */
export function normalizeUrl(url: string, base?: string): string | null {
  let u: URL;
  try {
    u = new URL(url, base);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  u.hash = '';
  return u.href;
}

const hostOf = (url: string) => new URL(url).host;

interface QueueItem extends FrontierItem {
  score: number;
}

export class Crawler {
  private readonly fetchFn: Fetcher;
  private readonly maxDepth: number;
  private readonly maxPages: number;
  private readonly concurrency: number;
  private readonly delayMs: number;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly robots?: (host: string) => Promise<string[]>;
  private readonly score?: (url: string, depth: number) => number;

  private frontier: QueueItem[] = []; // sorted: highest score first, FIFO within a score
  private seen = new Set<string>();
  private order: string[] = []; // URLs in the order their fetch started
  private ok = new Set<string>();
  private blocked: string[] = [];
  private depthOf: Record<string, number> = {};

  private started = 0; // fetches started by this instance (for maxPages)
  private inFlight = 0;
  private running = false;
  private waiters: (() => void)[] = [];
  private nextAllowed = new Map<string, number>(); // host -> earliest next fetch time
  private rules = new Map<string, string[]>();
  private rulesLoading = new Map<string, Promise<void>>();

  constructor(options: CrawlerOptions) {
    const { maxDepth, maxPages = Infinity, concurrency = 1, politenessDelayMs = 0 } = options;
    if (!Number.isInteger(maxDepth) || maxDepth < 0) throw new RangeError('maxDepth must be an integer >= 0');
    if (!(maxPages >= 1)) throw new RangeError('maxPages must be >= 1');
    if (!Number.isInteger(concurrency) || concurrency < 1) throw new RangeError('concurrency must be an integer >= 1');
    if (!(politenessDelayMs >= 0)) throw new RangeError('politenessDelayMs must be >= 0');
    this.fetchFn = options.fetch;
    this.maxDepth = maxDepth;
    this.maxPages = maxPages;
    this.concurrency = concurrency;
    this.delayMs = politenessDelayMs;
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.robots = options.robots;
    this.score = options.score;
  }

  async crawl(seeds: string[]): Promise<CrawlResult> {
    if (this.running) throw new Error('crawl already running');
    this.running = true;
    try {
      for (const s of seeds) {
        const url = normalizeUrl(s);
        if (url && !this.seen.has(url)) {
          this.seen.add(url);
          this.enqueue({ url, depth: 0 });
        }
      }
      await Promise.all(Array.from({ length: this.concurrency }, () => this.worker()));
      return this.result();
    } finally {
      this.running = false;
    }
  }

  checkpoint(): CrawlState {
    const r = this.result();
    return {
      frontier: this.frontier.map(({ url, depth }) => ({ url, depth })),
      seen: [...this.seen],
      visited: r.visited,
      failed: r.failed,
      blocked: r.blocked,
      depthOf: r.depthOf,
    };
  }

  async resume(state: CrawlState): Promise<CrawlResult> {
    this.seen = new Set(state.seen);
    this.order = [...state.visited, ...state.failed];
    this.ok = new Set(state.visited);
    this.blocked = [...state.blocked];
    this.depthOf = { ...state.depthOf };
    this.frontier = [];
    for (const item of state.frontier) this.enqueue(item);
    return this.crawl([]);
  }

  // ---- internals ----

  private result(): CrawlResult {
    return {
      visited: this.order.filter((u) => this.ok.has(u)),
      failed: this.order.filter((u) => !this.ok.has(u)),
      blocked: [...this.blocked],
      depthOf: { ...this.depthOf },
    };
  }

  private enqueue(item: FrontierItem): void {
    const score = this.score ? this.score(item.url, item.depth) : 0;
    // Stable insert: after every item with score >= this one.
    let i = this.frontier.length;
    while (i > 0 && this.frontier[i - 1]!.score < score) i--;
    this.frontier.splice(i, 0, { ...item, score });
  }

  private async worker(): Promise<void> {
    for (;;) {
      if (this.started >= this.maxPages) return;
      const t = this.now();
      const idx = this.frontier.findIndex((it) => (this.nextAllowed.get(hostOf(it.url)) ?? -Infinity) <= t);

      if (idx >= 0) {
        const item = this.frontier[idx]!;
        const host = hostOf(item.url);
        if (this.robots && !this.rules.has(host)) {
          await this.loadRules(host); // then re-pick: the world may have changed while we waited
          continue;
        }
        this.frontier.splice(idx, 1);
        if (this.isBlocked(item.url)) {
          this.blocked.push(item.url);
          continue;
        }
        this.nextAllowed.set(host, t + this.delayMs); // reserve the host before awaiting
        await this.process(item);
        continue;
      }

      if (this.frontier.length === 0) {
        if (this.inFlight === 0) return; // nothing queued, nothing that could add more
        await new Promise<void>((r) => this.waiters.push(r));
        continue;
      }

      // Work is queued, but every host is still in its politeness window.
      let earliest = Infinity;
      for (const it of this.frontier) earliest = Math.min(earliest, this.nextAllowed.get(hostOf(it.url)) ?? -Infinity);
      await this.sleep(Math.max(0, earliest - t));
    }
  }

  private async process(item: FrontierItem): Promise<void> {
    const { url, depth } = item;
    this.started++;
    this.inFlight++;
    this.order.push(url);
    this.depthOf[url] = depth;
    try {
      const res = await this.fetchFn(url);
      if (res.status < 400) {
        this.ok.add(url);
        if (depth < this.maxDepth) {
          for (const link of res.links) {
            const next = normalizeUrl(link, url);
            if (next && !this.seen.has(next)) {
              this.seen.add(next); // mark on enqueue, so it's never queued twice
              this.enqueue({ url: next, depth: depth + 1 });
            }
          }
        }
      }
    } catch {
      // network error: recorded as failed below (not in `ok`)
    } finally {
      this.inFlight--;
      const w = this.waiters;
      this.waiters = [];
      for (const wake of w) wake();
    }
  }

  private loadRules(host: string): Promise<void> {
    let p = this.rulesLoading.get(host);
    if (!p) {
      p = this.robots!(host)
        .then((prefixes) => prefixes.filter((x) => x !== ''))
        .catch(() => [] as string[]) // robots unavailable: allow everything
        .then((prefixes) => {
          this.rules.set(host, prefixes);
        });
      this.rulesLoading.set(host, p);
    }
    return p;
  }

  private isBlocked(url: string): boolean {
    const prefixes = this.rules.get(hostOf(url));
    if (!prefixes) return false;
    const path = new URL(url).pathname;
    return prefixes.some((p) => path.startsWith(p));
  }
}
