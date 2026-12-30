# 19 · Collaborative document editor (Google Docs)

**Asked at:** Google, Microsoft, Atlassian, Notion, Zoho, Adobe, Figma · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

Five people open the same document. Priya types "Hello" at the start of line 3. At the same instant Arjun deletes a word on line 3. Both see each other's changes within a fraction of a second, and after the dust settles everyone's screen shows exactly the same text. Nobody's typing is lost. If Arjun's Wi-Fi drops for two minutes, his edits merge in when he reconnects.

The interviewer wants to see that you:

- Understand **why naive approaches fail**: locking the whole document, or last-writer-wins on the whole document, or sending character positions without adjustment.
- Know the two main families of solutions: **Operational Transformation (OT)** and **CRDTs** (Conflict-free Replicated Data Types), and can explain one of them at a basic level.
- Can design the **real-time channel** (WebSockets), the **session server** that orders edits for a document, and **storage** (operation log plus snapshots).
- Handle **presence** (who is here, where their cursor is), **offline edits**, **version history**, and **permissions**.

You do not need to prove OT correct. You need to show you understand the problem and can build a sensible system around it.

## 1. Clarify requirements

### Questions to ask

| Question | Why it matters |
|---|---|
| Rich text (bold, headings, tables) or plain text? | Rich text makes the operation model bigger. Start with text plus simple formatting. |
| How many concurrent editors per document? | 5 is easy. 500 needs care. Google Docs historically limited simultaneous editors to around 100 (stated in their help pages); we can assume a similar cap. |
| How many viewers? | Viewers only receive, so they can be served differently. |
| Offline editing? | Requires merging long sequences of edits later. |
| Comments and suggestions? | Separate feature; mention, do not deep dive. |
| Version history? | Needs snapshots and an operation log. |
| Latency expectation for seeing others' edits? | Typical target: under 200 to 500 ms. |

### Functional requirements

1. Create, open, edit and delete documents.
2. Multiple users edit the same document at once; all converge to the same content.
3. See other people's cursors and selections (presence).
4. Edits are saved automatically; no "Save" button.
5. Version history: see and restore older versions.
6. Share with view, comment or edit access.
7. Offline editing with merge on reconnect.

### Non-functional requirements

| Property | Target |
|---|---|
| Latency | Local typing feels instant (0 ms, applied locally first). Remote edits visible in under 300 ms at p95 within a region. |
| Convergence | All clients end with identical documents. |
| Durability | An acknowledged edit is never lost. |
| Availability | High; if real-time breaks, fall back to read-only or delayed save rather than losing work. |
| Scale | Crores of documents, lakhs of documents open concurrently. |

### Out of scope

- Spreadsheet and slide formula engines.
- Full search across documents (mention briefly).
- Spell check and grammar suggestions.

## 2. Back-of-the-envelope estimates

All numbers are **assumptions**.

### Users and documents

- 10 crore (100 million) daily active users.
- Each opens 5 documents per day on average.
- At peak, 1 crore (10 million) documents are open at the same time, with an average of 1.5 users per open document. Most documents have one editor; a few have dozens.

### Operations

- An active typist produces about 3 to 5 operations per second (each keystroke or a small batch). Clients batch keystrokes every 50 to 100 ms, so assume 2 batched operations per second per actively typing user.
- Assume 20% of connected users are typing at any moment: 1.5 crore connected × 0.2 = 30 lakh typing users.
- 30 lakh × 2 ops/s = **60 lakh (6 million) operations per second** across the system at peak.
- Each operation must be fanned out to other users on the same document. Average fan-out of 0.5 extra users gives about 3 million outbound messages per second.

### Connections

- 1.5 crore concurrent WebSocket connections. At 50,000 connections per server (an assumption, depends on memory and language), that is **300 servers** just for connections.

### Storage

- Average document: 50 KB of content.
- Total documents: assume 500 crore (5 billion). 5 × 10^9 × 50 KB = 250 TB of current content.
- Operation log: 6 million ops/s × 100 bytes = 600 MB/s at peak. Averaged over the day, perhaps 150 MB/s, which is about 13 TB per day. We cannot keep every operation forever. We compact into snapshots and keep a sampled history.

## 3. API design

Two kinds of interface: REST for document lifecycle, and a WebSocket protocol for live editing.

### REST

