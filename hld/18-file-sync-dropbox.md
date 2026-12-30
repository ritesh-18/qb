# 18 · File storage and sync (Dropbox, Google Drive)

**Asked at:** Google, Microsoft, Dropbox, Atlassian, Zoho, Adobe, Amazon · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

You save a 200 MB video in a folder on your laptop. A minute later it shows up on your phone and your office desktop. You edit a 50 MB PowerPoint, change one slide, and only a tiny bit of data goes over the network. Two people edit the same file offline, and when they come online neither edit is lost.

The interviewer wants to see that you can:

- **Split metadata from content.** File names, folders and versions go in a database. The bytes go in object storage (like Amazon S3). These two scale very differently.
- **Use chunking** to upload big files reliably, resume after failure, and send only the changed parts.
- **Deduplicate** content so the same chunk is stored once.
- **Design sync**: how a client learns that something changed, and how it gets the changes, efficiently.
- **Handle conflicts** when the same file changes in two places.
- **Think about the client**: a lot of the intelligence in sync lives on the device.

## 1. Clarify requirements

### Questions to ask

| Question | Why it matters |
|---|---|
| Is this personal storage, team storage, or both? | Sharing and permissions add complexity. |
| Maximum file size? | 10 GB files need chunked, resumable upload. |
| Which clients: desktop sync app, mobile, web? | Desktop sync is the hardest because it watches a local folder. |
| Do we need real-time co-editing? | If yes, that is a different design (see design 19). Here, assume file-level sync. |
| Do we keep version history? How long? | Affects storage. |
| Offline support? | Requires conflict handling. |
| How fast must a change appear on other devices? | Sets the notification approach. |

### Functional requirements

1. Upload, download, rename, move and delete files and folders.
2. Automatic sync across a user's devices.
3. Share a file or folder with other users (view or edit).
4. Version history: restore a previous version for 30 days.
5. Work offline; sync when back online.
6. Large files up to 10 GB, with resumable upload.

### Non-functional requirements

| Property | Target |
|---|---|
| Durability | Never lose a file. Aim for "eleven nines" on stored bytes, which object stores like S3 advertise. |
| Availability | 99.9% or better for metadata and downloads. |
| Sync latency | Change visible on other online devices within a few seconds to under a minute. |
| Bandwidth efficiency | Only send changed chunks. Deduplicate. |
| Consistency | A user should never see a half-written file. Metadata should be strongly consistent per user or namespace. |
| Scale | Hundreds of millions of users, billions of files. |

### Out of scope

- Real-time collaborative editing inside a document.
- Full-text search inside files (mention it as an extension).
- Preview generation and thumbnails (mention briefly).
- Billing and quotas beyond a simple check.

## 2. Back-of-the-envelope estimates

All numbers are **assumptions** for the interview.

### Users

- 50 crore (500 million) registered users, 10 crore (100 million) daily active.
- Each user has 3 devices on average.
- Average stored data per user: 10 GB (many free users have little, some have a lot).

### Storage

- 500 million × 10 GB = 5 × 10^9 GB = **5 exabytes** raw logical data.
- With deduplication saving, say, 30% (an assumption; common files like installers and shared attachments dedupe well), physical is about 3.5 EB, before replication.
- Object storage handles replication or erasure coding internally. With erasure coding overhead of about 1.5 times, physical disk is around 5 EB.

### Metadata

- Assume 1,000 files per user on average: 500 million × 1,000 = 5 × 10^11 = **500 billion file entries**.
- Each metadata row about 500 bytes (name, path, ids, size, hash, timestamps, chunk list reference).
- 5 × 10^11 × 500 bytes = 2.5 × 10^14 bytes = **250 TB** of metadata. That needs sharding, but it is a lot smaller than the content.

### Traffic

