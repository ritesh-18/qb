# 07 · Video upload and streaming (YouTube)

**Asked at:** Google, Amazon (Prime Video), Netflix, Hotstar/JioCinema, Microsoft, Flipkart · **Level:** SDE-2 · **Time:** 45 to 60 minutes

---

## What the interviewer is looking for

Video is the heaviest workload on the internet. The interviewer wants to see that you understand:

- **The upload and transcoding pipeline**: turning one uploaded file into many resolutions and bitrates, split into small segments, using a large fleet of workers.
- **Adaptive bitrate streaming (ABR)**: HLS and DASH, and why the player switches quality as the network changes.
- **CDN-centric delivery**: nearly all bytes should come from edge caches, not your servers.
- **Storage and bandwidth estimates** at a scale where they dominate cost.
- **Metadata, views and search** as smaller supporting services.

A story to anchor it: during a big cricket final, a streaming platform in India has crores of people watching at the same time. Viewers in a small town on a congested mobile network still expect the match to keep playing. If the player drops to 240p for 10 seconds instead of buffering, most people barely notice. If it freezes on a spinner, they notice immediately. That's the whole point of adaptive streaming: **keep playing, adjust quality**. (Live streaming is a follow-up; this design focuses on uploaded video, but the delivery ideas are the same.)

---

## 1. Clarify requirements

### Questions to ask

1. Upload and on-demand playback only, or live streaming too?
2. Maximum video length and file size?
3. Which devices: mobile, web, smart TV? (Affects formats and codecs.)
4. Scale: DAU, uploads per day, watch time per user?
5. Features beyond playback: search, recommendations, comments, likes, subscriptions?
6. How quickly must an uploaded video be watchable?
7. Any DRM (digital rights management) for paid content?

### Functional requirements (agreed)

- Creators upload videos (up to 4 hours, up to 50 GB).
- Videos are processed into multiple resolutions (144p to 1080p, optionally 4K).
- Viewers stream with adaptive quality, seek anywhere, and resume where they left off.
- Video page shows title, description, view count, likes.
- Basic search by title and tags.
- Creators see processing status.

### Non-functional requirements

- **Scale**: 20 crore (200 million) DAU watching (assumption), 5 lakh uploads per day.
- **Playback start time**: under 2 seconds at p90 (time to first frame).
- **Rebuffering**: minimal; quality drops before stalls.
- **Availability**: playback 99.99%. Uploads 99.9%.
- **Durability**: original uploads never lost.
- **Processing time**: a 10-minute video playable (at least in low resolution) within a few minutes of upload.
- **Consistency**: view counts and likes can be eventual.

### Out of scope

- Live streaming (follow-up), recommendation model internals, ads, monetisation, copyright detection internals (mention briefly).

---

## 2. Back-of-the-envelope estimates

Assumptions (state them):

- 20 crore DAU, average 40 minutes watched per day.
- Average streaming bitrate across devices and qualities: 1.5 Mbps (a mix of 360p on mobile and 1080p on TVs).
- 5 lakh uploads per day, average length 8 minutes, average upload file 300 MB.
- We produce 6 renditions (144p, 240p, 360p, 480p, 720p, 1080p). Total size of all renditions ≈ 1.5 × the size of the 1080p rendition. Assume renditions total about 200 MB per average video.

**Upload rate**

- 5 lakh ÷ 86,400 ≈ **6 uploads per second** average, maybe 20 at peak.
- Upload bandwidth: 6 × 300 MB = 1.8 GB/s ≈ 14 Gbps average. Manageable with upload endpoints spread across regions.

**Storage**

- Originals: 5 lakh × 300 MB = 150 TB per day.
- Renditions: 5 lakh × 200 MB = 100 TB per day.
- Total ≈ **250 TB per day**, about **90 PB per year**. Plan for tiered storage (move old originals to archive).

**Watch bandwidth**

- Total watch time: 20 crore × 40 min = 800 crore (8 billion) minutes per day.
- Average concurrent viewers: 8,000,000,000 minutes ÷ 1,440 minutes per day ≈ **55 lakh (5.5 million)** concurrent streams on average. Peak maybe 3x → about 1.7 crore.
- Average egress: 55 lakh × 1.5 Mbps ≈ 8.3 Tbps. Peak ≈ 25 Tbps.
- This is only possible with a very large CDN, including caches placed inside ISP networks (Netflix Open Connect and Google Global Cache are public examples of this approach).

**Metadata requests**

