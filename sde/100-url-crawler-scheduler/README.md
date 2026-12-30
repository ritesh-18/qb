# 100 · Web Crawler Frontier

**Topic:** BFS, scheduling, concurrency, rate limiting · **Asked at:** Google, Amazon, Microsoft, Atlassian, and almost every "design a web crawler" system design round

Build the scheduling core of a web crawler: the **frontier** (the queue of URLs still to fetch) and the loop that decides what to fetch next. Fetching is done by a function you're given, so there's no real network. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 100                  # your code
npm run test:solution -- 100     # the reference solution
```

---

## L1 · BFS frontier with dedupe and max depth

```ts
const fetch = async (url: string) => ({ status: 200, links: ['/about', '/blog#latest'] });
const crawler = new Crawler({ fetch, maxDepth: 2 });
const result = await crawler.crawl(['https://example.com']);
// result.visited: ['https://example.com/', 'https://example.com/about', 'https://example.com/blog', ...]
// result.depthOf['https://example.com/about'] === 1
```

- `normalizeUrl(url, base?)` resolves `url` against `base` with the `URL` class, removes the `#fragment`, and returns `href`. It returns `null` if the URL is invalid or its protocol isn't `http:` or `https:`. (The `URL` class already lowercases the scheme and host and adds `/` for an empty path.)
- `new Crawler({ fetch, maxDepth, maxPages? })`. `fetch(url)` returns `Promise<{ status, links }>`.
  - Throw a `RangeError` if `maxDepth` isn't an integer of at least 0, or `maxPages` is less than 1.
- `crawl(seeds)` returns `Promise<{ visited, failed, blocked, depthOf }>`.
  - Seeds are normalised and have depth 0. Links on a page at depth `d` have depth `d + 1`. Links are resolved relative to the page's URL.
  - **Breadth-first**: a FIFO queue. **Never fetch the same normalised URL twice**, and never queue it twice either.
  - Don't queue a link whose depth would be more than `maxDepth`.
  - A fetch with `status >= 400`, or one that throws, is **failed**: it goes in `failed` and its links are ignored. The crawl continues.
  - `visited` and `failed` list URLs in the order their fetches started. `depthOf` maps every fetched URL (visited or failed) to its depth. `blocked` stays `[]` until L3.
  - `maxPages` limits how many fetches this crawler starts. When it's reached, stop starting new ones, let running ones finish, and return. Remaining URLs **stay in the frontier** (needed for L3).

## L2 · Concurrency and politeness per host

New options: `concurrency` (default 1), `politenessDelayMs` (default 0), `now` (default `Date.now`) and `sleep` (default `setTimeout`). The tests pass a fake `now` and a `sleep` that just moves the fake clock forward.

- Never have more than `concurrency` fetches running at once. Throw a `RangeError` if it isn't an integer of at least 1.
- Two fetches to the same **host** (`new URL(url).host`) must **start** at least `politenessDelayMs` apart. Reserve the host at the moment you start a fetch.
- When choosing the next URL, take the **first URL in frontier order whose host is ready**. Don't make other hosts wait behind a busy one.
- If URLs are queued but no host is ready, call `sleep(ms)` for exactly the time until the earliest host becomes ready, then choose again.
- If nothing is queued but fetches are still running (they may add links), wait for one to finish. Don't spin and don't sleep.
- The crawl finishes when the frontier is empty and nothing is running.

```ts
// delay 100, one worker, seeds a.com/1, a.com/2, b.com/1
// starts:  a.com/1 at t=0,  b.com/1 at t=0,  a.com/2 at t=100
```

## L3 · Robots rules, priority, checkpoint and resume

- `robots?: (host) => Promise<string[]>` returns disallowed **path prefixes** for a host (ignore empty strings).
  - Load it **once per host**, the first time a URL on that host is about to be fetched, and cache it.
  - A URL whose `pathname` starts with any prefix is never fetched. Add it to `blocked`, in the order it was found. Blocked URLs don't count towards `maxPages` or politeness.
  - If the loader rejects, treat the host as having no rules.
- `score?: (url, depth) => number`. When given, the frontier is a priority queue: **higher score first**, FIFO among equal scores. "First ready URL" in L2 now means first in this order.
- `checkpoint()` returns a plain JSON-safe `CrawlState`: `{ frontier: { url, depth }[], seen, visited, failed, blocked, depthOf }`. `seen` is every URL ever queued.
- `resume(state)` loads a state into a **new** crawler and continues the crawl, returning the combined result. Nothing that was already fetched or queued is fetched again, and a crawl stopped by `maxPages` and then resumed fetches exactly the same URLs in the same order as one uninterrupted crawl.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