- Assume each daily active user changes 10 files per day: 10^8 × 10 = 10^9 file changes per day.
- 10^9 / 86,400 ≈ **11,600 file writes per second** average. Peak (office hours, 3 times) ≈ **35,000 per second**.
- Average changed data per write: assume 1 MB after delta sync. 11,600 × 1 MB ≈ 11.6 GB/s ingest on average, about 93 Gbps. Peak about 35 GB/s.
- Downloads: each change is downloaded by about 2 other devices, so 2 times the upload bandwidth on the download side.
- Sync "anything new?" checks: 3 × 10^8 devices. If each held an open long-poll or WebSocket connection, that is **30 crore concurrent connections**. At 1 lakh connections per notification server, that is 3,000 servers. This is a real cost and a reason to design notifications carefully.

## 3. API design

Separate APIs for metadata and for content.

### Start an upload (metadata side)

```
POST /v1/files/upload-sessions
Body:
{
  "path": "/Photos/goa-trip.mp4",
  "size": 209715200,
  "chunks": [
    { "index": 0, "hash": "sha256:ab12...", "size": 4194304 },
    { "index": 1, "hash": "sha256:9f3e...", "size": 4194304 },
    ...
  ],
  "parentRevision": "rev_41"          // null for a new file
}
Response 200
{
  "sessionId": "us_7781",
  "missingChunks": [1, 7, 12],          // server already has the rest
  "uploadUrls": {
    "1": "https://blob.example.com/put?sig=...",
    "7": "...",
    "12": "..."
  }
}
```

The client hashes chunks locally first. The server answers which ones it does not have. This is how dedup and delta upload work.

### Upload a chunk (content side)

```
PUT {uploadUrl}
Body: raw bytes of the chunk
Response 200
```

Uploads go directly to object storage using a **pre-signed URL** (a URL with a short-lived signature that allows one PUT). The application servers never touch the bytes.

### Commit

```
POST /v1/files/upload-sessions/{sessionId}/commit
Response 200
{ "fileId": "f_99", "revision": "rev_42", "path": "/Photos/goa-trip.mp4" }

Response 409
{ "error": "CONFLICT", "currentRevision": "rev_43" }
```

Commit is where the new version becomes visible. It is atomic: either the whole new version appears or nothing does.

### Get changes since a cursor (sync)

```
GET /v1/changes?cursor=c_0012345&limit=500
Response 200
{
  "entries": [
    { "op": "upsert", "fileId": "f_99", "path": "/Photos/goa-trip.mp4",
      "revision": "rev_42", "size": 209715200, "chunks": ["sha256:ab12...", ...] },
    { "op": "delete", "fileId": "f_17", "path": "/old.txt" }
  ],
  "cursor": "c_0012399",
  "hasMore": false
}
```

### Download chunk

```
GET /v1/chunks/{hash}  -> 302 redirect to CDN or signed blob URL
```

### Other

```
POST /v1/files/{fileId}/move      { "newPath": "/Archive/goa.mp4" }
DELETE /v1/files/{fileId}
GET /v1/files/{fileId}/revisions
POST /v1/files/{fileId}/restore   { "revision": "rev_40" }
POST /v1/shares                   { "fileId": "...", "userId": "...", "role": "editor" }
```

## 4. Data model

### Key ideas

- A **file** is a list of **chunks**. A chunk is a block of bytes, for example 4 MB, identified by its SHA-256 hash. The hash is the address (this is called **content-addressed storage**).
- A **revision** of a file is an ordered list of chunk hashes.
- A **namespace** is a user's root or a shared folder. All changes inside one namespace are ordered by a single increasing number, the **journal id**. Sync works by reading this journal.

### Metadata tables (sharded relational DB, for example MySQL with Vitess)

**namespaces**: namespace_id PK, owner_id, type (personal, shared), created_at.

**files** (latest state)

| Column | Notes |
|---|---|
| namespace_id | Shard key |
| file_id | PK within namespace |
| path | Unique index on (namespace_id, path) for live files |
| is_folder | |
| latest_revision_id | |
| size, content_hash | Hash of the full chunk list |
| is_deleted | Soft delete for trash and history |
| updated_at | |

**revisions**: namespace_id, file_id, revision_id, chunk_list (array of hashes, or a reference to a blob holding the list for huge files), size, created_by_device, created_at.

**journal** (the change log)

| Column | Notes |
|---|---|
| namespace_id | Shard key |
| journal_id | Monotonic per namespace, PK with namespace_id |
| file_id, op, revision_id, path | |

