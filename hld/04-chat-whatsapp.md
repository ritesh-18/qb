# 04 · Chat system (WhatsApp)

**Asked at:** Meta, Amazon, Microsoft, Uber, Swiggy, Atlassian, Sharechat · **Level:** SDE-2 · **Time:** 45 to 60 minutes

---

## What the interviewer is looking for

Chat is one of the most popular HLD questions because it covers several hard topics at once:

- **Real-time delivery**: persistent connections (WebSockets), and how a message finds the server holding the receiver's connection.
- **Offline users**: storing messages and delivering them when the user comes back.
- **Ordering and delivery receipts**: single tick (sent), double tick (delivered), blue ticks (read).
- **Group chat fan-out**: a message to a 1,000-member group.
- **Storage at very large write volume**: billions of messages a day.
- **Presence** ("online", "last seen") without melting the servers.

A good story to frame it: think about New Year's Eve at midnight in India. Crores of people send "Happy New Year" to family groups in the same few minutes. Traffic can be many times the normal level. A chat design that only works at average load fails on exactly the night everyone cares about. Mention this spike when you discuss peak estimates.

---

## 1. Clarify requirements

### Questions to ask

1. One-to-one chat only, or groups too? Maximum group size?
2. Text only, or images, video, voice notes, documents?
3. Delivery and read receipts? Typing indicators? Online/last seen?
4. Multi-device (phone + web + desktop at the same time)?
5. End-to-end encryption required?
6. How long do we store messages on the server? (WhatsApp historically deletes messages from the server after delivery; Slack/Teams keep them forever.)
7. Scale: daily active users, messages per user per day?

### Functional requirements (agreed)

- One-to-one chat and group chat (up to 1,000 members).
- Text messages, plus media (images, video, documents) via upload.
- Sent, delivered and read receipts.
- Online status and last seen.
- Offline delivery: messages wait until the receiver reconnects.
- Push notifications for users who are not connected.
- Multi-device support (a phone and up to 4 linked devices).
- Chat history sync for a new device (limited).

### Non-functional requirements

- **Scale**: 50 crore (500 million) DAU (assumption).
- **Latency**: message delivered to an online receiver within 200 to 500 ms (same region).
- **Ordering**: messages within a conversation appear in the same order for all participants.
- **Durability**: a message accepted by the server (single tick) must never be lost.
- **Availability**: 99.99%. Chat is critical communication.
- **Consistency**: per-conversation ordering; eventual consistency is fine for presence and last seen.

### Out of scope

- Voice and video calls (separate design using WebRTC and TURN servers).
- Status/Stories, payments, business APIs.
- Detailed end-to-end encryption protocol (mention the Signal protocol only at a high level).

---

## 2. Back-of-the-envelope estimates

Assumptions:

- 50 crore DAU.
- 40 messages sent per user per day (1:1 and group combined).
- Average text message payload 100 bytes; with metadata about 300 bytes stored.
- 10% of messages have media, average 200 KB after compression.
- Average group has 20 members; 30% of messages go to groups.

**Message write rate**

- 50 crore × 40 = 2,000 crore (20 billion) messages per day.
- 20,000,000,000 ÷ 86,400 ≈ **2.3 lakh (230,000) messages per second** average.
- Peak (evening, festivals, New Year): assume 5x → **about 11.5 lakh (1.15 million) per second**.

**Deliveries (fan-out)**

- 70% are 1:1 → 1 delivery each.
- 30% are groups → about 19 deliveries each.
- Deliveries per message ≈ 0.7 × 1 + 0.3 × 19 = 0.7 + 5.7 = 6.4.
- Deliveries per second average ≈ 2.3 lakh × 6.4 ≈ **15 lakh (1.5 million) per second**.

**Connections**

- If 30% of DAU are connected at peak: 15 crore (150 million) concurrent WebSocket connections.
- If one chat server holds 1 lakh connections (assumption; well-tuned servers can hold more), we need about **1,500 connection servers**. With headroom, about 2,000.

**Storage**

- Text: 20 billion × 300 bytes = 6 TB per day. If we keep messages for 30 days until delivered/synced: 180 TB. With 3x replication, about 540 TB.
- Media: 2 billion media messages per day × 200 KB = 400 TB per day. That goes to object storage, kept until all recipients download, plus a retention window.
- If the product keeps history forever (like Slack), text alone is 6 TB × 365 ≈ 2.2 PB per year before replication. That's why "how long do we store messages?" is a key clarifying question.

**Bandwidth**

