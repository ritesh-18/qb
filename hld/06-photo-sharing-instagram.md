# 06 · Photo sharing (Instagram)

**Asked at:** Meta, Amazon, Google, Snap, Sharechat, Moj, Flipkart · **Level:** SDE-2 · **Time:** 45 to 60 minutes

---

## What the interviewer is looking for

Instagram overlaps with the news feed (file 05), so interviewers usually push you toward the parts that are different:

- **Media pipeline**: uploading large files reliably from mobile networks, processing them into several sizes, and serving them fast through a CDN.
- **Storage maths**: photos add up to petabytes quickly. Can you estimate and plan storage tiers?
- **Metadata vs blob separation**: never put images in the database.
- **Feed generation** (briefly, reusing the hybrid approach) and the profile grid.
- **Likes, comments and counters** at high volume.
- **Cost awareness**: CDN bandwidth and storage are the main bills.

A story to anchor it: a user in a small town in Bihar on a patchy 4G connection uploads a 6 MB photo from a wedding. The upload fails at 80%. If your design restarts from zero, they try twice and give up. If it uses resumable chunked upload with client-side compression, it finishes on the second attempt using about 1 MB of data. Designs for India must work on bad networks.

---

## 1. Clarify requirements

### Questions to ask

1. Photos only, or videos and Reels too? (Assume photos, with short video as a follow-up.)
2. Core features: upload, follow, home feed, profile, likes, comments? Stories? Explore?
3. Scale: DAU, uploads per day, average photo size?
4. Do we keep original photos forever?
5. Any latency target for "upload to visible in followers' feeds"?
6. Private accounts?
7. Content moderation in scope?

### Functional requirements (agreed)

- Upload a photo (up to 10 in a carousel) with a caption, hashtags and location.
- Follow other users; private accounts need approval.
- Home feed of posts from followed accounts.
- Profile page showing a grid of a user's posts.
- Like and comment on posts.
- View a single post with comments.

### Non-functional requirements

- **Scale**: 50 crore (500 million) DAU (assumption).
- **Latency**: feed load under 300 ms server-side; images appear quickly (thumbnails first).
- **Upload reliability**: resumable over mobile networks.
- **Durability**: photos must never be lost (11 nines of durability, as offered by major object stores, is the norm).
- **Availability**: 99.95%+ for viewing. Upload can degrade (queue and retry) more gracefully.
- **Consistency**: eventual for feeds, likes and counts. Read-your-writes for your own posts.

### Out of scope

- Stories, Reels, direct messages, Explore recommendations, ads, search. Mention how they'd fit, but don't design.

---

## 2. Back-of-the-envelope estimates

Assumptions:

- 50 crore DAU.
- 2% of DAU upload 1 post per day → 1 crore posts per day. Average 1.5 photos per post → 1.5 crore photos per day.
- Original photo after client-side compression: 1.5 MB average.
- We generate 4 variants: thumbnail (150 px, about 15 KB), small (320 px, about 40 KB), medium (640 px, about 120 KB), large (1080 px, about 300 KB). Total variants ≈ 475 KB.
- Each DAU views 100 photos a day across feed, profiles and explore.

**Uploads**

- 1.5 crore photos ÷ 86,400 ≈ **175 photo uploads per second** average, about 500 to 1,000 at peak (festival evenings, New Year).
- Upload bandwidth: 175 × 1.5 MB ≈ 260 MB/s average.

**Storage per day**

- Originals: 1.5 crore × 1.5 MB = 22.5 TB.
- Variants: 1.5 crore × 475 KB ≈ 7 TB.
- Total ≈ **30 TB per day**, about **11 PB per year** before replication. Object stores handle replication internally (and their durability numbers include it), but costs grow with it.

**Views**

- 50 crore × 100 = 5,000 crore (50 billion) image views per day.
- 50 billion ÷ 86,400 ≈ **5.8 lakh image requests per second** average, peak around 15 to 20 lakh.
- Bandwidth: if the average served variant is 100 KB, 5.8 lakh × 100 KB ≈ 58 GB/s ≈ 460 Gbps average. This must come from a CDN; no origin cluster should serve this directly.

**Metadata**

