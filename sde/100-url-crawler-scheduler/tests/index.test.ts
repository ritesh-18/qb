import { describe, it, expect, vi } from 'vitest';
import { Crawler, normalizeUrl, type FetchResult } from '../src/index';

/** A fake web: page URL -> links on that page. Unknown pages are 404. */
function fakeWeb(pages: Record<string, string[]>, opts: { throwOn?: string[] } = {}) {
  const calls: string[] = [];
  const fetch = async (url: string): Promise<FetchResult> => {
    calls.push(url);
    if (opts.throwOn?.includes(url)) throw new Error('ECONNRESET');
    const links = pages[url];
    return links ? { status: 200, links } : { status: 404, links: [] };
  };
  return { fetch, calls };
}

/** A fake clock whose sleep() just moves time forward. No real waiting. */
function fakeTime() {
  let t = 0;
  const now = () => t;
  const sleep = vi.fn(async (ms: number) => {
    t += ms;
  });
  return { now, sleep };
}

const ticks = async (n: number) => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};

const SITE = {
  'https://a.com/': ['/a', '/b'],
  'https://a.com/a': ['/c'],
  'https://a.com/b': ['/c', '/a'],
  'https://a.com/c': ['/d'],
  'https://a.com/d': [],
};

describe('L1 · BFS frontier with dedupe and max depth', () => {
  it('normalizeUrl resolves, lowercases the host, drops fragments and rejects non-http', () => {
    expect(normalizeUrl('HTTPS://Example.COM/a#top')).toBe('https://example.com/a');
    expect(normalizeUrl('https://x.com')).toBe('https://x.com/');
    expect(normalizeUrl('b', 'https://x.com/dir/page')).toBe('https://x.com/dir/b');
    expect(normalizeUrl('mailto:me@x.com')).toBeNull();
    expect(normalizeUrl('not a url')).toBeNull();
  });

  it('crawls breadth-first, never fetches a page twice, and stops at maxDepth', async () => {
    const web = fakeWeb(SITE);
    const c = new Crawler({ fetch: web.fetch, maxDepth: 2 });
    const r = await c.crawl(['https://a.com']);
    expect(r.visited).toEqual(['https://a.com/', 'https://a.com/a', 'https://a.com/b', 'https://a.com/c']);
    expect(r.depthOf).toEqual({
      'https://a.com/': 0,
      'https://a.com/a': 1,
      'https://a.com/b': 1,
      'https://a.com/c': 2,
    });
    expect(web.calls).toEqual(r.visited); // /d is depth 3: never fetched
  });

  it('resolves relative links and skips fragments, bad URLs and other schemes', async () => {
    const web = fakeWeb({
      'https://a.com/': ['a#top', './a', 'mailto:x@y.com', 'http://[bad', '/b?q=1', 'https://a.com/#again'],
      'https://a.com/a': [],
      'https://a.com/b?q=1': [],
    });
    const r = await new Crawler({ fetch: web.fetch, maxDepth: 5 }).crawl(['https://a.com/', 'https://a.com/']);
    expect(r.visited).toEqual(['https://a.com/', 'https://a.com/a', 'https://a.com/b?q=1']);
    expect(web.calls).toHaveLength(3);
  });

  it('records 4xx/5xx and thrown errors as failed and does not follow their links', async () => {
    const web = fakeWeb(
      { 'https://a.com/': ['/boom', '/missing', '/ok'], 'https://a.com/ok': [], 'https://a.com/boom': ['/secret'] },
      { throwOn: ['https://a.com/boom'] },
    );
    const r = await new Crawler({ fetch: web.fetch, maxDepth: 3 }).crawl(['https://a.com/']);
    expect(r.visited).toEqual(['https://a.com/', 'https://a.com/ok']);
    expect(r.failed).toEqual(['https://a.com/boom', 'https://a.com/missing']);
    expect(web.calls).not.toContain('https://a.com/secret');
  });

  it('maxPages caps the number of fetches; maxDepth 0 fetches only the seeds', async () => {
    const web = fakeWeb(SITE);
    const r = await new Crawler({ fetch: web.fetch, maxDepth: 10, maxPages: 2 }).crawl(['https://a.com/']);
    expect(r.visited).toHaveLength(2);
    const web2 = fakeWeb(SITE);
    const r2 = await new Crawler({ fetch: web2.fetch, maxDepth: 0 }).crawl(['https://a.com/']);
    expect(r2.visited).toEqual(['https://a.com/']);
  });

  it('rejects invalid options', () => {
    const { fetch } = fakeWeb({});
    expect(() => new Crawler({ fetch, maxDepth: -1 })).toThrow(RangeError);
    expect(() => new Crawler({ fetch, maxDepth: 1, concurrency: 0 })).toThrow(RangeError);
    expect(() => new Crawler({ fetch, maxDepth: 1, maxPages: 0 })).toThrow(RangeError);
  });
});