```
POST /v1/docs                     { "title": "Q3 plan" }
  -> 201 { "docId": "d_123" }

GET /v1/docs/{docId}
  -> 200 { "docId": "d_123", "title": "...", "revision": 4521,
           "content": { ...snapshot... }, "permissions": "editor" }

GET /v1/docs/{docId}/history?before=4521&limit=50
  -> 200 { "versions": [ { "revision": 4400, "time": "...", "authors": ["u1","u2"] } ] }

POST /v1/docs/{docId}/restore     { "revision": 4400 }

POST /v1/docs/{docId}/shares      { "email": "...", "role": "editor" }
```

### WebSocket protocol

Client connects: `wss://collab.example.com/docs/d_123?token=...`

**Client sends an operation**

```json
{
  "type": "op",
  "clientId": "c_77",
  "clientSeq": 18,
  "baseRevision": 4521,
  "ops": [ { "retain": 120 }, { "insert": "Hello " }, { "retain": 300 } ]
}
```

- `baseRevision` is the server revision the client's operation was based on.
- `clientSeq` lets the server detect duplicates when a client resends after reconnect.
- The operation is described as **retain N characters, insert text, delete N characters**. Retain means "skip over". This format is common in OT libraries.

**Server acknowledges**

```json
{ "type": "ack", "clientSeq": 18, "revision": 4522 }
```

**Server broadcasts to others**

```json
{ "type": "op", "revision": 4522, "authorId": "u_priya",
  "ops": [ { "retain": 120 }, { "insert": "Hello " }, { "retain": 300 } ] }
```

**Presence**

```json
{ "type": "presence", "userId": "u_arjun", "cursor": 245, "selectionEnd": 260, "color": "#3b82f6" }
```

## 4. Data model

### Storage pieces

**documents** (relational, for example Spanner or sharded MySQL/Postgres)

| Column | Notes |
|---|---|
| doc_id | PK |
| owner_id | |
| title | |
| latest_revision | |
| latest_snapshot_revision | |
| created_at, updated_at | |

**acl**: doc_id, principal_id (user or group), role. Index on principal_id for "shared with me".

**operations** (append-only log; wide-column store like Bigtable or Cassandra fits well)

| Key | Value |
|---|---|
| (doc_id, revision) | author_id, client_id, client_seq, ops blob, timestamp |

Partition by doc_id, sorted by revision. Reading "all ops after revision X for doc D" is a single range scan.

**snapshots** (object storage or blob column)

| Key | Value |
|---|---|
| (doc_id, revision) | full document content at that revision |

**presence**: kept only in memory on the session server. Not stored.

### Why this design

- The **operation log** is the source of truth for recent history, and it is append-only, which is fast and safe.
- **Snapshots** every N operations (say every 500) or every few minutes let us load a document quickly: read the latest snapshot plus the few hundred ops after it, instead of replaying a million ops.
- **Version history** is a list of snapshots plus the ops between them, grouped by time and author for display.
- Old ops (older than 30 days) can be deleted after a snapshot covers them, keeping a few named snapshots for long-term history.

## 5. High-level architecture

```mermaid
flowchart LR
    C1[Client A] <-->|WebSocket| GW[WebSocket gateway]
    C2[Client B] <-->|WebSocket| GW
    GW --> RT[Router: doc_id to session server]
    RT --> SS1[Session server 1<br/>owns doc d_123]
    RT --> SS2[Session server 2]
    SS1 --> OL[(Operation log<br/>Bigtable / Cassandra)]
    SS1 --> SN[(Snapshots<br/>object storage)]
    SS1 --> PR[Presence in memory]
    API[REST doc service] --> MD[(Docs and ACL DB)]
    API --> SN
    SS1 --> KF[[Kafka: doc change events]]
    KF --> IDX[Search indexer]
    KF --> NOT[Notifications: comments, mentions]
    CO[Coordinator: ZooKeeper / etcd] --- RT
```

### Key idea: one owner per document

At any moment, exactly one **session server** owns each open document. All edits for that document go to that server, which puts them in a single order. This makes the problem much simpler: there is one place that decides "this op is revision 4522".

The **router** finds the owner using consistent hashing on `doc_id`, or a lookup table in a coordination service (etcd, ZooKeeper) with leases. If the owner dies, another server takes over after the lease expires.

### Flow 1: open a document

