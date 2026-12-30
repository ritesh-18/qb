# 11 · Web crawler

**Asked at:** Google, Microsoft, Amazon, Atlassian, Uber, startups building search or AI data pipelines · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

A web crawler starts from some seed URLs, downloads pages, extracts links, and keeps going. The loop is simple. Running it for billions of pages without getting banned, stuck or overwhelmed is not. The interviewer wants to see that you:

- Design the **URL frontier** (the queue of URLs to fetch) so it respects **politeness** (don't hammer one website) and **priority** (fetch important pages first).
- Handle **deduplication** of URLs and of page content at huge scale, using hash sets, Bloom filters and content fingerprints.
- Think about **distributed coordination**: many crawler machines, each owning a slice of hosts.
- Handle the ugly web: robots.txt, redirects, spider traps (infinite calendars), slow servers, huge files, duplicate mirrors.
- Plan **re-crawling** (freshness): news sites change every few minutes, a 2012 blog post never changes.

This question is popular again because AI companies crawl the web for training and retrieval data. Mention that the same design applies.

## 1. Clarify requirements

### Questions to ask

- What is the purpose? Search engine indexing, archiving, or collecting training data? (Assume a general-purpose crawler feeding a search index.)
- How many pages, and over what time? (Say 1 billion pages per month on the first full crawl, then continuous re-crawl.)
- Only HTML, or also PDFs, images, videos? (HTML and PDFs; skip media.)
- Do we need to run JavaScript to render single-page apps? (Mostly no; a small headless browser pool for important JS-heavy sites as a follow-up.)
- Must we obey robots.txt? (Yes, always.)
- Do we store raw pages or only extracted text? (Store raw compressed HTML so downstream teams can re-parse.)

### Functional requirements

1. Given seed URLs, discover and download pages by following links.
2. Obey robots.txt and per-site crawl delays.
3. Avoid downloading the same URL twice in a crawl cycle, and detect duplicate content across URLs.
4. Store downloaded content and metadata for the indexing pipeline.
5. Re-crawl pages based on how often they change and how important they are.

### Non-functional requirements

| Property | Target |
|---|---|
| Throughput | About 1 billion pages per month (see estimates) |
| Politeness | At most 1 request per second per host by default, or the robots.txt crawl delay |
| Scalability | Add machines to go faster, roughly linearly |
| Robustness | Survive bad HTML, slow servers, traps, machine failures |
| Extensibility | Easy to add new content types or processing steps |

### Out of scope

The indexing and ranking of search results, logging into sites, crawling the deep web behind forms.

## 2. Back-of-the-envelope estimates

All numbers are **assumptions**.

**Throughput**

- 1 billion pages per month.
- Seconds per month ≈ 30 × 86,400 ≈ 2.6 million.
- Pages per second: 10⁹ / 2.6 × 10⁶ ≈ **400 pages per second** average. Plan for peaks of about 1,000 per second.

**Bandwidth**

- Average HTML page size: 100 KB uncompressed (many are smaller; some are much bigger).
- 400 × 100 KB = 40 MB/s ≈ 320 Mbit/s inbound. With peaks and PDFs, provision about 1 Gbit/s. That is a modest amount for a data centre.

**Storage**

- 10⁹ × 100 KB = 100 TB raw per month. HTML compresses about 5x to 10x, so about **10 to 20 TB per month** compressed. Keep a few months of versions: a few hundred TB in object storage. Fine.

**URL frontier and seen set**

- Each page has around 50 outgoing links, so we discover far more URLs than we fetch: potentially 10 to 50 billion unique URLs known.
- Storing each URL as a 64-bit fingerprint: 10¹⁰ × 8 bytes = 80 GB for the seen set. Too much for one machine's RAM, fine when sharded across 20 machines, or with a Bloom filter.
- A Bloom filter at 1% false positive rate needs about 9.6 bits per element: 10¹⁰ × 1.2 bytes ≈ 12 GB. Very manageable.

**Machines**

- One crawler worker with async I/O can keep thousands of connections open. Throughput per worker is limited by politeness and DNS, not CPU. Assume 50 to 100 pages per second per machine. So **10 to 20 fetcher machines**, plus parser and storage machines.

**DNS**

- 400 lookups per second if uncached. Public resolvers will rate-limit us. We need our own caching resolver.

## 3. API design

A crawler is mostly a back-end pipeline, so the "API" is internal. Still, show the interfaces.

**Control API (for operators)**

```http
POST /v1/crawls
{ "name": "india-news-dec", "seeds": ["https://example.in/"], "max_depth": 6, "allowed_domains": ["*.in"], "max_pages": 50000000 }
→ 201 { "crawl_id": "cr_42", "status": "RUNNING" }

GET /v1/crawls/cr_42/stats
→ 200 { "fetched": 1203440, "errors": 3021, "queued": 98000123, "pages_per_sec": 412 }

POST /v1/crawls/cr_42/pause
```

**Internal messages between components**

```json
// URL task in the frontier
{ "url": "https://example.in/news/123", "host": "example.in", "priority": 0.82,
  "depth": 3, "discovered_from": "https://example.in/", "not_before": 1734950000 }

// Fetch result event
{ "url": "https://example.in/news/123", "final_url": "https://www.example.in/news/123",
  "status": 200, "content_type": "text/html", "fetched_at": 1734950012,
  "blob_key": "s3://crawl/2026/12/23/ab/cd/abcd1234.html.gz",
  "content_hash": "simhash:9f3a...", "out_links": 57 }
```

## 4. Data model

| Data | Store | Why |
|---|---|---|
| Raw pages | Object storage (S3, GCS, HDFS), gzipped, batched into large files (WARC format) | Cheap, huge, append-only |
| URL metadata | Wide-column store (Bigtable, HBase, Cassandra), key = reversed host + path (`in.example.www/news/123`) | Billions of rows, sorted by host, fast lookups by URL |
| Seen URL set | Sharded in-memory hash sets or Bloom filters (Redis or RocksDB on each frontier shard) | Constant-time "have I seen this?" |
| Content fingerprints | Same KV store, keyed by SimHash buckets | Near-duplicate detection |
| Robots.txt cache | In-memory LRU per fetcher plus a shared KV, TTL 24 hours | Must check before every fetch |
| DNS cache | Local resolver cache, TTL respected (min 5 minutes) | Avoid repeated DNS lookups |

**URL metadata row**

```text
row key:  in.example.www/news/123        -- reversed host keeps a site's pages together
columns:
  last_fetched_at, last_status, last_modified, etag,
  content_hash, change_count, fetch_count,
  page_rank_estimate, next_fetch_at, depth
```

Reversing the host name keeps all pages of `example.in` (and its subdomains) close together on disk, which helps scans like "all pages of this site".

## 5. High-level architecture

```mermaid
flowchart LR
  SEEDS[Seed URLs] --> FR

  subgraph Frontier
    FR[URL frontier service<br/>priority + politeness queues]
  end

  FR --> F1[Fetcher pool<br/>async HTTP]
  F1 --> DNS[(Caching DNS resolver)]
  F1 --> ROB[(robots.txt cache)]
  F1 -->|raw page| BLOB[(Object storage<br/>WARC files)]
  F1 -->|fetch event| K[(Kafka: fetched-pages)]

  K --> P[Parser workers<br/>extract links, text]
  P --> CD[Content dedup<br/>SimHash]
  P --> LF[URL filter + normaliser]
  LF --> US{Seen before?<br/>Bloom filter / set}
  US -- new --> FR
  US -- seen --> DROP[Drop]

  P --> META[(URL metadata store<br/>Bigtable/HBase)]
  CD --> META
  META --> RS[Re-crawl scheduler]
  RS --> FR

  K --> IDX[Indexing pipeline<br/>downstream]
```

### Main loop

1. The **frontier** hands a fetcher the next URL that is allowed to be fetched now (respecting per-host delay).
2. The **fetcher** resolves DNS from cache, checks robots.txt from cache, downloads the page with timeouts and a size cap, stores the raw bytes in object storage, and publishes a fetch event.
3. **Parsers** read events, extract text and links, compute a content fingerprint, and write metadata.
4. Each extracted link is **normalised** (lowercase host, remove fragments `#...`, sort query parameters, strip tracking parameters like `utm_source`), **filtered** (allowed domains, file types, max depth, trap rules), and checked against the **seen set**. New URLs go into the frontier with a priority.
5. The **re-crawl scheduler** looks at metadata and enqueues pages that are due for a refresh.

## 6. Deep dives

### Deep dive 1: The URL frontier: priority and politeness

This is the core of the question. A single FIFO queue fails in two ways:

- **Impoliteness.** Pages link mostly to their own site. A FIFO queue fills with 10,000 URLs from the same host in a row, and 100 fetchers hit that host at once. You will be blocked, and you may knock a small site offline.
- **No priority.** The homepage of a major news site should be fetched before page 900 of a forum thread.

The classic design (from the Mercator crawler) uses two layers of queues:

```text
          incoming URLs
               │
        ┌──────▼───────┐
        │ Prioritiser  │  assigns priority 1..F
        └──────┬───────┘
   ┌───────┬───┴────┬───────┐
   ▼       ▼        ▼       ▼
 [F1]    [F2]     [F3] … [FF]     front queues (by priority)
   └───────┴───┬────┴───────┘
        ┌──────▼───────┐
        │ Biased picker│  takes more often from high-priority queues
        └──────┬───────┘
   ┌───────┬───┴────┬───────┐
   ▼       ▼        ▼       ▼
 [B1]    [B2]     [B3] … [BB]     back queues: ONE HOST per queue
   └───────┴───┬────┴───────┘
        ┌──────▼───────┐
        │  Min-heap of │  key = earliest time each host may be hit again
        │  (next_time, │
        │   queue_id)  │
        └──────┬───────┘
               ▼
            fetchers
```

How it works:

1. **Front queues** order by priority. Priority comes from signals like estimated PageRank, domain authority, depth, and how often the page changes.
2. A router moves URLs from front queues to **back queues**, where each back queue holds URLs for exactly one host. A table maps `host → back queue`.
3. A **min-heap** holds, for each back queue, the earliest time that host may be contacted again.
4. A fetcher pops the heap top, waits until its time if needed, takes one URL from that host's queue, fetches it, then pushes the host back into the heap with `next_time = now + delay`. The delay is the robots.txt `Crawl-delay`, or a default such as 1 second, or a multiple (say 10x) of the last response time so slow servers get more breathing room.

Keep the number of back queues around 3x the number of fetcher threads so fetchers are always busy.

**Distributing the frontier.** Partition by **host** using consistent hashing: `hash(host) mod N` decides which frontier node owns that host. Then all politeness state for a host lives on one node, and no cross-node coordination is needed. Links discovered by a parser on any machine are sent to the frontier node that owns the link's host.

**Storage.** The frontier can hold billions of URLs, more than RAM. Keep the head of each queue in memory and spill the rest to disk (RocksDB or plain append-only files per queue), loading in batches.

### Deep dive 2: Deduplication of URLs and content

**URL dedup.** Different strings can point to the same page:
`HTTP://Example.in/a?b=2&a=1#top` and `http://example.in/a?a=1&b=2`.

Normalise first, then hash (64-bit fingerprint) and check the seen set:

| Option | Memory for 10¹⁰ URLs | False positives | Notes |
|---|---|---|---|
| Hash set of 64-bit fingerprints | 80 GB, shard across nodes | Practically none | Exact; needs sharding |
| Bloom filter (1% FP) | About 12 GB | 1% of new URLs wrongly skipped | Can't delete; skipping 1% is usually acceptable |
| RocksDB on disk with in-memory Bloom in front | Disk-heavy, RAM-light | None | Good when the set is huge |

I would shard the seen set by host along with the frontier (the same node owns both), use an in-memory Bloom filter as a fast "definitely not seen" check, and confirm "maybe seen" against an exact on-disk set.

**Content dedup.** Mirrors, printer-friendly versions and session-ID URLs give the same content under different URLs. Early crawl studies found that a large share of the web is duplicate or near-duplicate, so this matters as much as URL dedup.

- **Exact duplicates:** hash the normalised body text (SHA-256 or a 64-bit hash). Same hash → same content.
- **Near duplicates:** pages that differ only in an ad or a timestamp. Use **SimHash**: a 64-bit fingerprint where similar documents have fingerprints differing in only a few bits. Two pages are near-duplicates if the Hamming distance is 3 or less. To search efficiently, split the 64 bits into 4 blocks of 16 and index by each block; any match within distance 3 must share at least one block exactly.

If a page is a duplicate, store a pointer to the original, don't extract its links again (they're the same links), and lower the crawl priority of that URL pattern.

