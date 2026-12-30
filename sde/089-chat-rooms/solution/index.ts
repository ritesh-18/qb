export type ChatErrorCode =
  | 'ROOM_EXISTS'
  | 'NO_ROOM'
  | 'NOT_MEMBER'
  | 'EMPTY'
  | 'NO_MESSAGE' // L3
  | 'FORBIDDEN' // L3
  | 'BAD_CURSOR'; // L3

export class ChatError extends Error {
  constructor(
    readonly code: ChatErrorCode,
    message: string,
  ) {
    super(`${code}: ${message}`);
    this.name = 'ChatError';
  }
}

export interface Message {
  roomId: string;
  seq: number; // 1, 2, 3, ... per room
  userId: string;
  text: string;
  sentAt: number;
  editedAt?: number; // L3
  deleted?: boolean; // L3
}

export interface ChatOptions {
  now?: () => number;
  typingTtlMs?: number; // L3, default 5000
}

interface Room {
  messages: Message[]; // messages[i].seq === i + 1
  members: Map<string, { lastRead: number }>; // insertion order = join order
  typing: Map<string, number>; // userId -> last typing time
}

const encodeCursor = (seq: number) => Buffer.from(`before:${seq}`).toString('base64url');

function decodeCursor(cursor: string): number {
  const m = /^before:(\d+)$/.exec(Buffer.from(cursor, 'base64url').toString());
  if (!m) throw new ChatError('BAD_CURSOR', 'invalid cursor');
  return Number(m[1]);
}

export class ChatService {
  private readonly rooms = new Map<string, Room>();
  private readonly now: () => number;
  private readonly typingTtlMs: number;

  constructor(opts: ChatOptions = {}) {
    this.now = opts.now ?? Date.now;
    this.typingTtlMs = opts.typingTtlMs ?? 5000;
  }

  // ---------- L1 ----------

  createRoom(roomId: string): void {
    if (this.rooms.has(roomId)) throw new ChatError('ROOM_EXISTS', roomId);
    this.rooms.set(roomId, { messages: [], members: new Map(), typing: new Map() });
  }

  /** Joining again is a no-op. A new member starts with nothing unread. */
  join(roomId: string, userId: string): void {
    const room = this.room(roomId);
    if (!room.members.has(userId)) room.members.set(userId, { lastRead: room.messages.length });
  }

  leave(roomId: string, userId: string): boolean {
    const room = this.room(roomId);
    room.typing.delete(userId);
    return room.members.delete(userId);
  }

  members(roomId: string): string[] {
    return [...this.room(roomId).members.keys()];
  }

  send(roomId: string, userId: string, text: string): Message {
    const room = this.room(roomId);
    const member = this.member(room, roomId, userId);
    if (typeof text !== 'string' || text.trim() === '') throw new ChatError('EMPTY', 'message is empty');
    const msg: Message = { roomId, seq: room.messages.length + 1, userId, text, sentAt: this.now() };
    room.messages.push(msg);
    member.lastRead = msg.seq; // you have read your own message
    room.typing.delete(userId);
    return { ...msg };
  }

  history(roomId: string, userId: string): Message[] {
    const room = this.room(roomId);
    this.member(room, roomId, userId);
    return room.messages.map((m) => ({ ...m }));
  }

  // ---------- L2 ----------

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

  totalUnread(userId: string): number {
    let total = 0;
    for (const [roomId, room] of this.rooms) if (room.members.has(userId)) total += this.unreadCount(roomId, userId);
    return total;
  }

  /** Read pointers only move forward. Default: everything so far. */
  markRead(roomId: string, userId: string, upToSeq?: number): void {
    const room = this.room(roomId);
    const member = this.member(room, roomId, userId);
    const target = Math.min(upToSeq ?? room.messages.length, room.messages.length);
    member.lastRead = Math.max(member.lastRead, target);
  }

  /** Current members, other than the author, who have read up to `seq`. Sorted. */
  readBy(roomId: string, seq: number): string[] {
    const room = this.room(roomId);
    const msg = room.messages[seq - 1];
    if (!msg) throw new ChatError('NO_MESSAGE', `no message ${seq}`);
    return [...room.members]
      .filter(([u, s]) => u !== msg.userId && s.lastRead >= seq)
      .map(([u]) => u)
      .sort();
  }

  // ---------- L3 ----------

  /**
   * Newest page first. `messages` inside a page are oldest-first (ready to render).
   * Cursors are opaque strings that encode "messages before seq N", so pages stay stable
   * even when new messages arrive between calls.
   */
  page(roomId: string, userId: string, opts: { limit: number; cursor?: string }): { messages: Message[]; nextCursor: string | null } {
    const room = this.room(roomId);
    this.member(room, roomId, userId);
    if (!Number.isInteger(opts.limit) || opts.limit < 1) throw new RangeError('limit must be >= 1');
    const before = opts.cursor === undefined ? room.messages.length + 1 : decodeCursor(opts.cursor);
    const endIdx = Math.min(before - 1, room.messages.length); // exclusive index
    const startIdx = Math.max(0, endIdx - opts.limit);
    const messages = room.messages.slice(startIdx, endIdx).map((m) => ({ ...m }));
    return { messages, nextCursor: startIdx > 0 ? encodeCursor(startIdx + 1) : null };
  }

  edit(roomId: string, userId: string, seq: number, text: string): Message {
    const msg = this.ownMessage(roomId, userId, seq);
    if (typeof text !== 'string' || text.trim() === '') throw new ChatError('EMPTY', 'message is empty');
    msg.text = text;
    msg.editedAt = this.now();
    return { ...msg };
  }

  /** Soft delete: the slot stays (so seq numbers and cursors stay valid), the text goes. */
  delete(roomId: string, userId: string, seq: number): void {
    const msg = this.ownMessage(roomId, userId, seq);
    msg.text = '';
    msg.deleted = true;
  }

  setTyping(roomId: string, userId: string): void {
    const room = this.room(roomId);
    this.member(room, roomId, userId);
    room.typing.set(userId, this.now());
  }

  /** Users typing in the last `typingTtlMs`, excluding `viewerId`. Sorted. */
  typingUsers(roomId: string, viewerId?: string): string[] {
    const room = this.room(roomId);
    const t = this.now();
    for (const [u, at] of room.typing) if (t - at >= this.typingTtlMs) room.typing.delete(u);
    return [...room.typing.keys()].filter((u) => u !== viewerId).sort();
  }

  // ---------- internals ----------

  private room(roomId: string): Room {
    const room = this.rooms.get(roomId);
    if (!room) throw new ChatError('NO_ROOM', roomId);
    return room;
  }

  private member(room: Room, roomId: string, userId: string): { lastRead: number } {
    const m = room.members.get(userId);
    if (!m) throw new ChatError('NOT_MEMBER', `${userId} is not in ${roomId}`);
    return m;
  }

  private ownMessage(roomId: string, userId: string, seq: number): Message {
    const room = this.room(roomId);
    this.member(room, roomId, userId);
    const msg = room.messages[seq - 1];
    if (!msg || msg.deleted) throw new ChatError('NO_MESSAGE', `no message ${seq}`);
    if (msg.userId !== userId) throw new ChatError('FORBIDDEN', 'only the author can change a message');
    return msg;
  }
}