- Post row about 1 KB → 1 crore × 1 KB = 10 GB per day, about 3.6 TB per year.
- Likes: say 50 crore users × 20 likes per day = 1,000 crore (10 billion) likes per day ≈ 1.15 lakh likes per second. Each like row ~30 bytes → 300 GB per day.

**What the numbers tell us**

- Storage is petabyte-scale → object storage with lifecycle tiers.
- Image reads are enormous → CDN is mandatory; aim for a 95%+ CDN hit rate.
- Like writes are high → a write-optimised store and async counters.
- Upload rate is modest → processing pipeline can be a queue of workers.

---

## 3. API design

### Step 1: start upload (get a pre-signed URL)

```
POST /v1/uploads
{ "content_type": "image/jpeg", "size_bytes": 1480000, "sha256": "9f2c..." }

201 Created
{
  "upload_id": "upl_7Q2",
  "upload_url": "https://media-upload.example.com/upl_7Q2?sig=...",
  "chunk_size": 262144,
  "expires_at": "..."
}
```

The client uploads directly to object storage (or an upload edge service) in chunks. A resumable protocol (like tus, or multipart upload in S3) lets it continue from the last chunk after a network drop.

### Step 2: create the post

```
POST /v1/posts
Idempotency-Key: 1d9e...
{
  "upload_ids": ["upl_7Q2", "upl_7Q3"],
  "caption": "Sangeet night #wedding",
  "location_id": "loc_patna",
  "tagged_user_ids": ["u_88"]
}

202 Accepted
{ "post_id": "p_01JFH...", "status": "processing" }
```

`202` because image variants may still be processing. The app shows the post locally right away using the local image.

### Read endpoints

```
GET /v1/feed?cursor=...&limit=12
GET /v1/users/{id}/posts?cursor=...&limit=24      (profile grid, thumbnails)
GET /v1/posts/{id}                                 (single post)
GET /v1/posts/{id}/comments?cursor=...
```

Post response includes image URLs per size, so the client picks one based on screen size and network:

```json
{
  "post_id": "p_01JFH...",
  "author": { "id": "u_1", "username": "riya.k", "avatar_url": "..." },
  "media": [{
    "media_id": "m_9",
    "width": 1080, "height": 1350,
    "blurhash": "LEHV6nWB2yk8pyo0adR*.7kCMdnj",
    "urls": { "150": "https://cdn.../m_9_150.webp", "640": "...", "1080": "..." }
  }],
  "caption": "...", "like_count": 312, "comment_count": 14, "liked_by_me": true
}
```

`blurhash` is a tiny string that the app turns into a blurred placeholder, so the screen doesn't show grey boxes while images load.

### Write endpoints

```
POST   /v1/posts/{id}/likes
DELETE /v1/posts/{id}/likes
POST   /v1/posts/{id}/comments  { "text": "Beautiful shot" }
POST   /v1/users/{id}/follow
```

---

## 4. Data model

### Users (Postgres, sharded by `user_id`)

`users(user_id PK, username UNIQUE, name, bio, avatar_media_id, is_private, follower_count, following_count, created_at)`

### Posts (Postgres sharded by `author_id`, or Cassandra)

`posts(post_id PK, author_id, caption, location_id, status [processing|live|deleted], created_at)`

Index `(author_id, created_at DESC)` for the profile grid.

`post_media(post_id, position, media_id)`.

### Media metadata

`media(media_id PK, owner_id, storage_key_original, variants JSON, width, height, blurhash, status, created_at)`

The actual bytes live in object storage under keys like `orig/2026/12/23/m_9.jpg` and `v/m_9_640.webp`.

### Follow graph

`followers(followee_id, follower_id)` and `following(follower_id, followee_id)`, both directions, partitioned by the first column (wide-column store or sharded SQL). Plus `follow_requests` for private accounts.

### Likes (Cassandra)

`likes_by_post(post_id, user_id, created_at)` partitioned by `post_id` — "who liked this" and "did I like this".
`likes_by_user(user_id, post_id)` — "posts I liked".
Counts in Redis: `like_count:{post_id}`, flushed periodically to `posts`.

### Comments (Cassandra)

`comments(post_id, comment_id, author_id, text, created_at)` partitioned by `post_id`, clustered by `comment_id`.

### Feed cache (Redis sorted sets)

