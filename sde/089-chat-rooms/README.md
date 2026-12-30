# 089 · Chat service rooms

**Topic:** LLD, messaging, pagination, read state · **Asked at:** Slack, Microsoft (Teams), Meta, Discord, Sharechat, Zomato

Build the core of a group chat service: rooms, members, messages, unread counts, read receipts, cursor pagination, edits and typing indicators. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 089                # your code
npm run test:solution -- 089   # the reference solution
```

`new ChatService({ now?, typingTtlMs? })`: `now` is an injected clock (default `Date.now`) and `typingTtlMs` defaults to 5000.

Errors are `ChatError` (exported) with a `code`:

| Code | When |
| --- | --- |
| `ROOM_EXISTS` | `createRoom` with an existing id. |
| `NO_ROOM` | Any call with an unknown room. |
| `NOT_MEMBER` | Sending, reading or typing in a room you haven't joined. |
| `EMPTY` | Sending or editing to an empty or whitespace-only text. |
| `NO_MESSAGE` | A message number that doesn't exist (or was deleted, for edit and delete). |
| `FORBIDDEN` | Editing or deleting someone else's message. |
| `BAD_CURSOR` | A pagination cursor that wasn't produced by `page`. |

---

## L1 · Join, leave, send, history

```ts
chat.createRoom('general');
chat.join('general', 'ana');
chat.send('general', 'ana', 'hi');
// { roomId: 'general', seq: 1, userId: 'ana', text: 'hi', sentAt: 1000 }
chat.history('general', 'ana');   // [that message]
```

- `createRoom(roomId)`, `join(roomId, userId)` (joining twice does nothing), `leave(roomId, userId)` (returns `true` if the user was a member).
- `members(roomId)` returns user ids in the order they joined.
- `send(roomId, userId, text)` returns the new message. `seq` numbers messages 1, 2, 3, … per room, and `sentAt` is `now()`. Text is stored as given.
- `history(roomId, userId)` returns **copies** of all messages, oldest first. Members only.

## L2 · Unread counts and read receipts

Each member has a read pointer: the `seq` of the last message they've read.

- A member who joins starts with their pointer at the latest message: older messages are not unread for them. Leaving drops the pointer, and rejoining starts fresh.
- Sending a message moves the sender's pointer to that message.
- `unreadCount(roomId, userId)` counts messages **after** the pointer that were written by **someone else**.
- `markRead(roomId, userId, upToSeq?)` moves the pointer to `upToSeq` (default: the latest message). It never moves backwards, and it's clamped to the latest message.
- `readBy(roomId, seq)` returns the current members, other than the message's author, whose pointer is at or past `seq`, sorted. An unknown `seq` throws `NO_MESSAGE`.
- `totalUnread(userId)` adds up `unreadCount` over every room the user is in (0 if none).

## L3 · Pagination, edits and deletes, typing indicators

- `page(roomId, userId, { limit, cursor? })` returns `{ messages, nextCursor }`.
  - Without a cursor, it returns the newest `limit` messages. `messages` is always **oldest first** inside the page.
  - `nextCursor` is an opaque string that fetches the page of older messages just before this one, or `null` when there's nothing older.
  - Pages must not shift when new messages arrive between calls (so a cursor must not be an offset from the newest message).
  - `limit` must be an integer ≥ 1 (`RangeError`). A cursor you didn't produce throws `BAD_CURSOR`.
- `edit(roomId, userId, seq, text)` changes the text and sets `editedAt = now()`. Returns the updated message. Author only.
- `delete(roomId, userId, seq)` is a **soft delete**: the message keeps its `seq`, its `text` becomes `''`, and `deleted` is `true`. Author only. Deleted messages don't count as unread, and can't be edited or deleted again (`NO_MESSAGE`).
- `setTyping(roomId, userId)` records that a member is typing. `typingUsers(roomId, viewerId?)` returns users whose last typing signal was less than `typingTtlMs` ago, sorted, without `viewerId`. Sending a message clears the sender's typing state.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