- Each viewer starts, say, 10 videos per day → 200 crore (2 billion) video page loads per day ≈ 23,000 per second average, about 70,000 at peak. Fine with caching.
- Segment requests: with 4-second segments, each stream requests a segment every 4 seconds → 55 lakh ÷ 4 ≈ 14 lakh segment requests per second, all served by the CDN.

**Transcoding compute**

- 5 lakh videos × 8 min = 40 lakh (4 million) minutes of video per day.
- If transcoding all 6 renditions costs about 2 CPU-minutes per video minute (assumption; varies hugely by codec and preset), that's 80 lakh CPU-minutes per day ÷ 1,440 ≈ 5,500 CPU cores busy all day. With peaks and faster codecs, plan for around 10,000 cores, or use hardware encoders.

**What the numbers tell us**

- Delivery is the hardest problem by far (Tbps) → CDN, segment caching, ABR.
- Storage grows by ~90 PB a year → tiering and codec efficiency matter.
- Transcoding is a big but embarrassingly parallel batch job → queue plus worker fleet, split videos into chunks.

---

## 3. API design

### Start an upload

```
POST /v1/videos
{
  "title": "Kerala backwaters in 4K",
  "description": "...",
  "tags": ["travel", "kerala"],
  "visibility": "public",
  "file_size": 1830000000,
  "content_type": "video/mp4"
}

201 Created
{
  "video_id": "v_9xKq2",
  "upload": { "type": "resumable", "url": "https://upload.example.com/v_9xKq2?sig=...", "chunk_size": 8388608 }
}
```

Client uploads 8 MB chunks with `PUT` and `Content-Range` headers; on failure, it asks `HEAD` for the received offset and resumes.

### Processing status

```
GET /v1/videos/v_9xKq2/status
{ "status": "processing", "renditions_ready": ["144p", "360p"], "percent": 45 }
```

### Get playback info

```
GET /v1/videos/v_9xKq2/play

200 OK
{
  "video_id": "v_9xKq2",
  "manifest_url": "https://cdn.example.com/v/v_9xKq2/master.m3u8?token=...",
  "dash_url": "https://cdn.example.com/v/v_9xKq2/manifest.mpd?token=...",
  "thumbnails": { "sprite_url": "...", "poster_url": "..." },
  "resume_position_sec": 312,
  "duration_sec": 487
}
```

### Video metadata

```
GET /v1/videos/v_9xKq2
{ "title": "...", "channel": { ... }, "view_count": 182340, "like_count": 9021, "published_at": "..." }
```

### Report watch progress (batched, every 10 to 30 seconds)

```
POST /v1/videos/v_9xKq2/progress
{ "position_sec": 340, "watched_ranges": [[300, 340]], "session_id": "s_1" }
204 No Content
```

### Search

```
GET /v1/search?q=kerala+backwaters&cursor=...
```

---

## 4. Data model

### Videos (sharded MySQL/Postgres, or Spanner-like store)

| Column | Notes |
|---|---|
| `video_id` | PK |
| `channel_id` | Indexed (channel page) |
| `title`, `description`, `tags` | |
| `duration_sec` | |
| `status` | uploading, processing, ready, failed, deleted |
| `visibility` | public, unlisted, private |
| `original_key` | Object storage key |
| `renditions` | JSON list: resolution, bitrate, codec, manifest key |
| `created_at`, `published_at` | |

### Channels, subscriptions

`channels(channel_id, owner_id, name, subscriber_count)`
`subscriptions(user_id, channel_id)` both directions, as in the follow graph of file 05.

### Transcoding jobs (Postgres or a workflow engine's store)

`jobs(job_id, video_id, step, chunk_index, rendition, status, attempts, worker_id, updated_at)`

### View counts and watch history

- Raw view events → Kafka → stream aggregation → counters store (Bigtable/Cassandra/Redis).
- `watch_history(user_id, video_id, last_position, updated_at)` in Cassandra/DynamoDB, partitioned by `user_id`.

### Object storage layout

```
originals/v_9xKq2/source.mp4
v/v_9xKq2/master.m3u8
v/v_9xKq2/720p/index.m3u8
v/v_9xKq2/720p/seg_00001.m4s ... seg_00122.m4s
v/v_9xKq2/thumbs/sprite_0.jpg
```

### Why

- Video metadata is relational and modest in size → SQL, sharded by `video_id` (YouTube famously scaled MySQL with Vitess, which is now open source).
- Watch history and counters are high write → wide-column store.
- Media bytes → object storage + CDN.
- Search → Elasticsearch fed by change events.

---

