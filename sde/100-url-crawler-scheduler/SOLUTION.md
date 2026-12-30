# 100 · Web Crawler Frontier: Solution and analysis

## Why interviewers ask this

- **"Design a web crawler" is one of the most common system design questions**, and the frontier is its heart. This coding version checks whether you can build the part that's usually hand-waved: what gets fetched next, how you avoid duplicates, and how you stay polite to websites.
- **It combines several SDE-2 skills in one problem:** BFS, deduplication, async concurrency with a worker pool, rate limiting per key, and making a long-running job resumable.
- **Real systems look like this.** Googlebot, Bing, Common Crawl (built on Apache Nutch) and search-engine-style crawlers inside companies (price monitoring, SEO tools, link checkers) all have a frontier with per-host politeness and robots.txt handling. Crawling too fast gets your IPs banned, which is a production failure interviewers like to hear you anticipate.

**At SDE-2 level, they expect you to:** write a correct BFS crawler with dedupe and depth limit, add a bounded worker pool without race conditions, explain per-host rate limiting, and discuss how this becomes a distributed system (URL partitioning by host, a persistent frontier, a seen-set at scale).

## The key idea

The frontier is a queue, but the scheduler doesn't simply take the head. It takes the **first URL whose host is allowed to be fetched now**:

```
 frontier: [a.com/2, a.com/3, b.com/1, c.com/1]
 nextAllowed: a.com → t=100, b.com → t=0, c.com → t=0      (now t=0)

 worker picks b.com/1   (a.com is still in its politeness window)
 worker picks c.com/1
 nothing ready → sleep(100) → picks a.com/2, a.com becomes busy until t=200
```

Three rules keep it correct:

1. **Mark a URL as seen when it's queued**, not when it's fetched. Otherwise two pages linking to the same URL queue it twice.
2. **Pick and reserve synchronously.** In JavaScript, nothing else runs between two lines unless there's an `await`. Removing the URL from the frontier and setting `nextAllowed[host]` happen before the worker awaits `fetch`, so two workers can never take the same URL or the same host slot.
3. **Workers only stop when nothing is queued and nothing is running.** An empty queue alone isn't the end: an in-flight page may add more links.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | BFS, dedupe, depth, failures, `maxPages` | `seen` set filled at enqueue time. URLs normalised with the `URL` class. Failures recorded but don't stop the crawl. |
| L2 | Worker pool, politeness | `concurrency` workers share one frontier. `nextAllowed` per host. Idle workers either `sleep` (queued but not ready) or wait on a "something finished" signal. |
| L3 | Robots, priority, resume | Robots loaded lazily as a cached promise per host. Frontier kept sorted by score with stable insertion. State is plain data, so `JSON.stringify` works. |

### Why a worker pool, and not `Promise.all(urls.map(fetch))`?

The set of URLs isn't known in advance. It grows as pages are fetched. A pool of N long-lived workers, each looping "pick, fetch, enqueue links", naturally caps concurrency and picks up new work as it appears. It's the same pattern as question 014 (promise pool), with a queue that grows.

### Waiting without spinning

A worker with nothing to do has two different reasons to wait:

- **URLs are queued, but all their hosts are cooling down.** Waiting for time to pass is correct, so it calls `sleep(earliestReady - now)`.
- **Nothing is queued, but fetches are running.** Only a finished fetch can create new work, so it waits on a promise that `process()` resolves in its `finally` block.

A busy loop (`while (!ready) {}`) would freeze Node's event loop. Polling with `sleep(10)` works but wastes time and makes tests depend on timing. Injecting `now` and `sleep` makes the politeness tests exact and instant.

### Robots: load lazily, decide at fetch time

Rules are loaded the first time a URL on that host reaches the front, not when it's discovered. Discovery happens for thousands of hosts you may never fetch, so loading eagerly wastes requests. The loader's promise is cached in a map, so two workers asking for the same host share one request. After the `await`, the worker picks again from scratch, because the frontier may have changed while it waited.

### Checkpoint and resume

A crawl can run for days. If the process dies, you don't want to start again. The state you need is small: the frontier, the seen set and the results so far. Since `maxPages` stops *starting* fetches and then waits for running ones, the checkpoint taken after `crawl` returns never has fetches half done. In production you would checkpoint periodically while running, and accept that a page in flight at crash time is fetched again (at-least-once).

## Solution

See [`solution/index.ts`](./solution/index.ts). The worker loop is the core:

```ts
private async worker(): Promise<void> {
  for (;;) {
    if (this.started >= this.maxPages) return;
    const t = this.now();
    const idx = this.frontier.findIndex((it) => (this.nextAllowed.get(hostOf(it.url)) ?? -Infinity) <= t);

    if (idx >= 0) {
      const item = this.frontier[idx]!;
      const host = hostOf(item.url);
      if (this.robots && !this.rules.has(host)) { await this.loadRules(host); continue; }
      this.frontier.splice(idx, 1);
      if (this.isBlocked(item.url)) { this.blocked.push(item.url); continue; }
      this.nextAllowed.set(host, t + this.delayMs);   // reserve before awaiting
      await this.process(item);
      continue;
    }
    if (this.frontier.length === 0) {
      if (this.inFlight === 0) return;                 // truly done
      await new Promise<void>((r) => this.waiters.push(r));
      continue;
    }
    let earliest = Infinity;
    for (const it of this.frontier) earliest = Math.min(earliest, this.nextAllowed.get(hostOf(it.url)) ?? -Infinity);
    await this.sleep(Math.max(0, earliest - t));
  }
}
```