- Text deliveries: 15 lakh/s × 300 bytes ≈ 450 MB/s, fine.
- Media goes through the CDN, not the chat servers.

**What the numbers tell us**

- Very high write volume → a wide-column store (Cassandra/ScyllaDB/HBase), partitioned by conversation.
- 15 crore connections → a dedicated connection tier and a way to find which server holds which user.
- Media is the bulk of bytes → upload directly to object storage, serve via CDN.

---

## 3. API design

Two kinds of interface: a persistent WebSocket for real-time messages, and REST for everything else.

### WebSocket connection

```
GET wss://chat.example.com/ws
Authorization: Bearer <token>
X-Device-Id: d_abc
```

### Messages over the WebSocket (JSON shown; production would use a compact binary format like Protobuf)

Client sends a message:

```json
{
  "type": "send",
  "client_msg_id": "c_7f3a91",      // generated by client, used for dedupe and retries
  "conversation_id": "conv_91a",
  "body": { "text": "Reaching in 10 min" },
  "sent_at_client": 1766471458123
}
```

Server acknowledges (single tick):

```json
{ "type": "ack", "client_msg_id": "c_7f3a91", "message_id": "m_01JFH...", "seq": 1842, "server_ts": 1766471458201 }
```

Server delivers to receiver:

```json
{ "type": "message", "conversation_id": "conv_91a", "message_id": "m_01JFH...", "seq": 1842,
  "sender_id": "u_1", "body": { "text": "Reaching in 10 min" }, "server_ts": 1766471458201 }
```

Receiver acknowledges delivery and later read:

```json
{ "type": "delivered", "conversation_id": "conv_91a", "up_to_seq": 1842 }
{ "type": "read", "conversation_id": "conv_91a", "up_to_seq": 1842 }
```

Other events: `typing`, `presence`, `receipt` (server tells sender "delivered/read up to seq N").

### REST endpoints

```
GET  /v1/conversations?cursor=...                     → list of chats with last message, unread count
GET  /v1/conversations/{id}/messages?before_seq=1842&limit=50  → history page
POST /v1/conversations                                → create group { name, member_ids }
POST /v1/conversations/{id}/members                   → add members
POST /v1/media/upload-url  { "content_type": "image/jpeg", "size": 240000 }
     → { "upload_url": "https://storage.../presigned", "media_id": "med_9" }
GET  /v1/sync?since_cursor=...                        → messages missed while offline
```

---

## 4. Data model

### Messages (Cassandra / ScyllaDB)

Table `messages`:

| Column | Role |
|---|---|
| `conversation_id` | Partition key (with a time bucket for very active groups: `(conversation_id, month)`) |
| `seq` | Clustering key, ascending; per-conversation sequence number |
| `message_id` | Globally unique (Snowflake-style) |
| `sender_id` | |
| `client_msg_id` | For dedupe |
| `type` | text, image, video, system |
| `body` | Text or encrypted blob |
| `media_ref` | Object storage key, if any |
| `server_ts` | |

Why partition by conversation: loading a chat is one partition read in order of `seq`. Very large or very old conversations are split with a time bucket so partitions don't grow without limit.

### Conversations and members (Postgres or Cassandra)

`conversations(conversation_id PK, type [direct|group], name, created_at, last_seq)`

`members(conversation_id, user_id, role, joined_at)` with a reverse table `user_conversations(user_id, conversation_id, last_read_seq, last_delivered_seq, muted)`.

For direct chats, `conversation_id` can be derived deterministically, for example `hash(min(u1,u2), max(u1,u2))`, so there's never a duplicate 1:1 conversation.

### Per-user inbox / pending deliveries

`inbox(user_id, device_id, conversation_id, seq)` → the messages not yet delivered to that device. Deleted after delivery ack. This is what makes offline delivery work.

### Session registry (Redis)

`session:{user_id} → { device_id: gateway_server_id, ... }` with a TTL refreshed by heartbeats.

### Presence (Redis)

`presence:{user_id} → last_active_ts`, TTL about 60 seconds.

### Why these stores

- Cassandra/ScyllaDB for messages and inbox: huge write throughput, partition-ordered reads, tunable consistency, multi-datacentre replication. (Discord has written publicly about storing messages in Cassandra and later moving to ScyllaDB.)
- Redis for sessions and presence: tiny, hot, short-lived data.
- Postgres is fine for group metadata if the group count is moderate; Cassandra if it's huge.

---

## 5. High-level architecture