## 5. High-level architecture

```mermaid
flowchart LR
    CR[Creator app] -->|resumable upload| UPS[Upload service<br/>regional endpoints]
    UPS --> OSO[(Object storage<br/>originals)]
    UPS --> K[[Kafka: video_uploaded]]
    K --> ORC[Transcoding orchestrator<br/>DAG / workflow]
    ORC --> SPL[Splitter: chunk into ~10 s pieces]
    SPL --> TQ[[Task queue]]
    TQ --> TW[Transcode workers<br/>per chunk × rendition]
    TW --> OSR[(Object storage<br/>segments + manifests)]
    ORC --> POST[Post-processing:<br/>thumbnails, captions,<br/>content checks]
    ORC --> MDB[(Video metadata DB)]
    V[Viewer app] -->|play info| API[API / metadata service]
    API --> MC[(Metadata cache)]
    MC --> MDB
    V -->|manifests + segments| CDN[CDN + ISP caches]
    CDN --> SH[Origin shield] --> OSR
    V -->|progress, views| EV[[Kafka: view events]]
    EV --> AGG[Stream aggregator] --> CNT[(Counters / history)]
    MDB --> CDC[CDC] --> SE[(Search index)]
```

### Flow 1: upload and processing

1. Creator calls `POST /v1/videos`, gets a resumable upload URL in the nearest region.
2. Chunks are uploaded and assembled in object storage as the original.
3. `video_uploaded` event starts the orchestrator.
4. **Validate and probe**: check the container and codecs, get duration and resolution.
5. **Split** the video into chunks of about 10 seconds at keyframe boundaries.
6. **Fan out** tasks: each (chunk, rendition) pair is one task, so a 10-minute video with 6 renditions is about 60 × 6 = 360 tasks running in parallel.
7. Workers transcode and package into segments (for example, fMP4 segments of 4 seconds for both HLS and DASH using CMAF).
8. **Assemble manifests** once all chunks of a rendition are done. Low resolutions finish first, so the video can go live at 360p before 1080p is ready.
9. Generate thumbnails and a thumbnail sprite (for the seek bar preview), run automatic captions and content checks (copyright fingerprint matching, policy classifiers).
10. Mark `status = ready`, publish `video_ready` (notify subscribers, index for search).

### Flow 2: playback

1. Viewer opens the video; API returns metadata and a signed manifest URL.
2. Player downloads `master.m3u8`, which lists renditions with their bandwidth.
3. Player starts with a lower rendition for a fast first frame, measures download speed, and switches up.
4. Player requests segments from the CDN every few seconds; the CDN serves from cache, falling back to the origin shield and object storage on a miss.
5. Player reports progress every 10 to 30 seconds (for resume and watch-time analytics).

---

## 6. Deep dives

### Deep dive 1: the transcoding pipeline

**Why transcode at all?** Uploads arrive in many formats and huge bitrates. Phones on 4G can't stream a 50 Mbps 4K file. We need several renditions in widely supported codecs.

**Codecs**: H.264 (AVC) plays everywhere; VP9 and AV1 give roughly 30 to 50% smaller files at similar quality but cost more CPU to encode. A common approach: H.264 for all videos; VP9/AV1 additionally for popular videos where the bandwidth savings pay for the extra encoding.