describe('L2 · concurrency and per-host politeness', () => {
  function concurrencyProbe() {
    let inFlight = 0;
    let max = 0;
    const fetch = async (): Promise<FetchResult> => {
      inFlight++;
      max = Math.max(max, inFlight);
      await ticks(5);
      inFlight--;
      return { status: 200, links: [] };
    };
    return { fetch, max: () => max };
  }
  const tenHosts = Array.from({ length: 10 }, (_, i) => `https://h${i}.com/`);

  it('never runs more than `concurrency` fetches at once, and uses all of them', async () => {
    const p = concurrencyProbe();
    const r = await new Crawler({ fetch: p.fetch, maxDepth: 0, concurrency: 3 }).crawl(tenHosts);
    expect(r.visited).toHaveLength(10);
    expect(p.max()).toBe(3);
  });

  it('defaults to one fetch at a time', async () => {
    const p = concurrencyProbe();
    await new Crawler({ fetch: p.fetch, maxDepth: 0 }).crawl(tenHosts);
    expect(p.max()).toBe(1);
  });

  it('skips ahead to another host instead of waiting on a busy one', async () => {
    const time = fakeTime();
    const starts: [string, number][] = [];
    const fetch = async (url: string): Promise<FetchResult> => {
      starts.push([url, time.now()]);
      return { status: 200, links: [] };
    };
    const c = new Crawler({ fetch, maxDepth: 0, politenessDelayMs: 100, ...time });
    await c.crawl(['https://a.com/1', 'https://a.com/2', 'https://b.com/1']);
    expect(starts).toEqual([
      ['https://a.com/1', 0],
      ['https://b.com/1', 0],
      ['https://a.com/2', 100],
    ]);
    expect(time.sleep).toHaveBeenCalledWith(100);
  });

  it('spaces fetches to the same host by the delay', async () => {
    const time = fakeTime();
    const starts: number[] = [];
    const fetch = async (): Promise<FetchResult> => {
      starts.push(time.now());
      return { status: 200, links: [] };
    };
    const seeds = [1, 2, 3, 4].map((i) => `https://a.com/${i}`);
    await new Crawler({ fetch, maxDepth: 0, politenessDelayMs: 50, ...time }).crawl(seeds);
    expect(starts).toEqual([0, 50, 100, 150]);
  });

  it('keeps per-host spacing even with several workers', async () => {
    const time = fakeTime();
    const byHost = new Map<string, number[]>();
    const fetch = async (url: string): Promise<FetchResult> => {
      const host = new URL(url).host;
      byHost.set(host, [...(byHost.get(host) ?? []), time.now()]);
      await ticks(3);
      return { status: 200, links: [] };
    };
    const seeds: string[] = [];
    for (const h of ['a', 'b', 'c']) for (let i = 0; i < 3; i++) seeds.push(`https://${h}.com/${i}`);
    const r = await new Crawler({ fetch, maxDepth: 0, concurrency: 3, politenessDelayMs: 100, ...time }).crawl(seeds);
    expect(r.visited).toHaveLength(9);
    for (const times of byHost.values()) {
      expect(times).toHaveLength(3);
      for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(100);
    }
  });
});