```mermaid
flowchart LR
    A[Client A] <-- WebSocket --> G1[Gateway server 1]
    B[Client B] <-- WebSocket --> G2[Gateway server 2]
    G1 --> CS[Chat service]
    G2 --> CS
    CS --> SEQ[Sequencer<br/>per conversation]
    CS --> MDB[(Messages<br/>Cassandra)]
    CS --> IN[(Inbox / pending)]
    CS --> SR[(Session registry<br/>Redis)]
    CS -- route to gateway --> K[[Kafka / internal bus<br/>per-gateway topics]]
    K --> G2
    CS --> GF[Group fan-out workers]
    GF --> K
    CS --> PN[Push notification service]
    PN --> FCM[FCM / APNs]
    A -- media upload --> OS[(Object storage)]
    OS --> CDN[CDN]
    CDN --> B
    PR[Presence service] <--> SR
```

### Flow 1: A sends a 1:1 message to B (B online)

1. A's app sends `send` over its WebSocket to gateway G1.
2. G1 forwards to the chat service (stateless, behind G1).
3. Chat service dedupes by `(sender, client_msg_id)`, assigns the next `seq` for the conversation, and writes the message to Cassandra (durable write with quorum).
4. Chat service sends `ack` back to A via G1. A shows a single tick.
5. Chat service writes an inbox entry for each of B's devices.
6. It looks up `session:B` in Redis → B's phone is on G2.
7. It publishes the message to G2's queue (or calls G2 directly over gRPC).
8. G2 pushes the message down B's WebSocket.
9. B's app sends `delivered up_to_seq 1842`. Chat service deletes the inbox entry, updates `last_delivered_seq`, and sends a `receipt` to A. A shows double ticks.
10. When B opens the chat, it sends `read`. A sees blue ticks.

### Flow 2: B is offline

Steps 1 to 5 are the same. In step 6 there's no session. The chat service calls the push notification service, which sends an FCM/APNs notification ("New message from A"). When B opens the app, it connects, calls sync, and gets everything in its inbox, ordered by conversation and seq.

### Flow 3: A sends an image

1. A asks for an upload URL, uploads the encrypted image directly to object storage.
2. A sends a normal message with `media_ref` and a small thumbnail (a few KB) inline.
3. B receives the message and downloads the full image from the CDN when needed.

---

## 6. Deep dives

### Deep dive 1: connection management and routing

**Why WebSockets?** The server needs to push messages to clients instantly. Options:

| Approach | How | Verdict |
|---|---|---|
| Short polling | Client asks every few seconds | Wasteful, slow, drains battery |
| Long polling | Client asks; server holds the request until there's data | Works, but reconnect overhead per message |
| Server-Sent Events | One-way server to client stream over HTTP | Fine for feeds; chat needs two-way |
| WebSocket | Persistent two-way TCP connection | Standard choice for chat |
| MQTT | Lightweight pub/sub protocol popular on mobile | Also a good choice; Facebook Messenger has reportedly used MQTT |

**Gateway servers** only hold connections. They're thin: authenticate, keep the socket alive with heartbeats (every 30 seconds or so, so mobile networks don't silently drop idle connections), forward messages to the chat service, and push down messages they receive. Keeping them simple means we can scale them and deploy them separately.

**Routing**: the session registry in Redis maps user devices to gateway IDs. Each gateway subscribes to its own topic (for example, a Redis pub/sub channel or a Kafka partition) and receives messages destined for its connected users.

**Load balancing**: an L4 load balancer spreads new connections. If a gateway dies, its clients reconnect (with randomised backoff, to avoid a reconnect storm) to another gateway, which updates the registry.

**Deploys**: you can't restart 2,000 gateways at once without 15 crore reconnects. Drain gradually: stop accepting new connections, ask clients to reconnect elsewhere over a few minutes.

### Deep dive 2: ordering, sequence numbers and exactly-once display

Clocks on phones are wrong and different servers have different clocks, so timestamps can't define order.

- Use a **per-conversation sequence number** assigned by the server. Messages are displayed by `seq`.
- How to assign it: route all writes for a conversation to the same chat service instance (consistent hashing on `conversation_id`), which keeps an in-memory counter backed by the conversation's `last_seq` in the database. Or use an atomic increment in Redis (`INCR seq:{conversation_id}`). Or a lightweight transaction in Cassandra (slower).
- **Gaps** tell the client something is missing. If B has seq 1840 and receives 1842, it asks for 1841 via sync.
- **Duplicates**: the client retries a send if it doesn't get an ack within a few seconds. The server dedupes on `(sender_id, client_msg_id)` and returns the original `message_id` and `seq`. The receiver dedupes on `message_id`. So the user sees each message exactly once, even though the network delivered it at least once.
- **Global order across conversations** isn't needed. That's what makes this scalable.