### Deep dive 3: Spider traps and robustness

The web contains infinite URL spaces, some by accident:

- Calendars: `/events?month=2026-12` links to next month, forever.
- Session IDs in URLs: every visit creates new URLs.
- Relative link bugs: `/a/b/a/b/a/b/...`.
- Faceted search: `?color=red&size=m&sort=price&page=37`, with millions of combinations.

Defences:

- **Max URL length** (say 2,048 characters) and **max path depth**.
- **Max pages per host per crawl cycle**, tuned by host importance (a big news site gets a large budget, a random blog a small one).
- **Repeated path segment detection** (`/a/b/a/b`).
- **Query parameter rules**: strip known tracking and session parameters; limit the number of distinct values seen for a parameter on a host.
- **Content dedup**: if new URLs on a host keep producing the same SimHash, stop following that pattern.

Fetcher robustness:

- Connect timeout 5 s, total timeout 30 s, max body 10 MB, follow at most 5 redirects.
- Use async I/O (event loop or Go-style lightweight threads) to keep thousands of slow connections open per machine.
- Respect HTTP 429 and 503 with `Retry-After`; back off exponentially per host.
- Parsers must tolerate broken HTML. Run parsing in separate worker processes so a pathological page can't crash the fetcher.

### Deep dive 4: Freshness: when to re-crawl