describe('L3 · robots rules, priority, checkpoint and resume', () => {
  it('never fetches disallowed paths and loads robots once per host', async () => {
    const web = fakeWeb({
      'https://a.com/': ['/private/x', '/public', '/tmp/file', 'https://b.com/'],
      'https://a.com/public': ['/private/y'],
      'https://b.com/': [],
    });
    const robots = vi.fn(async (host: string) => (host === 'a.com' ? ['/private', '/tmp/', ''] : []));
    const r = await new Crawler({ fetch: web.fetch, maxDepth: 3, robots }).crawl(['https://a.com/']);
    expect(r.visited).toEqual(['https://a.com/', 'https://a.com/public', 'https://b.com/']);
    expect(r.blocked).toEqual(['https://a.com/private/x', 'https://a.com/tmp/file', 'https://a.com/private/y']);
    expect(web.calls.some((u) => u.includes('/private') || u.includes('/tmp/'))).toBe(false);
    expect(robots).toHaveBeenCalledTimes(2);
  });

  it('treats a failing robots loader as "allow everything"', async () => {
    const web = fakeWeb({ 'https://a.com/': ['/x'], 'https://a.com/x': [] });
    const robots = async (): Promise<string[]> => {
      throw new Error('robots.txt timed out');
    };
    const r = await new Crawler({ fetch: web.fetch, maxDepth: 1, robots }).crawl(['https://a.com/']);
    expect(r.visited).toEqual(['https://a.com/', 'https://a.com/x']);
    expect(r.blocked).toEqual([]);
  });

  it('fetches higher-scored URLs first, FIFO among equal scores', async () => {
    const web = fakeWeb({
      'https://a.com/': ['/x', '/important', '/y', '/also-important'],
      'https://a.com/x': [],
      'https://a.com/y': [],
      'https://a.com/important': [],
      'https://a.com/also-important': [],
    });
    const score = (url: string) => (url.includes('important') ? 10 : 0);
    const r = await new Crawler({ fetch: web.fetch, maxDepth: 1, score }).crawl(['https://a.com/']);
    expect(r.visited).toEqual([
      'https://a.com/',
      'https://a.com/important',
      'https://a.com/also-important',
      'https://a.com/x',
      'https://a.com/y',
    ]);
  });

  it('checkpoint + resume finishes the crawl without fetching anything twice', async () => {
    const full = fakeWeb(SITE);
    const expected = await new Crawler({ fetch: full.fetch, maxDepth: 5 }).crawl(['https://a.com/']);

    const web = fakeWeb(SITE);
    const first = new Crawler({ fetch: web.fetch, maxDepth: 5, maxPages: 2 });
    await first.crawl(['https://a.com/']);
    const state = JSON.parse(JSON.stringify(first.checkpoint())); // must survive serialisation
    expect(state.frontier.length).toBeGreaterThan(0);

    const second = new Crawler({ fetch: web.fetch, maxDepth: 5 });
    const r = await second.resume(state);
    expect(r.visited).toEqual(expected.visited);
    expect(r.depthOf).toEqual(expected.depthOf);
    expect(web.calls).toEqual(full.calls); // same fetches, each exactly once
  });

  it('a finished crawl checkpoints with an empty frontier', async () => {
    const web = fakeWeb(SITE);
    const c = new Crawler({ fetch: web.fetch, maxDepth: 5 });
    await c.crawl(['https://a.com/']);
    const s = c.checkpoint();
    expect(s.frontier).toEqual([]);
    expect(s.seen).toContain('https://a.com/d');
    expect(s.visited).toHaveLength(5);
  });
});