**Parallelism**: transcoding a 2-hour movie on one machine might take hours. Splitting into 10-second chunks and running them in parallel on many machines finishes in minutes. Chunks must split at keyframes (frames that don't depend on earlier frames).

**Orchestration**: model it as a DAG (directed acyclic graph) of tasks: probe → split → transcode (many) → package → manifest → thumbnails → publish. Use a workflow engine (Temporal, Airflow-like, or a custom orchestrator with a job table). It tracks each task's state, retries failures, and resumes after crashes.

**Idempotency**: each task writes its output to a deterministic key (`v/{id}/720p/chunk_0042`). Rerunning a task overwrites the same file. That makes retries safe.

**Priority**: big creators or trending categories can get higher priority queues. Uploads from long-tail creators can wait a bit longer.

**Per-title encoding**: a cartoon with flat colours needs less bitrate than a football match with fast motion. Analysing complexity and choosing bitrates per video saves bandwidth. Netflix has written publicly about per-title encoding; mention it as an optimisation.

### Deep dive 2: adaptive bitrate streaming (HLS / DASH)

How it works:

- Each rendition is cut into small segments (2 to 6 seconds).
- A **manifest** (HLS `.m3u8` or DASH `.mpd`) lists the renditions and their segment URLs.
- The player downloads segments over plain HTTP, keeps a buffer of, say, 10 to 30 seconds, and chooses the next segment's quality based on measured throughput and buffer level.

Example master playlist (HLS, simplified):

```
#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=300000,RESOLUTION=426x240
240p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360
360p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=2500000,RESOLUTION=1280x720
720p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080
1080p/index.m3u8
```

Why this design is good:

- Segments are just static files over HTTP → any CDN can cache them.
- Seeking is easy: jump to the segment that covers the target time.
- Quality adapts without the server doing anything; the logic is in the player.

Segment length trade-off:

| Segment length | Pros | Cons |
|---|---|---|
| 2 seconds | Faster quality switching, faster start | More requests, more manifest entries, slightly worse compression |
| 6 to 10 seconds | Fewer requests, better compression | Slower adaptation, slower start |

Choice: about 4 seconds for on-demand.

**Fast start**: start with a low rendition and a short first segment, prefetch the first segment while the page loads, and use a poster image.

### Deep dive 3: CDN and delivery at Tbps scale

- **Popularity is skewed**: a small share of videos get most views. These stay in edge caches. The long tail (videos with a few views) is served from regional caches or origin.
- **Tiered caching**: edge (city) → regional mid-tier → origin shield → object storage. Each layer cuts misses for the next.
- **ISP-embedded caches**: putting cache servers inside large ISPs (Jio, Airtel, BSNL in India) means the traffic never crosses the ISP's expensive upstream links. Big video platforms do this.
- **Pre-warming**: when a big creator publishes, or before a scheduled premiere, push the first few segments of popular renditions to edges.
- **Signed URLs / tokens**: control access and prevent hotlinking. Tokens are checked at the edge.
- **Multi-CDN**: large services use more than one CDN and steer traffic by performance and cost, also for resilience.
- **Range requests**: some players request byte ranges of larger files instead of separate segment files; caches support both.

### Deep dive 4: view counts, watch history and resume

- Player sends progress events every 10 to 30 seconds. At 55 lakh concurrent streams with one event per 20 seconds, that's about 2.75 lakh events per second.
- Events go to Kafka, partitioned by `video_id` for counts and by `user_id` for history.
- **View count**: a view counts only after some watch threshold (say 30 seconds), filtered for bots (same IP/device repeatedly, abnormal patterns). Aggregate in a stream job and update counters every few seconds. Viral videos use sharded counters.
- Showing an exact live count isn't needed. Platforms are known to freeze or delay view counts while they verify views, which is fine product-wise.
- **Resume position**: write `last_position` to `watch_history` (Cassandra/DynamoDB, last write wins). The play API returns it.

---

## 7. Scaling and bottlenecks

| Area | Bottleneck | Fix |
|---|---|---|
| Delivery | Tbps egress | Tiered CDN, ISP caches, efficient codecs, right-sized defaults on mobile |
| Origin | Cache misses for long tail | Origin shield, regional replicas of popular content |
| Transcoding | CPU for thousands of uploads | Chunk-level parallelism, autoscaling spot/preemptible instances (cheap, can be interrupted, fine for retryable tasks), GPU or ASIC encoders |
| Storage | ~90 PB/year | Lifecycle tiers; delete or archive unused renditions; keep originals in cold storage |
| Metadata reads | 70,000/s | Cache video metadata (rarely changes); read replicas |
| View events | Lakhs/s | Kafka + stream aggregation; sampling for non-critical analytics |
| Hot video | One video watched by crores | Edge caches handle it; pre-warm; metadata cached locally on API servers |
| Search | Query volume | Separate Elasticsearch cluster with replicas; cache popular queries |

---

## 8. Reliability and failure handling

| Failure | Effect | Handling |
|---|---|---|
| Upload interrupted | Partial upload | Resumable protocol; expire incomplete uploads after 7 days |
| Transcode worker dies | Task not finished | Orchestrator times out the task and retries elsewhere; idempotent outputs |
| A chunk keeps failing (corrupt input) | Video stuck | After N attempts, mark failed, notify creator with a reason |
| Workflow engine down | No progress | State is persisted; resumes from the last completed step |
| CDN edge down | Slower playback in that area | DNS/anycast steering to other edges; multi-CDN failover |
| Origin storage region issue | Misses fail | Replicate popular renditions across regions; CDN still serves cached segments |
| Metadata DB down | Can't load video pages | Serve from cache; playback of already-started videos continues because segments come from CDN |
| Player network drops | Buffering | Player drops quality, retries segments, uses buffer |

Graceful degradation: during extreme peaks, cap the maximum default quality (for example, default to 480p on mobile) to cut bandwidth. Streaming services have done this during periods of very high internet demand.

---

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Trade-off |
|---|---|---|---|
| Streaming protocol | HLS + DASH with CMAF segments | Progressive MP4 download | Adaptive quality, CDN-friendly; more files |
| Segment length | ~4 s | 2 s or 10 s | Balance of adaptation speed and overhead |
| Codecs | H.264 for all, VP9/AV1 for popular | AV1 for everything | Encode cost vs bandwidth savings |
| Transcoding | Chunked parallel DAG | Whole file per worker | Much faster; more orchestration |
| Rendition generation | Eager for standard ladder | Just-in-time packaging | Simple and predictable; more storage |
| Storage | Hot + cold tiers | All hot | Cost savings; slow access to old originals |
| View counts | Stream aggregation, eventual | Synchronous DB increments | Scales; counts lag a little |

---

## 10. Follow-up questions

**Q1. How would you add live streaming?**
The streamer sends RTMP or SRT to an ingest server. A live transcoder produces renditions in real time and packages short segments (1 to 2 seconds, or low-latency HLS partial segments). Manifests update continuously. Delivery through the same CDN. Latency becomes a key metric (5 to 30 seconds is normal; lower needs special protocols like WebRTC).

**Q2. How do you protect paid content?**
DRM: encrypt segments (AES), and the player obtains decryption keys from a licence server (Widevine, FairPlay, PlayReady) after checking entitlement. Also signed URLs with short expiry, and watermarking for leak tracing.

**Q3. How do you make seeking feel instant?**
Thumbnail sprites for the seek bar preview, short segments, keyframes at every segment start, and prefetching the segment at the target position.

**Q4. How do you handle a video that becomes viral 2 years after upload?**
Its renditions may be in a colder tier or not cached. The first requests are slower; CDN caches fill quickly. Monitor sudden popularity and move renditions back to a hot tier, and generate efficient codecs (AV1) for it.

**Q5. Why not store videos in the database?**
Databases are expensive per GB, aren't built for streaming large objects, and would be a bottleneck for Tbps reads. Object storage + CDN is purpose-built.

**Q6. How do you detect copyright violations?**
Compute audio and video fingerprints during processing and match them against a reference database from rights holders. On match, apply the owner's policy (block, monetise, track).

**Q7. How would you reduce bandwidth cost by 20%?**
Better codecs for popular videos, per-title encoding, more ISP caches, smarter default quality on small screens, and not preloading video that users don't watch (autoplay settings).

**Q8. How does the player decide which quality to use?**
Throughput-based (estimate bandwidth from recent segment downloads) and buffer-based (if the buffer is full, go higher; if it's draining, go lower). Modern players combine both.

---

## 11. Common mistakes

1. Serving video from application servers.
2. Transcoding the whole file on one machine with no parallelism.
3. Not knowing what HLS/DASH, manifests and segments are.
4. Skipping bandwidth maths; it's the main cost driver.
5. Forgetting resumable uploads for multi-GB files.
6. Synchronous view count increments in a SQL row.
7. Making the video unavailable until all renditions finish.
8. Ignoring retries and idempotency in the pipeline.

---

## 12. How to run the 45 minutes

| Minute | What to do |
|---|---|
| 0 to 5 | Clarify: on-demand vs live, scale, devices, processing time |
| 5 to 11 | Estimates: storage per day/year, concurrent streams, egress Tbps, transcode cores |
| 11 to 15 | API: upload, status, play, progress |
| 15 to 18 | Data model and object storage layout |
| 18 to 25 | Architecture; upload flow and playback flow |
| 25 to 32 | Deep dive: chunked transcoding DAG |
| 32 to 37 | Deep dive: ABR with manifest example |
| 37 to 41 | Deep dive: CDN tiers, ISP caches, view counts |
| 41 to 45 | Failures, trade-offs, summary |

---

## Practise it

1. Redo the bandwidth estimate for 5 crore concurrent viewers of a cricket final at an average 1 Mbps. (Answer: 50 Tbps.)
2. Draw the transcoding DAG and explain why chunks must start at keyframes.
3. Write a small HLS master playlist from memory with 4 renditions.
4. Explain adaptive bitrate streaming to a friend using the analogy of a car changing gears on a hilly road.
5. Variation drill: design Netflix (fixed catalogue, no user uploads, heavy pre-positioning of content overnight). What becomes easier and what becomes more important?