Processing a page, with dedupe at enqueue time:

```ts
this.started++; this.inFlight++; this.order.push(url); this.depthOf[url] = depth;
try {
  const res = await this.fetchFn(url);
  if (res.status < 400) {
    this.ok.add(url);
    if (depth < this.maxDepth) for (const link of res.links) {
      const next = normalizeUrl(link, url);
      if (next && !this.seen.has(next)) { this.seen.add(next); this.enqueue({ url: next, depth: depth + 1 }); }
    }
  }
} catch { /* counted as failed */ }
finally { this.inFlight--; /* wake every waiting worker */ }
```

## Complexity

F = frontier size, L = links on a page.

| Operation | Time | Notes |
| --- | --- | --- |
| Pick next URL | O(F) | Scans for the first ready host. See the follow-ups for O(log H). |
| Enqueue | O(1) FIFO, O(F) with scores | Stable sorted insert. A heap would be O(log F) but isn't stable without a sequence number. |
| Process a page | O(L) | Plus the fetch itself. |
| Space | O(seen) | The seen set grows with every URL discovered, which is the real limit at scale. |

## Common mistakes

1. **Marking URLs as seen when fetched instead of when queued**, so popular pages are queued hundreds of times.
2. **Not normalising URLs.** `https://A.com`, `https://a.com/` and `https://a.com/#top` are the same page. Without normalisation you fetch it three times.
3. **Stopping as soon as the queue is empty** while fetches are still running. The crawl ends early and misses everything those pages link to.
4. **An `await` between picking a URL and reserving it.** Two workers then fetch the same URL, or hit the same host at once.
5. **Head-of-line blocking:** waiting for the URL at the head when its host is cooling down, while URLs for other hosts could go now. Throughput falls to one host's rate.
6. **A busy loop or fixed polling interval** while waiting. It either freezes the event loop or makes tests slow and flaky.
7. **Fetching robots.txt for every URL**, or not sharing one in-flight request between workers.
8. **Letting one failed fetch reject the whole crawl.** Catch per page and record the failure.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| `normalizeUrl` cases | Case, fragments, relative URLs and unsupported schemes. |
| BFS, no duplicates, `maxDepth` | Core frontier behaviour and the depth cut-off. `/c` is linked twice but fetched once. |
| relative links and junk | Real pages contain `mailto:`, broken URLs and fragments. |
| failed pages | 404s and thrown errors are recorded, their links ignored, and the crawl continues. |
| `maxPages`, `maxDepth: 0` | Budget limits. |
| invalid options | Input validation with `RangeError`. |
| concurrency cap is reached and respected | The pool runs exactly N in parallel, not fewer and not more. |
| default concurrency | Sequential by default. |
| skips ahead to another host | No head-of-line blocking, and `sleep` is called with the exact wait. |
| same-host spacing | Start times are exactly `delay` apart with a fake clock. |
| spacing with several workers | Politeness holds even with concurrent workers. |
| robots | Blocked paths are never fetched, the loader runs once per host, and empty prefixes are ignored. |
| failing robots loader | Fails open (allow), which is the common real-world choice. |
| priority with FIFO ties | Scored frontier and stable order. |
| checkpoint and resume | JSON round trip, and the same fetches in the same order as an uninterrupted crawl. |
| finished checkpoint | Empty frontier, full seen set. |

## How to test

```bash
cd practice/sde
npm test -- 100
npx vitest 100                  # watch mode
npx vitest run 100 -t "L2"      # one level
npm run test:solution -- 100
```

## Follow-up questions to expect

- **"Picking the next URL is O(F). Make it faster."** Keep a FIFO queue **per host**, plus a min-heap of hosts keyed by `nextAllowed`. Pop the earliest-ready host, take the head of its queue, and push the host back with its new time. That's the design in the Mercator crawler paper, used in many production crawlers (front queues for priority, back queues per host).
- **"Distribute it across 100 machines."** Partition URLs by **hash of host**, so all of one host's URLs live on one machine and politeness stays local. Machines forward discovered links to the owner of each host through a queue such as Kafka. The frontier lives in durable storage, not memory.
- **"The seen set has 10 billion URLs."** Store a 64-bit fingerprint of each normalised URL instead of the string, in a disk-backed key-value store such as RocksDB, with a **Bloom filter** in front to answer "definitely new" cheaply. A false positive just means skipping a page you'd never fetched, which is usually acceptable.
- **"Pages change. How do you re-crawl?"** Track how often each page changed in the past and schedule the next visit based on that. Use conditional requests (`If-Modified-Since`, `ETag`) so unchanged pages cost a 304 and no body.
- **"How do you avoid crawler traps?"** Calendars with infinite "next month" links and session IDs in URLs can generate endless unique URLs. Limit depth and pages per host, strip known tracking parameters during normalisation, and detect near-duplicate content with SimHash.
- **"What about `Crawl-delay` and 429 responses?"** Use the robots `Crawl-delay` as that host's politeness delay. On 429 or 503, back off that host exponentially (honour `Retry-After`) and re-queue the URL rather than marking it failed.