Same as file 05: `feed:{user_id}` → post IDs.

### Why

- SQL for users and posts: relationships, uniqueness (`username`), transactions on profile changes. Instagram has publicly written about running sharded PostgreSQL with IDs that embed the shard number.
- Cassandra for likes and comments: very high write rates, simple access by post.
- Object storage for media: cheap, durable, effectively unlimited.

### ID generation

Use time-sortable 64-bit IDs: 41 bits of milliseconds since a custom epoch, 13 bits of shard ID, 10 bits of a per-shard sequence. Sorting by ID gives creation order, and the shard is visible in the ID itself.

---

## 5. High-level architecture

```mermaid
flowchart LR
    APP[Mobile app] -->|1. request upload URL| API[API gateway]
    APP -->|2. chunked upload| UP[Upload edge / object storage]
    APP -->|3. create post| API
    API --> PS[Post service]
    PS --> PDB[(Posts + media metadata<br/>sharded Postgres)]
    PS --> K[[Kafka: post_created,<br/>media_uploaded]]
    UP --> K
    K --> IMG[Image processing workers<br/>resize, WebP/AVIF, blurhash,<br/>EXIF strip, moderation]
    IMG --> OS[(Object storage<br/>originals + variants)]
    IMG --> PS
    K --> FO[Feed fan-out workers]
    FO --> FC[(Feed cache Redis)]
    APP -->|feed| API --> FS[Feed service]
    FS --> FC
    FS --> PC[(Post / user cache)]
    APP -->|images| CDN[CDN edges in Indian cities]
    CDN --> OS
    API --> LS[Like / comment service] --> CAS[(Cassandra)]
    LS --> CNT[(Redis counters)]
```

### Flow 1: uploading a post

1. App compresses the photo on the device (to about 1.5 MB, max 1080 px or a bit larger for the original).
2. App requests an upload URL; uploads chunks directly to the upload edge. On network failure, it asks "which chunks do you have?" and resumes.
3. Upload completion triggers a `media_uploaded` event.
4. App calls `POST /v1/posts` with the upload IDs. Post service writes the post with status `processing`.
5. Image workers create variants (WebP, and AVIF for newer clients), compute the blurhash, strip location data from EXIF (privacy), and run moderation checks.
6. When all media for the post are ready, status becomes `live` and `post_created` is published.
7. Fan-out workers add the post ID to followers' feeds (hybrid push/pull, as in file 05).

### Flow 2: viewing the feed

1. Feed service returns 12 posts with metadata and CDN URLs.
2. App shows blurhash placeholders, then loads the right-size image from the nearest CDN edge.
3. App prefetches the next few images while the user scrolls.

### Flow 3: liking

1. Like service writes `likes_by_post` and `likes_by_user` (idempotent: the primary key `(post_id, user_id)` means a double tap writes the same row).
2. Increments `like_count:{post_id}` in Redis.
3. Publishes `post_liked` for notifications ("riya.k liked your photo"), batched so the author gets one notification for many likes.

---

## 6. Deep dives

### Deep dive 1: the upload and processing pipeline

Why direct-to-storage uploads: if 1.5 MB files pass through API servers, those servers spend their time copying bytes. Pre-signed URLs let the client talk to storage directly; API servers only handle small JSON.

Why resumable chunks: mobile networks drop. With 256 KB chunks, a failure costs at most one chunk to resend.

Client-side work:

- Compress and resize before upload (saves user data and our bandwidth).
- Compute a hash so the server can detect duplicate uploads (retries) and skip them.

Server-side processing (workers consuming a queue):

| Step | Why |
|---|---|
| Validate the file (real image, size limits) | Security: avoid malicious files |
| Strip EXIF location | Privacy |
| Generate 4 sizes in WebP/AVIF, keep JPEG fallback | Smaller files for each screen |
| Compute blurhash, dominant colour | Better loading experience |
| Moderation (nudity, violence classifiers; hash-matching against known abuse imagery) | Safety and legal obligations |
| Write variants to object storage | |
| Mark media ready | |

Processing is **idempotent**: if a worker crashes, another redoes the job and overwrites the same keys. Failed jobs go to a retry topic, then a dead letter queue with alerts.

