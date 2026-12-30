# 089 · Chat service rooms: Solution and analysis

## Why interviewers ask this

- **Chat is the most common "design an app" question**, and the LLD version tests the parts that are hard to get right: unread counts, read receipts, pagination that doesn't skip or repeat messages, and soft deletes.
- **Every choice has a real-world consequence.** WhatsApp's blue ticks are read receipts. Slack's bold channel names are unread counts. "Load older messages" is cursor pagination. These features exist in every messaging product, and their bugs are very visible.
- **It sets up the system design follow-up.** Once the in-memory model is clear, interviewers move to WebSockets, fan-out, storage partitioning and delivery guarantees.

**At SDE-2 level, they expect you to:** model rooms, members and messages cleanly, use a per-member read pointer (not a per-message "read by" set), explain why cursors beat offsets, and discuss how this becomes a distributed service.

## The key idea

**Messages get a sequence number per room, and each member has one read pointer.**

```
 room 'general'   seq:  1     2     3     4     5
                        ana   ana   ben   ana   cy

 read pointers:   ana → 4    ben → 3    cy → 5

 unread(ben) = messages with seq > 3 not written by ben = [4, 5] → 2
 readBy(3)   = members other than ben with pointer >= 3 = [ana, cy]
```

One number per member gives you unread counts, "read up to here" markers and read receipts. Storing a "read by" set on every message costs O(members) per message and is much harder to keep consistent.

**Cursors point at a message, not at a position from the end.**

```
 page 1 (newest 3): [5 6 7]   nextCursor = "before 5"
 new message 8 arrives
 page 2:            [2 3 4]   ← still correct, because the cursor says "before seq 5"
 with an offset (skip 3, take 3) page 2 would be [3 4 5]: message 5 shown twice
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | rooms, members, send, history | A `Room` with an array of messages (index = seq − 1) and a `Map` of members (keeps join order). Return copies. |
| L2 | unread, read receipts, total unread | A `lastRead` pointer per member. Joining sets it to the latest message. Sending advances the sender's pointer. Pointers only move forward. |
| L3 | cursor pages, edit/delete, typing | Opaque cursors encoding "before seq N". Soft deletes keep the seq. Typing is a timestamp per user, expired lazily against the injected clock. |

### Why soft delete?

If you removed the message from the array, every later `seq` would shift, cursors would break, and read pointers would point at the wrong message. A tombstone (`deleted: true`, empty text) keeps the numbering stable, lets clients show "This message was deleted", and still frees the content. WhatsApp, Slack and Teams all show tombstones.

### Why opaque cursors?

If clients build cursors themselves (for example `?before=5`), you can never change the format. Encoding them (here base64url of `before:5`) tells clients "don't look inside". Later you can change it to include a timestamp, a shard id or a signature without breaking anyone. Validating on decode (`BAD_CURSOR`) stops clients from passing junk.

### Typing indicators are ephemeral

Typing state is never stored durably. A client sends "typing" every few seconds while the user types, and the server forgets it after a TTL (time to live). Expiring lazily when someone asks (`typingUsers`) avoids timers. Clearing it on send avoids "ana is typing…" showing after ana's message has appeared.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
send(roomId: string, userId: string, text: string): Message {
  const room = this.room(roomId);
  const member = this.member(room, roomId, userId);          // NOT_MEMBER
  if (text.trim() === '') throw new ChatError('EMPTY', 'message is empty');
  const msg = { roomId, seq: room.messages.length + 1, userId, text, sentAt: this.now() };
  room.messages.push(msg);
  member.lastRead = msg.seq;                                  // you've read your own message
  room.typing.delete(userId);
  return { ...msg };
}

unreadCount(roomId: string, userId: string): number {
  const room = this.room(roomId);
  const { lastRead } = this.member(room, roomId, userId);
  let n = 0;
  for (let i = lastRead; i < room.messages.length; i++) {
    const m = room.messages[i]!;
    if (m.userId !== userId && !m.deleted) n++;
  }
  return n;
}

page(roomId, userId, { limit, cursor }) {
  const before = cursor === undefined ? room.messages.length + 1 : decodeCursor(cursor);
  const endIdx = Math.min(before - 1, room.messages.length);
  const startIdx = Math.max(0, endIdx - limit);
  return { messages: room.messages.slice(startIdx, endIdx).map((m) => ({ ...m })),
           nextCursor: startIdx > 0 ? encodeCursor(startIdx + 1) : null };
}
```