### Deep dive 3: group messages and fan-out

A message to a group of N members needs N−1 deliveries.

**Fan-out on write (write to every member's inbox)**

- On send, write the message once to `messages`, and an inbox pointer for each member device.
- Pro: each user's sync is a simple read of their own inbox.
- Con: a 1,000-member group means 1,000+ inbox writes per message.

**Fan-out on read (members pull from the group's message log)**

- Store the message once. Each member tracks `last_delivered_seq` per group; on sync, read `messages where conversation_id = g and seq > last_seq`.
- Pro: one write per message.
- Con: on reconnect, a user in 200 groups has to check 200 partitions.

**Hybrid (chosen)**: store the message once (no duplicate bodies). For **online** members, push directly via their gateways (fan-out done by workers asynchronously so the sender's ack isn't delayed). For **offline** members, store a lightweight pointer `(user_id, conversation_id, seq)`, or just rely on `last_delivered_seq` per conversation plus a per-user "conversations with new messages" set. Group sizes are capped (1,000), which keeps fan-out bounded. For very large broadcast channels (lakhs of followers), use pure fan-out on read.

**Group receipts**: "delivered" and "read" for groups is computed per member. Show the sender "read by all" when every member's `last_read_seq` passes the message. Store per member, aggregate lazily when the sender opens "message info".

### Deep dive 4: presence and last seen

Naive approach: every time a user comes online or goes offline, notify all their contacts. With 15 crore online users each having hundreds of contacts, that's a huge, mostly useless fan-out.

Better:

- Presence is **pull-based and lazy**. Store `presence:{user_id} = last_active_ts` in Redis with a TTL, refreshed by heartbeats.
- When A opens the chat with B, A's app subscribes to B's presence. Only then does the server push B's online/offline changes to A, and only while A has that chat open.
- Throttle presence updates (at most one every few seconds per user).
- "Last seen" is just the last heartbeat timestamp, respecting B's privacy settings.
- Typing indicators are sent only to users with that chat open, are not stored, and are dropped under load.

### Multi-device and end-to-end encryption (brief)

- Each device has its own inbox and its own delivery ack. A message is "delivered" when at least one of the recipient's devices acks.
- With end-to-end encryption (Signal protocol), the server stores only encrypted blobs and can't read content. The sender encrypts separately for each recipient device. This means group messages to 1,000 members with 3 devices each mean many encryptions (in practice, sender keys make this efficient). The server design stays similar; it just stores opaque bytes.

---

## 7. Scaling and bottlenecks

| Component | Scaling approach |
|---|---|
| Gateways | Horizontal, by number of connections; tune OS limits (file descriptors), use event-driven servers (Netty, Erlang/BEAM; WhatsApp is famously built on Erlang) |
| Chat service | Stateless, or sharded by `conversation_id` for sequencing |
| Messages DB | Cassandra cluster partitioned by conversation; add nodes linearly |
| Hot conversations | A very active group is a hot partition; time-bucket the partition key, cache recent messages |
| Session registry | Redis Cluster sharded by `user_id` |
| Fan-out workers | Kafka partitioned by `conversation_id` to keep ordering per group |
| Push notifications | Batch calls to FCM/APNs; collapse multiple messages into one notification ("5 new messages") |
| Media | Direct upload to object storage, CDN for downloads, compress on client |
| Multi-region | Users are connected to the nearest region. A conversation has a home region for sequencing; cross-region messages are forwarded |

**New Year spike**: pre-scale gateways and chat services, raise Kafka partition counts beforehand, and shed non-essential load (presence updates, typing indicators, read receipts can be delayed or batched) to keep the core message path fast.

---

## 8. Reliability and failure handling

| Failure | What happens | Handling |
|---|---|---|
| Gateway crashes | Its users lose connection | Clients reconnect with jittered backoff to another gateway; sync fills any gap via `seq` |
| Chat service instance crashes after DB write, before ack | Client doesn't get ack | Client retries with same `client_msg_id`; server dedupes and returns the stored message |
| Cassandra node down | Some replicas unavailable | Replication factor 3, write and read with quorum; hinted handoff |
| Redis session registry loses data | Server doesn't know where users are | Clients re-register on next heartbeat; meanwhile, messages go to inbox and push notifications |
| Message routed to a gateway the user just left | Delivery fails | Message stays in inbox; delivered on next sync |
| Push provider down | Offline users not notified | Messages still in inbox; delivered when users open the app |
| Region outage | Users in that region disconnected | DNS failover; data replicated across regions; some in-flight messages may be delayed but not lost since they were durably written before ack |

Key principle: **ack only after durable write**. The single tick is a promise.

---

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Trade-off |
|---|---|---|---|
| Transport | WebSocket | MQTT, long polling | Two-way, widely supported; MQTT lighter on battery |
| Message store | Cassandra/ScyllaDB by conversation | HBase, DynamoDB, sharded MySQL | Write throughput and ordered partition reads |
| Ordering | Per-conversation seq from server | Client timestamps, global sequence | Correct within chat, scalable; no global order |
| Group fan-out | Hybrid: store once, push to online, pointers for offline | Pure write or pure read fan-out | Bounded writes, fast sync |
| Presence | Lazy subscription | Broadcast to all contacts | Huge savings; slightly delayed presence |
| Retention | Delete after delivery (+ short window) | Keep forever | Storage and privacy vs server-side history |
| Delivery | At-least-once + client dedupe | Exactly-once | Simpler and robust |

---

## 10. Follow-up questions

**Q1. How does a user's new laptop get their chat history?**
Option one (WhatsApp-like with E2E): the phone sends an encrypted history bundle to the new device. Option two (server-stored history): the new device pages through `GET /messages` per conversation. Limit the initial sync to recent messages and fetch older ones on scroll.

**Q2. How do you implement "delete for everyone"?**
Send a special `revoke` message referencing the original `message_id`. Clients that have it replace it with "This message was deleted". The server deletes the stored body. Offline clients get the revoke in order, after the original.

**Q3. How would you support a 1 lakh member broadcast channel?**
Don't fan out on write. Store messages once; followers pull on open. Push notifications are sent in throttled batches, or only a summary notification.

**Q4. How do you search messages?**
With end-to-end encryption, search happens on the device (local SQLite index). Without it, index messages into Elasticsearch partitioned by user, but that's a big cost at 20 billion messages per day, so many products only index recent or business chats.

**Q5. What if two people send a message at the same moment?**
Both go to the same sequencer for that conversation, which serialises them. Both clients display them in `seq` order, so everyone sees the same order.

**Q6. How do you handle a user on a flaky 2G/3G connection?**
Small binary payloads, compression, client-side outbox with retries, resumable media uploads, and sync based on the last `seq` so reconnecting costs only the missed messages.

**Q7. How do you keep spam out?**
Rate limit messages per user (especially to non-contacts), detect mass forwarding (WhatsApp limits forwarding to reduce misinformation spread), reputation scores per account, report and block.

**Q8. How many Kafka partitions or Redis channels for gateway routing?**
One logical channel per gateway (about 2,000). Kafka with 2,000 partitions is manageable; alternatively, direct gRPC from chat service to gateway, with the registry giving the address.

---

## 11. Common mistakes

1. Using HTTP polling with no discussion of persistent connections.
2. Ordering by client timestamp.
3. Acking the sender before the message is durably stored.
4. No plan for offline users and reconnect sync.
5. Writing full message copies to every group member's inbox without considering group size.
6. Broadcasting presence to all contacts.
7. Pushing media through the chat servers instead of object storage and CDN.
8. Forgetting multi-device and retries, which cause duplicates.

---

## 12. How to run the 45 minutes

| Minute | What to do |
|---|---|
| 0 to 5 | Clarify features: 1:1, groups, receipts, media, presence, retention |
| 5 to 10 | Estimates: messages/sec, deliveries/sec, connections, storage |
| 10 to 14 | API: WebSocket events, REST endpoints |
| 14 to 18 | Data model: messages by conversation and seq, inbox, session registry |
| 18 to 26 | Architecture; walk 1:1 online, offline, media flows |
| 26 to 32 | Deep dive: connections and routing |
| 32 to 37 | Deep dive: ordering, dedupe, receipts |
| 37 to 41 | Deep dive: groups and presence |
| 41 to 45 | Failures, New Year spike, summary |

---

## Practise it

1. Draw the 1:1 message sequence (send, ack, deliver, delivered receipt, read receipt) as a sequence diagram from memory.
2. Calculate connection servers needed for 5 crore, 15 crore and 30 crore concurrent users at 1 lakh connections per server.
3. Explain out loud why timestamps can't be used for ordering, and what you use instead, in under 90 seconds.
4. Role-play the failure: "the chat service crashed after writing to the DB but before sending the ack". Walk through what the client and server do.
5. Variation drill: design Slack instead (channels, history forever, search, threads). List 5 things that change.