**Eager vs lazy variants**: eagerly generating 4 sizes is simple. An alternative is on-the-fly resizing at the CDN edge or an image service (request `?w=640`, generate and cache). Lazy saves storage for rarely-viewed sizes; eager gives predictable latency. A common middle ground: eagerly create the 2 most used sizes, lazily create others.

### Deep dive 2: serving images with a CDN

- Images are immutable: a given URL always returns the same bytes. Use content-based or ID-based URLs and set `Cache-Control: public, max-age=31536000, immutable`. Never edit in place; a changed image gets a new URL.
- CDN edges in major Indian cities (Mumbai, Delhi, Chennai, Bengaluru, Hyderabad, Kolkata) keep latency low. Popular images get served from edge memory.
- **Origin shield**: a middle cache layer between edges and object storage, so a cache miss at 20 edges becomes 1 request to storage.
- **Hit rate**: aim for 95%+. Long-tail old photos will miss; that's fine.
- **Private accounts**: use signed URLs with expiry, so a URL copied out of the app stops working after some time. The CDN validates the signature.
- **Adaptive quality**: the app picks a smaller variant on slow networks (2G/3G) and the larger one on Wi-Fi.

### Deep dive 3: storage tiers and cost

At 11 PB per year, storage cost matters.

- **Hot tier** (standard object storage): variants and originals for the last ~90 days, which get most views.
- **Warm tier** (infrequent-access class): older variants. Still served via CDN on demand, slightly higher retrieval cost.
- **Cold tier** (archive class): originals older than a year. Kept for durability and future re-encoding, rarely accessed.
- **Lifecycle rules** in the object store move data between tiers automatically.
- **Deduplication**: identical images (memes, forwards) can be stored once if we key by content hash, saving storage. Be careful with deletion semantics (reference counting).
- **New formats**: when a better format arrives (AVIF), re-encode popular images from originals in the background. This is one reason to keep originals.

### Deep dive 4: likes and counters at high volume

1.15 lakh likes per second average, with viral posts getting thousands per second.

- Store each like as a row (needed for "did I like this" and "liked by").
- Counter: do not `UPDATE posts SET like_count = like_count + 1` on every like. That row becomes a hot spot with lock contention.
- Use Redis `INCR` (atomic), with **sharded counters** for viral posts (`like_count:{post}:{0..15}`, random shard on write, sum on read).
- Flush counts to the database every few seconds by a background job.
- "Liked by me" for the 12 posts on a feed page: batch check against `likes_by_post` for `(post_id, my_user_id)`, or keep a per-user recent-likes Bloom filter in cache.
- Display approximate numbers ("1.2 lakh likes") for large counts. Exactness doesn't matter there.

---

## 7. Scaling and bottlenecks

| Component | Bottleneck | Fix |
|---|---|---|
| Image delivery | Hundreds of Gbps | CDN + origin shield, immutable URLs, right-sized variants |
| Upload edge | Many concurrent slow uploads | Direct-to-storage; edge upload endpoints close to users |
| Processing | Spikes (New Year photos) | Queue absorbs spikes; autoscale workers; prioritise smallest variant first so posts go live sooner |
| Posts DB | Profile grid reads | Cache recent posts per user; read replicas |
| Feed | Same as file 05 | Hybrid fan-out, feed cache |
| Likes | Hot posts | Sharded counters, Cassandra partitions per post (large posts may need bucketing by time) |
| Comments on viral posts | Huge partitions | Bucket by time; show top comments from a ranked cache |
| Metadata caches | Hot celebrity profiles | Local in-process caching, key replication |

---

## 8. Reliability and failure handling

| Failure | Effect | Handling |
|---|---|---|
| Upload interrupted | Partial file | Resumable chunks; incomplete uploads cleaned up after 24 hours by lifecycle rule |
| Processing worker crash | Post stuck in `processing` | Idempotent job retry; a sweeper finds posts stuck more than 10 minutes and re-enqueues |
| Moderation service down | Can't verify | Queue posts for later checks, or publish with limited reach until checked (policy decision) |
| CDN edge outage | Slower images in that city | CDN routes to other edges; multi-CDN setup for large products |
| Object storage region issue | Origin misses fail | Cross-region replication of objects; CDN still serves cached items |
| Redis counter loss | Counts reset | Rebuild from Cassandra like rows (count by partition) in background |
| Feed service slow | Blank feed | Show cached feed from the device's last session, then refresh |