Not all pages change at the same rate. Track, per URL, how many times we fetched it and how many times the content hash changed. Estimate a change rate, and schedule:

```text
next_fetch_at = last_fetched_at + clamp( k / estimated_change_rate , 1 hour, 90 days )
```

Then adjust by importance: high-PageRank pages get shorter intervals.

Save bandwidth with **conditional requests**: send `If-Modified-Since` and `If-None-Match` (ETag). If the server replies `304 Not Modified`, we skip download and parsing. Use sitemaps (`sitemap.xml` with `lastmod`) and RSS feeds to discover fresh URLs cheaply on news sites.

The re-crawl scheduler scans the metadata store (by `next_fetch_at`, using a secondary index or periodic batch scan) and feeds due URLs into the frontier at the right priority.

## 7. Scaling and bottlenecks

- **DNS** is a common hidden bottleneck. Run a local caching resolver on each fetcher (or a shared fleet), prefetch DNS for URLs about to be fetched, and respect TTLs with a minimum floor.
- **Politeness limits throughput per host**, so throughput comes from **many hosts in parallel**. With 1 request per second per host, reaching 1,000 pages per second needs at least 1,000 different hosts active at once, and in practice many more.
- **Frontier partitioning by host** removes coordination. Rebalancing on node add or remove uses consistent hashing so only a fraction of hosts move.
- **Hot hosts.** Very large sites (Wikipedia, big news portals) produce a huge number of URLs. Their back queue grows big; give them larger budgets but the same politeness. Some large sites publish data dumps, which are better than crawling.
- **Parsers scale independently** from fetchers because Kafka sits between them.
- **Storage writes**: batch many pages into large WARC files (say 1 GB) before writing to object storage; small files are slow and expensive.
- **Geography**: put fetchers in several regions to be closer to sites (lower latency means fewer open connections needed).