## Complexity

Let `m` be the messages in a room, `u` the members, and `k` the unread messages.

| Operation | Time | Notes |
| --- | --- | --- |
| `send`, `join`, `leave`, `markRead`, `edit`, `delete` | O(1) | Array index by seq. |
| `history` | O(m) | Copies everything. Use `page` in real clients. |
| `page` | O(limit) | Direct slice by index. |
| `unreadCount` | O(k) | Scans only after the pointer. A cached counter makes it O(1). |
| `readBy` | O(u log u) | Sorting members. |
| `typingUsers` | O(typing users) | |
| Space | O(m + u) per room | |

## Common mistakes

1. **A "read by" set per message.** It's O(members × messages) memory and makes "mark all read" O(m).
2. **Counting your own messages as unread,** or not advancing your pointer when you send.
3. **Making old messages unread for new members.** Someone joining a busy channel shouldn't see 10,000 unread.
4. **Letting `markRead` move the pointer backwards.** Two devices racing ("phone read up to 50", then a late "laptop read up to 40") would resurrect unread messages.
5. **Offset pagination.** New messages shift every page, causing duplicates or gaps.
6. **Hard deletes that renumber messages,** breaking cursors and read pointers.
7. **Typing state that never expires** because the client closed without sending "stopped typing".
8. **Returning internal message objects,** so a caller can edit history without going through `edit`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| send and history | Seq numbers, timestamps from the injected clock, order. |
| members and joining twice | Idempotent join, leave return value. |
| only members can send or read | Access control, including after leaving. |
| rooms and empty messages | `ROOM_EXISTS`, `NO_ROOM`, `EMPTY`. |
| history returns copies | Mistake 8. |
| unread counts | Mistake 2. |
| markRead forward only | Mistake 4, clamping and the default. |
| new member | Mistake 3. |
| readBy | Receipts exclude the author, `NO_MESSAGE`. |
| totalUnread | Aggregation across rooms. |
| pages with cursors | Mistake 5: a new message during scrolling doesn't shift older pages. |
| bad cursors and limits | Validation of opaque cursors. |
| edits | Author-only, `editedAt`. |
| soft delete | Mistake 6, tombstones aren't unread, can't edit a deleted message. |
| typing TTL | Mistake 7, viewer exclusion, cleared on send. |

## How to test

```bash
cd practice/sde
npm test -- 089
npx vitest 089                  # watch mode
npx vitest run 089 -t "L2"      # one level
npm run test:solution -- 089
```

## Follow-up questions to expect

- **"How do messages reach other users in real time?"** Each client keeps a WebSocket open to a gateway server. When a message is saved, publish it to the room's channel (Redis pub/sub, Kafka, or a dedicated fan-out service). Every gateway with a member of that room forwards it. Slack and Discord both use gateway servers with a separate fan-out layer.
- **"How do you store billions of messages?"** Partition by room id, cluster by seq (or a time-ordered id like a Snowflake or ULID). Cassandra or ScyllaDB is a common choice: Discord famously stores messages partitioned by channel and time bucket. Reading a page is then one sequential range read.
- **"How do you assign seq numbers when many servers write to one room?"** Either route each room to one owner (one writer per room gives a natural order), or use a per-room counter in a strongly consistent store, or use time-based ids and accept occasional reordering within a few milliseconds.
- **"Huge rooms (100,000 members)?"** Don't compute read receipts for everyone: show counts ("seen by 1,203") or only for small groups. Fan out lazily: clients that are connected get pushes, others fetch on open. Cache unread counts per member and increment on new messages.
- **"A user has three devices."** Keep the read pointer per user (not per device) on the server, and push pointer changes to the other devices so they clear their badges. Use max-merge (mistake 4) so pointers never go back.
- **"Delivery guarantees?"** Give each send a client-generated id so retries are idempotent (no duplicates). Clients track the last seq they've seen per room and fetch the gap after reconnecting, so nothing is lost.