1. Client calls `GET /v1/docs/d_123`. The doc service checks ACL, returns the latest snapshot and its revision. If the snapshot is older than latest, the session server (or doc service) applies recent ops so the client gets an up-to-date state.
2. Client opens a WebSocket to the gateway, which routes to the session server that owns `d_123`. If nobody owns it, the router assigns one, which loads the snapshot and recent ops into memory.
3. Session server adds the client to the document's in-memory participant list and sends current presence.

### Flow 2: type a character

1. Priya types "H". Her editor applies it locally at once (so typing feels instant), and adds it to her **pending** buffer.
2. Every 50 to 100 ms, the client sends pending ops with `baseRevision`. Only one batch is in flight at a time; new typing accumulates until the ack.
3. Session server receives the op. If `baseRevision` equals the current revision, it is applied directly. If the server has moved ahead (other people's ops arrived in between), the server **transforms** the incoming op against those ops (see deep dive 1).
4. Server assigns `revision = current + 1`, appends to the operation log (durably), updates in-memory document, then acks the author and broadcasts to other participants.
5. Other clients receive the op and transform it against their own unacknowledged local ops before applying, so their screens stay consistent.

### Flow 3: presence

Cursor positions are sent often but are not important to store. The session server relays them to others with a throttle (for example at most 10 per second per user) and drops them if the network is busy. When ops arrive, cursor positions are transformed too, so cursors stay on the right character.

## 6. Deep dives

### Deep dive 1: why we need OT or CRDT, with an example

Document: `"cat"`. Two users edit at the same time, both starting from `"cat"`.

- Priya: insert `"s"` at position 3 → `"cats"`.
- Arjun: insert `"the "` at position 0 → `"the cat"`.

If each side applies the other's op **without adjustment**:

- Priya has `"cats"`, receives "insert 'the ' at 0" → `"the cats"`. Correct.
- Arjun has `"the cat"`, receives "insert 's' at 3" → `"thes cat"`. Wrong.

Arjun's screen differs from Priya's. The documents have **diverged**.

**Operational Transformation fixes this.** Before applying Priya's op on Arjun's side, transform it against Arjun's op that happened concurrently: "Arjun inserted 4 characters before position 3, so Priya's position 3 becomes 7". Insert 's' at 7 → `"the cats"`. Both converge.

The transform function for two inserts, in simple terms:

```
transform(insert(p1, text1), insert(p2, text2)):
  if p1 < p2: op1 unchanged
  if p1 > p2: op1.position += length(text2)
  if p1 == p2: break the tie consistently (for example by user id)
```

There are similar rules for insert vs delete, delete vs delete (including overlapping ranges). Real OT for rich text is complex, which is why teams use a tested library rather than writing their own.

**Why a central server makes OT easier.** With a server that orders all ops, each client only needs to transform against the server's sequence. This is the model used by Google Docs-style systems (the Jupiter algorithm and its descendants). Peer-to-peer OT without a server is much harder to get right.

**CRDTs, the alternative.** In a CRDT, every character gets a unique, ordered id (for example `(counter, siteId)`), and inserts say "put this after character id X" instead of "at position 3". Deletes mark a character as a tombstone. Because ids never change, operations commute: apply them in any order and you get the same result. Examples: RGA, Yjs, Automerge.

| | OT | CRDT |
|---|---|---|
| Needs central ordering | Usually yes | No; works peer to peer |
| Metadata overhead | Low | Higher: per-character ids, tombstones |
| Offline and long divergence | Works but transforms grow costly | Natural fit |
| Maturity for rich text | Used by Google Docs, many editors | Yjs and Automerge are widely used now |
| Server role | Orders and transforms | Relays and stores; can be "dumb" |

**What I'd choose:** for a Google Docs-like product with a central server, OT with a single owner per document is a proven, efficient choice. If offline-first and peer-to-peer are big requirements, a CRDT like Yjs is attractive. Either way, I would use a library and spend design time on the system around it.

### Deep dive 2: the session server and ordering

**Why one owner per document?** A document's ops must be totally ordered. If two servers both accept ops for `d_123`, they would assign conflicting revision numbers. A single owner removes this problem without distributed consensus on every keystroke.

**How to make ownership safe:**

1. The router uses a coordination service. A server acquires a **lease** on `d_123` (for example 10 seconds, renewed every 3 seconds).
2. Each write to the operation log is a **conditional write**: "write revision 4522 only if 4522 does not exist". If a stale owner (one whose lease expired but who does not know it yet, for example after a long GC pause) tries to write, it fails. This is a form of **fencing**.
3. When a new owner takes over, it loads the latest snapshot and ops, then accepts connections. Clients reconnect and resend unacked ops with their `clientSeq`; duplicates are detected and acked without reapplying.

**Hot documents.** A document with 100 editors and 10,000 viewers (for example a live all-hands notes doc) concentrates load on one server. Options: cap editors; serve viewers from read-only fan-out replicas that subscribe to the owner's op stream; rate limit presence updates heavily.

### Deep dive 3: storage, snapshots and history

- **Write path:** each op is appended to the log before acking. With a wide-column store and a single partition per document, appends are fast (single-digit ms). To reduce write amplification, the session server can group ops from 20 ms into one log write.
- **Snapshot:** every 500 ops or 5 minutes, the session server writes the full document to object storage with its revision number, and updates `latest_snapshot_revision`.
- **Load:** read snapshot, then range-scan ops from `snapshot_rev + 1` to latest. Bounded work.
- **History UI:** group ops into "sessions" by author and time gaps (for example 5 minutes of inactivity ends a group). Show each group as a version. Restoring a version creates a new op that transforms the current document into the old content, so restore is itself an edit and can be undone.
- **Retention:** keep full op detail for 30 days; beyond that keep only hourly or daily snapshots.

### Deep dive 4: offline editing and reconnect

1. Client goes offline. The user keeps typing. Ops pile up locally (persisted in IndexedDB in the browser, so a closed tab does not lose them).
2. On reconnect, client sends its pending ops with the old `baseRevision`, say 4500. Server is now at 4700.
3. Server transforms the pending ops against ops 4501 to 4700, applies them, and sends back ops 4501 to 4700 for the client to transform its local state against.
4. If the gap is huge (for example 50,000 ops), transforming is expensive. Practical limits: if the client has been offline too long, show a "your offline changes" diff and let the user merge, or apply with a warning.

This is where CRDTs shine, because merging after long divergence is just "apply all ops".

## 7. Scaling and bottlenecks

**Connections.** 1.5 crore WebSockets across hundreds of gateway servers. Gateways are stateless relays; session servers hold document state. Separate the two so you can scale them independently.

**Session servers.** Each holds a few thousand open documents in memory. 1 crore open documents / 5,000 per server = 2,000 session servers (assumption). Documents with no activity for 10 minutes are unloaded after a final snapshot.

**Routing.** Consistent hashing on doc_id gives each session server a share. On scale-up, only a fraction of docs move. Use leases to make moves safe.

**Operation log.** 6 million writes/s at peak, but batched per document per 20 ms, so maybe 1 million batched writes/s. A wide-column store spread across many nodes handles this. Partition by doc_id.

**Hot documents.** Cap editors, separate viewer fan-out, throttle presence.

**Multi-region.** A document's owner lives in one region, ideally near most of its editors. A user in Mumbai editing a doc owned in us-east sees about 200 ms extra latency for remote edits, but their own typing is still instant because it is applied locally first. Move ownership to the region where most editors are.

**Caching.** Snapshot reads for opening documents can be cached in a CDN-like cache keyed by (doc_id, revision), since a given revision is immutable.

## 8. Reliability and failure handling

| Failure | What users see | Handling |
|---|---|---|
| WebSocket drops | "Reconnecting..." banner; typing still works locally | Client reconnects with backoff, resends pending ops with clientSeq for dedup. |
| Session server crashes | 5 to 10 s pause | Lease expires; a new owner loads snapshot + log; clients reconnect. Acked ops are in the log, so none are lost. |
| Operation log slow | Acks slow; local typing unaffected | Client keeps buffering. Show "Saving..." Server applies backpressure. |
| Network partition: old owner thinks it still owns | Risk of split brain | Conditional writes on revision fence out the stale owner. |
| Bug in transform causes divergence | Users see different text | Clients periodically send a checksum of their document; server compares. On mismatch, force the client to reload from the server's state. |
| Permission revoked mid-session | User should be cut off | ACL change event goes to the session server, which closes that user's connection. |

The key principle: **the user's typing is never blocked by the network.** Local-first application plus a durable server log protects both responsiveness and safety.

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Why |
|---|---|---|---|
| Merge algorithm | OT with central server | CRDT (Yjs) | Efficient, proven with a central server; CRDT better for offline-first |
| Ordering | One owner per doc with lease | Consensus per op | Consensus on each keystroke is too slow |
| Transport | WebSocket | Long polling / SSE | Two-way, low latency; fall back to long poll when blocked |
| Storage | Op log + snapshots | Store only latest doc | Need history, recovery and incremental loading |
| Op log store | Wide-column (Bigtable/Cassandra) | Relational | Append-heavy, partition by doc |
| Presence | In memory, not stored | Store in DB | Ephemeral; losing it is harmless |
| Local application | Optimistic, apply first | Wait for server | Typing must feel instant |

## 10. Follow-up questions

**1. Why not just lock the paragraph someone is editing?**
Locks feel bad: you click into a paragraph and cannot type because someone else is there. Locks also get stuck when a user's connection drops. Merging concurrent edits gives a much better experience. Some older tools did use section locks; modern editors avoid them.

**2. How do you implement comments that stay attached to the right text?**
Store a comment with an anchor range. When ops are applied, transform the anchor positions like cursors. With a CRDT, anchor to character ids, which never move. If the anchored text is deleted, mark the comment as "orphaned" and show it in the sidebar.

**3. How do you implement undo?**
Undo should undo **my** last change, not someone else's. Keep a per-user undo stack of the inverse of each op. When I undo, take the inverse of my last op, transform it against all ops that came after it from other users, and send it as a new op.

**4. How do you support 10,000 viewers of a live document?**
Viewers do not send ops. Put them on a separate broadcast tier: the session server publishes the op stream to a pub/sub topic for that doc, and viewer gateways fan out to viewers. Viewers get updates a little later, which is fine.

**5. How do you detect that two clients diverged?**
Each op ack includes a hash of the server document at that revision. Clients compute their own hash after applying the same revision and compare. On mismatch, reload. Log these events; they indicate a transform bug.

**6. How would you add "suggestion mode"?**
Suggestions are ops tagged as suggestions and stored with metadata. They render differently (coloured, struck through). Accepting a suggestion turns it into a normal op; rejecting removes it. They still need transformation like any op.

**7. What if the document is huge, like a 500-page book?**
Load and render in pages or sections. Use a tree-based document model (a rope or a piece table, data structures that make inserts in the middle cheap) instead of one big string. Ops still address positions, but the editor applies them efficiently.

**8. How does access control work in the session?**
Check ACL when the WebSocket connects. The session server caches the role. On ACL changes, the doc service publishes an event so the session server can downgrade or disconnect. Viewers' ops are rejected even if sent.

## 11. Common mistakes

- Proposing "last writer wins on the whole document". This loses edits constantly.
- Sending raw positions and applying them on every client without transformation.
- Waiting for the server before showing the user's own keystroke.
- Letting any server accept ops for any document, so there is no single order.
- Storing only the latest document, so there is no history and no way to recover.
- Storing every keystroke forever with no snapshots, so opening a document replays millions of ops.
- Treating presence as durable data.
- Spending 25 minutes on OT maths and having no architecture at the end. Explain the idea with one example and move on.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0 to 5 | Clarify: rich text vs plain, editors per doc, offline, history, comments. |
| 5 to 9 | Estimates: concurrent docs, ops per second, connections, storage of ops vs snapshots. |
| 9 to 13 | APIs: REST for docs, WebSocket messages for op, ack, broadcast, presence. |
| 13 to 17 | Data model: docs, ACL, op log, snapshots. |
| 17 to 25 | Architecture: gateway, router, session server owning each doc, log, snapshots. Walk the typing flow. |
| 25 to 35 | Deep dive: the "cat" example showing divergence and OT fix; mention CRDT and compare. Then ownership with leases and fencing. |
| 35 to 40 | Offline, scaling, hot documents, failures. |
| 40 to 45 | Trade-offs and follow-ups. |

## Practise it

1. Work the "cat" example on paper, both without and with transformation. Then try an insert vs delete case on your own: document "abcdef", A deletes positions 1 to 3, B inserts "X" at position 4.
2. Explain the difference between OT and CRDT to a friend in 90 seconds.
3. Draw the architecture and point to where a single order of ops is created. Explain what happens if that server dies.
4. Write the WebSocket message formats from memory.
5. Answer out loud: "A user was offline for 3 hours and made 2,000 edits. What happens when they reconnect?"
6. Do a timed mock. Stop yourself at minute 30 if you are still on transformation rules and move to scaling.