## 8. Reliability and failure handling

| Failure | Handling |
|---|---|
| Fetcher machine crashes | URLs it took are "leased" with a timeout. If not acknowledged in, say, 10 minutes, the frontier gives them to another fetcher. At-least-once fetching; duplicates are harmless |
| Frontier node crashes | Its queues are persisted on disk and replicated (or rebuilt from the metadata store). Another node takes over its host range |
| Site returns 5xx repeatedly | Exponential backoff per host, then pause host for hours |
| Site blocks us (403, CAPTCHAs) | Lower rate, check robots.txt, mark host as blocked, alert. Never try to evade blocks |
| Kafka backlog | Fetchers continue (writes are cheap); parsers catch up; if backlog grows, frontier slows down issuing |
| Bad parser release | Raw pages are in object storage, so we can re-parse after fixing |
| Disk full on a frontier node | Drop lowest-priority URLs first; they'll be rediscovered later |

Checkpoint the frontier and seen set periodically so a full restart doesn't mean starting the crawl again.

## 9. Trade-offs and alternatives

| Decision | Chosen | Alternative | Reason |
|---|---|---|---|
| Traversal | Priority-based (roughly BFS weighted by importance) | Pure DFS | DFS gets stuck deep in one site; BFS spreads out, priority improves quality |
| Frontier partition | By host | By URL hash | Host partitioning keeps politeness local, no coordination |
| URL seen set | Bloom filter + exact store | Exact set only | Bloom saves RAM; exact store fixes false positives |
| Near-dup detection | SimHash | MinHash, exact hash only | SimHash is compact (64 bits) and fast; MinHash better for set similarity |
| Fetching | Async I/O, plain HTTP | Headless browser for everything | Headless is 10x to 100x more expensive; use only for important JS-only sites |
| Raw storage | WARC in object storage | Store parsed text only | Raw lets us re-parse when parsers improve |
| Coordination | Each node owns host ranges | Central queue (Redis) | Central queue becomes the bottleneck at billions of URLs |