The app itself is part of reliability: it caches the last feed locally, so opening the app on a train with no signal still shows something.

---

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Trade-off |
|---|---|---|---|
| Upload path | Pre-signed direct upload, chunked | Through API servers | Scales and resumes; slightly more client logic |
| Variants | Eager for common sizes, lazy for others | All eager, all lazy | Balance of storage and latency |
| Format | WebP/AVIF with JPEG fallback | JPEG only | Smaller files; more encoding CPU |
| Image caching | Immutable URLs, long TTL | Short TTL | Maximum CDN hit rate; need new URL on change |
| Metadata DB | Sharded Postgres | Cassandra/DynamoDB | Relational features; manual sharding |
| Likes | Cassandra rows + Redis counters | SQL with row counter | Write scale; eventual counts |
| Storage tiers | Lifecycle hot/warm/cold | All hot | Big savings; slower access for old originals |

---

## 10. Follow-up questions

**Q1. How would you add short videos (Reels)?**
Same upload path, but processing becomes transcoding into multiple bitrates and HLS/DASH segments for adaptive streaming (see file 07). Much higher CPU and storage. Feed ranking changes toward recommendations.

**Q2. How do you handle a user deleting a post?**
Mark deleted in the DB (feeds filter it on read), remove from profile caches, and delete or tombstone media. Purge CDN cache for those URLs; signed URLs expire anyway. Physically delete originals after a grace period (for legal holds and undo).

**Q3. How do you implement the Explore page?**
A recommendation system: candidate generation from embeddings of images and user interests, ranking with engagement predictions, heavy caching. Mention it as a separate system with its own pipeline.

**Q4. How do you search hashtags?**
On post creation, publish hashtags to a search indexer (Elasticsearch) and to a counter for trending tags. `GET /tags/{tag}/posts` returns top and recent posts from the index.

**Q5. How would you detect duplicate or stolen photos?**
Perceptual hashing (pHash): images that look the same have similar hashes even after resizing. Store hashes and check new uploads against an index.

**Q6. What changes for private accounts?**
Feed fan-out only to approved followers; every read of a post checks follow status (cached); media URLs are signed and short-lived.

**Q7. How do you make the upload feel instant?**
Optimistic UI: show the post in the user's profile immediately from the local file, upload in the background with retries, and swap in server URLs when processing finishes.

**Q8. How do you estimate CDN cost?**
Bytes served per month: 58 GB/s × 2.6 million seconds ≈ 150 PB per month (assumption-based). Multiply by the negotiated price per GB. This shows why smaller formats and right-sized variants pay for themselves.

---

## 11. Common mistakes

1. Storing images in the database as blobs.
2. Uploading through API servers with no resume.
3. Serving images from origin without a CDN.
4. Only one image size.
5. Updating a like counter column on every like.
6. Forgetting EXIF location stripping and moderation.
7. No storage maths, or not converting it into a tiering plan.
8. Re-designing the whole news feed instead of reusing the pattern and focusing on media.

---

## 12. How to run the 45 minutes

| Minute | What to do |
|---|---|
| 0 to 5 | Clarify features and scale; agree photos only |
| 5 to 10 | Estimates: uploads/s, storage per day and year, image views/s, bandwidth |
| 10 to 14 | API: upload URL, create post, feed, likes |
| 14 to 18 | Data model; IDs; object storage keys |
| 18 to 25 | Architecture; upload flow and view flow |
| 25 to 32 | Deep dive: upload and processing pipeline |
| 32 to 37 | Deep dive: CDN and storage tiers |
| 37 to 41 | Deep dive: likes and counters; feed reuse (brief) |
| 41 to 45 | Failures, trade-offs, summary |

---

## Practise it

1. Redo the storage estimate with 3 crore photos per day and 2 MB originals. What's the yearly total?
2. Explain pre-signed URLs and resumable uploads to a non-engineer friend in 2 minutes.
3. Draw the processing pipeline with each step and why it exists.
4. Answer out loud: "A cricket player's post gets 50,000 likes per second. What breaks first?"
5. Variation drill: design Google Photos (private backup, search by face and object, no feed). What changes?