**chunks** (global dedup index): hash PK, size, ref_count, storage_location, created_at. Sharded by hash.

**shares/acl**: namespace_id or file_id, grantee_id, role.

**devices**: device_id, user_id, last_cursor per namespace.

### Why these choices

- **Relational and sharded by namespace**: operations like rename and move need transactions (update the path of a folder and everything under it, write a journal entry). Keeping a whole namespace on one shard makes these local transactions. Very big team namespaces may need special handling.
- **Object storage (S3, GCS, or in-house like Dropbox's Magic Pocket)** for chunks: cheap, durable, effectively infinite. Not good for small frequent updates, which is fine since chunks are immutable.
- **Chunks are immutable.** You never edit a chunk. A changed file produces new chunks. This makes caching and replication simple.

Folders with paths: storing full paths makes listing a folder easy (`WHERE path LIKE '/Photos/%'`) but makes renaming a folder expensive (update every child). Storing `parent_id` makes rename cheap but path lookups need walking. A common answer: store `parent_id` as the truth and keep `path` as a derived column updated in the same transaction, or accept that folder renames update many rows within one shard.

## 5. High-level architecture

```mermaid
flowchart TB
    subgraph Client[Desktop / mobile client]
      W[File watcher] --> CH[Chunker and hasher]
      CH --> IDX[(Local index DB)]
      IDX --> SY[Sync engine]
    end
    SY -->|metadata calls| LB[Load balancer]
    LB --> MS[Metadata service]
    MS --> MDB[(Metadata DB, sharded by namespace)]
    MS --> CI[(Chunk index)]
    MS --> KQ[[Kafka: journal events]]
    KQ --> NS[Notification service]
    NS -. long-poll / WebSocket .-> SY
    SY -->|chunk PUT/GET via signed URL| BS[(Object storage)]
    BS --> CDN[CDN for downloads]
    KQ --> OT[Other consumers: thumbnails, search, virus scan]
```

### Flow 1: upload a changed file

1. The desktop client's **watcher** sees a change (using OS events: FSEvents on macOS, inotify on Linux, ReadDirectoryChangesW on Windows).
2. The client waits a moment until the file stops changing (debounce), then splits it into chunks and hashes each one.
3. It compares with its **local index**, which knows the previous chunk hashes for this file. Only new hashes need uploading.
4. Client calls `POST /upload-sessions` with the full chunk list and `parentRevision`.
5. Metadata service checks the chunk index and returns which chunks are missing, with signed upload URLs.
6. Client uploads missing chunks straight to object storage, in parallel (say 4 at a time), retrying individual chunks on failure.
7. Client calls `commit`. The metadata service, in one transaction on the namespace shard: checks `parentRevision` equals the current latest revision, writes the new revision, updates the file row, appends a journal entry, and increments ref counts for chunks. Then it publishes the journal event to Kafka (via an outbox table to stay consistent).
8. If `parentRevision` is stale, return 409 conflict (see deep dive 3).

### Flow 2: another device learns about the change

1. The phone holds a long-poll request: `GET /notify?namespaces=...&cursors=...`. It stays open for up to 60 seconds.
2. The notification service receives the Kafka event for that namespace and completes the long-poll with "changes available".
3. The phone calls `GET /changes?cursor=...`, receives the new entries, and updates its cursor.
4. For each changed file, it compares chunk hashes with its local cache and downloads only missing chunks, then assembles the file into a temporary location and atomically renames it into place.

### Flow 3: first-time sync on a new device

The client calls `GET /changes` with no cursor, which returns a snapshot of the whole namespace (paginated), then continues with incremental cursors.

## 6. Deep dives

### Deep dive 1: chunking, dedup and delta sync

**Fixed-size chunks (for example 4 MB).** Simple. The problem: insert one byte at the start of a file, and every chunk boundary shifts, so every chunk hash changes. You re-upload the whole file.

**Content-defined chunking (CDC).** Use a rolling hash (like Rabin fingerprint) over a sliding window. Cut a chunk boundary whenever the hash matches a pattern (for example the low 20 bits are zero, which gives about 1 MB average chunks). Because boundaries depend on content, inserting a byte only changes the chunk where it was inserted. Later chunks keep their boundaries and hashes. This is much better for documents that change in the middle.

| Approach | Pros | Cons |
|---|---|---|
| Fixed 4 MB | Simple, predictable | Insertions shift everything |
| Content-defined | Robust to insertions, better dedup | More CPU, variable sizes |
| Binary diff (rsync-style) | Smallest transfer | Needs old version on both sides; more complex |

**Dedup.** Because chunks are addressed by hash, if two users upload the same installer, the second upload finds every hash already present and uploads nothing. Dedup across users has a privacy risk: an attacker could learn whether someone has a specific file by watching whether the upload is instant. Mitigations: only dedup within a user or team, or always ask the client to upload proof (for example require the client to upload the chunk anyway for the first time per user, while the server stores it once).

**What I'd choose:** content-defined chunking with about 4 MB target size for large files, dedup within an account by default, and global dedup for clearly public content if the business wants it.

**Chunk size trade-off.** Smaller chunks mean better delta and dedup but more metadata rows and more requests. 4 MB is a common middle point. For 500 billion files of mostly small size, most files are one chunk anyway.

### Deep dive 2: sync protocol and notifications

There are two separate questions: "Has anything changed?" and "What changed?"

**What changed: the journal with cursors.** Every namespace has an append-only journal. A device stores a cursor (the last journal id it has seen). `GET /changes?cursor=X` returns everything after X. This is simple, resumable and works after days offline. If a device has been offline so long that old journal entries were compacted, the server returns "reset", and the client does a full listing and compares.

**Has anything changed: options.**

| Option | How | Cost |
|---|---|---|
| Polling every 30 s | Client asks /changes repeatedly | 3 × 10^8 devices / 30 s = 10 million requests/s. Too many. |
| Long polling | Client holds a request open until there is news or 60 s passes | One open connection per device, cheap when idle. Works through proxies. |
| WebSocket or server-sent events | Persistent connection; server pushes | Similar to long poll, slightly more efficient; some corporate proxies break it. |
| Mobile push (APNs, FCM) | OS-level push | Good for phones that are asleep; limited payload and rate. |

**What I'd choose:** long polling for desktop (simple, robust through firewalls), mobile push for phones in the background, and `/changes` with cursors for the actual data. The notification only says "something changed in namespace N"; it never carries file data. That keeps it small and safe.

**Scaling notifications.** Each notification server holds, say, 1 lakh connections. A device's connection can land on any server. When a namespace changes, we need to find which servers hold devices watching it. Options: a Redis pub/sub channel per namespace that servers subscribe to when a client connects, or a routing table `namespace -> set of servers`. With 30 crore connections, the pub/sub fan-out is large but each message is tiny.

### Deep dive 3: conflicts

Laptop and desktop both edit `report.docx` offline, both based on `rev_41`.

1. Laptop comes online first and commits `rev_42` with `parentRevision = rev_41`. Accepted.
2. Desktop comes online and tries to commit with `parentRevision = rev_41`. Server sees latest is `rev_42`, returns 409.

What should happen? For general files we cannot merge, because we do not understand the format. So we **keep both**:

- Server keeps `rev_42` as `report.docx`.
- Desktop client saves its version as `report (Desktop's conflicted copy 2026-10-01).docx` and uploads that as a new file.

The user sees both and decides. This is how Dropbox behaves. It never loses data, which matters more than being clever.

**Other conflict cases:**

- Edit on one device, delete on another: keep the edit (restore the file). Losing an edit is worse than an unwanted file.
- Rename on one device, edit on another: track files by `file_id`, not by path, so the edit applies to the renamed file.
- Two devices create a file with the same name in the same folder: second one becomes a conflicted copy.

This is **optimistic concurrency control**: allow edits without locks, detect conflicts at commit using a version number, resolve after.

### Deep dive 4: the client, which is half the system

Interviewers like candidates who know the client is hard.

- **Local index database** (SQLite) storing, per file: path, inode, size, modified time, chunk hashes, server revision. Startup compares the disk to this index to find changes that happened while the app was closed.
- **Debounce and stability check.** A file being written by an editor changes many times. Wait until size and modified time are stable for, say, 2 seconds.
- **Atomic replace on download.** Write to a temp file, then rename. Never leave a half file in the user's folder.
- **Ignore our own writes.** When the client writes a downloaded file, the watcher fires. The client must recognise its own change and not upload it back (avoid an infinite loop).
- **Bandwidth controls.** Let the user cap upload speed. Pause on metered connections.
- **Selective sync and on-demand files.** Show placeholders for files not stored locally and download them on open. Modern OSes support this (File Provider on macOS, Cloud Files API on Windows).

## 7. Scaling and bottlenecks

**Metadata.** 250 TB of metadata and 35,000 commits per second at peak. Shard by namespace id across thousands of MySQL shards (Vitess or a similar layer handles routing). Read replicas for listing and history reads. Cache hot folder listings in Redis or Memcached, invalidated on commit.

**Huge shared namespaces.** A company-wide shared folder with millions of files and thousands of active editors is a hot shard. Options: split large team spaces into sub-namespaces at folder boundaries; rate limit per namespace; move very large tenants to dedicated shards.

**Chunk index.** Sharded by hash. Lookups are point reads by key, which suit a key-value store (for example a sharded MySQL table, Cassandra or DynamoDB). Batch lookups: the upload session asks for hundreds of hashes in one call.

**Object storage.** Effectively unlimited with S3 or GCS. At exabyte scale, companies sometimes build their own to cut cost (Dropbox publicly described moving off S3 to its own system). Use a CDN for popular downloads, like shared public links.

**Cold storage.** Old versions and rarely-accessed files can move to cheaper storage classes (S3 Glacier, infrequent access). Lifecycle rules based on last access.

**Notification fan-out.** 30 crore connections across thousands of servers. Use lightweight servers (Go, Netty, Erlang-style) with small memory per connection. Shard by device id.

**Garbage collection.** When a revision is deleted (after 30 days), decrement chunk ref counts. Chunks with zero refs are deleted later by a background sweeper, after a safety delay, in case a concurrent upload is about to reference them.

## 8. Reliability and failure handling

| Failure | Handling |
|---|---|
| Upload interrupted halfway | Chunks already uploaded stay. The upload session remembers which chunks exist. Client resumes and uploads only missing ones. Sessions expire after 24 hours and orphan chunks are GC'd. |
| Commit fails after chunks uploaded | Nothing visible changed. Client retries commit with the same idempotency key. |
| Metadata shard down | Users on that shard cannot sync. Others are fine. Failover to replica (semi-synchronous replication to avoid losing commits). |
| Object storage region outage | Cross-region replication of chunks. Reads fall back to the other region. |
| Notification service down | Clients fall back to polling /changes every few minutes. Sync is slower but still correct. |
| Corrupted chunk on disk | Every chunk is verified against its hash on read. Object storage keeps multiple copies or erasure codes; repair from the good copy. |
| Bug deletes files | Soft delete plus version history lets users and support restore. Deletes go to trash first. |
| Ransomware encrypts a user's files | All files change at once. Version history lets them restore to before. Detect mass changes and offer a "rewind folder" feature. |

**Ordering guarantee:** the client applies journal entries in order. Because the journal id is monotonic per namespace, a device never sees a rename before the create it depends on.

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Why |
|---|---|---|---|
| Metadata store | Sharded MySQL by namespace | NoSQL (Cassandra) | Need transactions for move, rename and journal; namespace locality fits |
| Content store | Object storage, content-addressed | Store files whole | Chunks give resume, delta and dedup |
| Chunking | Content-defined, ~4 MB | Fixed size | Better for insertions in the middle |
| Change detection | Journal + cursor | Compare full trees | Cursor is O(changes), not O(files) |
| Notification | Long poll + mobile push | Polling | Polling at this scale is millions of wasted requests per second |
| Conflicts | Conflicted copy | Last writer wins | Never lose user data |
| Upload path | Direct to blob via signed URL | Through app servers | App servers would need huge bandwidth |
| Dedup scope | Per account | Global | Privacy; global saves more storage |

## 10. Follow-up questions

**1. How do you handle a 10 GB upload on a flaky mobile network?**
Chunked resumable upload. Each chunk uploads independently and is retried on failure. The session remembers which chunks are done. Upload 2 to 4 chunks in parallel. If the app is killed, it resumes from the local session record.

**2. How do you share a folder with another user?**
The shared folder becomes its own namespace. Each member's account has a mount point pointing to that namespace. Their clients subscribe to that namespace's journal too. Permissions are checked on every metadata call. Moving a shared folder in one person's tree does not move it for others, because the mount point is per user.

**3. How would you add full-text search?**
A consumer reads journal events from Kafka, downloads new file versions, extracts text (PDF, Office), and indexes into Elasticsearch, partitioned by user or namespace. Every search query filters by the namespaces the user can read. Indexing is asynchronous; a few minutes delay is fine.

**4. A user's folder has 1 lakh files and they rename it. What happens?**
If we store full paths, that is 1 lakh row updates in one transaction on one shard, which is heavy but doable in batches. With a `parent_id` model, it is one row. One journal entry "folder moved" is enough for clients; they update locally. Prefer the parent-id model for this reason.

**5. How do you make sure a user never sees a half-uploaded file?**
The file becomes visible only on commit, which is a single transaction that switches `latest_revision_id`. Before commit, the chunks exist in storage but no metadata points to them. On the download side, clients assemble into a temp file and rename atomically.

**6. How do you implement version history and restore?**
Every commit creates a revision row with its chunk list. Restore creates a new revision whose chunk list equals the old one. No bytes are copied, only metadata. Revisions older than 30 days are deleted and their chunks' ref counts decremented.

**7. How do you reduce cost at exabyte scale?**
Dedup, compression of chunks before upload, erasure coding instead of three full copies, moving cold data to cheaper tiers, and deleting orphan chunks promptly.

**8. How is this different from Google Docs?**
Here the unit of sync is the file, and the server does not understand the content. Conflicts produce copies. In Google Docs the server understands every keystroke and merges edits in real time (operational transformation). See design 19.

## 11. Common mistakes

- Storing file bytes in the database, or sending all bytes through application servers.
- Uploading the whole file on every change instead of chunking.
- Using polling every few seconds for hundreds of millions of devices.
- Forgetting conflicts, or using last-writer-wins and silently losing edits.
- Tracking files by path only, which breaks on rename plus edit.
- Ignoring the client: no local index, no debounce, infinite upload loops on own writes.
- No garbage collection of unreferenced chunks, or deleting chunks that a concurrent upload is about to use.
- Forgetting that metadata, not bytes, is usually the scaling headache for the database.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0 to 5 | Clarify: clients, max file size, sharing, versions, offline, co-editing out of scope. |
| 5 to 10 | Estimates: storage (exabytes), metadata (hundreds of TB), writes per second, concurrent connections. |
| 10 to 14 | APIs: upload session with chunk hashes, chunk PUT via signed URL, commit, changes with cursor. |
| 14 to 19 | Data model: namespaces, files, revisions, journal, chunk index. Why relational for metadata and object storage for bytes. |
| 19 to 27 | Architecture diagram; walk upload and sync flows. |
| 27 to 38 | Deep dives: chunking and dedup (4 min), sync and notifications (4 min), conflicts (3 min). |
| 38 to 42 | Scaling, GC, failures, client details. |
| 42 to 45 | Trade-offs table and questions. |

## Practise it

1. Explain content-defined chunking in 60 seconds, including why fixed-size chunking fails when a byte is inserted at the start.
2. Draw the upload flow as a sequence diagram: client, metadata service, object storage, Kafka, notification service, second device.
3. Walk through three conflict scenarios (edit vs edit, edit vs delete, rename vs edit) and say what the user sees in each.
4. Recompute the estimates for an Indian-only product: 5 crore users, 5 GB each. How many metadata shards would you start with?
5. Write the `GET /changes` response for a folder rename and explain how the client applies it.
6. Do a timed 45-minute mock. Ask your partner to switch the requirement at minute 25 to "now add real-time co-editing" and practise saying why that is a different system.