## 10. Follow-up questions

**Q1. How do you handle robots.txt?**
Fetch `/robots.txt` once per host, cache for 24 hours, and check every URL against it before fetching. Respect `Disallow`, `Allow` and `Crawl-delay` for our user agent. If robots.txt returns 5xx, be conservative and pause the host; if it returns 404, treat everything as allowed. Identify the crawler honestly in the User-Agent with a contact URL.

**Q2. How do you crawl JavaScript-heavy single-page apps?**
Detect pages whose HTML has little text but lots of script. Send them to a separate rendering queue served by a headless Chrome pool. Rendering is expensive, so limit it to high-priority hosts and cache rendered results.

**Q3. How do you prioritise URLs before you've crawled them?**
Use signals available at discovery: the importance of the linking page, the number of in-links seen so far, the domain's authority, URL depth (fewer slashes is usually more important), and whether it appears in a sitemap.

**Q4. What if the same content lives on `http` and `https`, or `www` and non-`www`?**
URL normalisation rules plus `rel="canonical"` tags plus content hashing. Keep one canonical URL and record the others as aliases.

**Q5. How do you make the crawl restartable without refetching everything?**
The seen set and metadata store persist. On restart, the frontier is rebuilt from URLs in metadata whose `next_fetch_at` is due plus persisted queue files. Fetches are idempotent.

**Q6. How would you limit the crawl to Indian news sites only?**
Scope rules in the URL filter: allowed domains (`.in`, a curated list of news hosts), language detection on content, and a lower priority for links that leave the scope. Seed with known sitemaps and RSS feeds.

**Q7. How is this different for collecting AI training data?**
Much the same pipeline, with extra steps after parsing: boilerplate removal, language identification, quality filtering, removal of personal data, licence and opt-out checks (robots.txt and AI-specific opt-out signals), and heavy near-duplicate removal, because duplicates harm training.

**Q8. How many fetcher machines for 10x the throughput?**
Throughput scales with fetchers as long as there are enough distinct hosts and DNS capacity. 10x pages per second means about 10x fetchers, 10x parser capacity and bandwidth, a bigger frontier, and more concurrent hosts. Recompute bandwidth: 4 GB/s peak would need several data-centre uplinks.

## 11. Common mistakes

- One global FIFO queue with no politeness. This is the most common failure in this question.
- Forgetting robots.txt.
- Using a central Redis set for "seen URLs" with no sizing; it won't fit at billions.
- No URL normalisation, so the same page is crawled 10 times.
- Ignoring spider traps.
- Fetching and parsing in the same process with no queue between them, so slow parsing slows down fetching.
- No plan for re-crawl; treating the crawl as one-off.
- Forgetting DNS as a bottleneck.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0–5 | Clarify purpose, scale, content types, robots.txt, JS rendering, re-crawl. |
| 5–10 | Estimates: pages per second, bandwidth, storage, size of the seen set. |
| 10–13 | Internal interfaces: URL task, fetch result event, control API. |
| 13–18 | Data model: object storage for raw, Bigtable-style URL metadata with reversed host keys, seen set. |
| 18–25 | Architecture diagram and the main loop. |
| 25–38 | Deep dives: frontier with politeness (always), then dedup, then traps or freshness depending on interest. |
| 38–45 | Scaling (DNS, host partitioning), failures (leases, checkpoints), trade-offs, follow-ups. |

## Practise it

1. Draw the front queue / back queue / min-heap frontier from memory and explain it in 2 minutes.
2. Implement a toy polite scheduler in TypeScript: a map of host → queue, a min-heap keyed by next allowed time, and a `next()` function. Test that no host is called twice within its delay.
3. Write a URL normaliser and test it with 10 tricky URLs (case, ports, fragments, query order, trailing slashes, `utm_` parameters).
4. Compute Bloom filter size for 5 billion URLs at 0.1% false positive rate (bits per element ≈ −ln(p) / (ln 2)²).
5. Ask a friend to interrupt at minute 20 with "the crawler is getting blocked by a lot of sites, why?" and practise diagnosing politeness, user-agent and retry behaviour.
