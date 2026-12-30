import { describe, it, expect, beforeEach } from 'vitest';
import { ChatService, ChatError } from '../src/index';

let t = 0;
let chat: ChatService;
beforeEach(() => {
  t = 1000;
  chat = new ChatService({ now: () => t, typingTtlMs: 3000 });
  chat.createRoom('general');
});

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof ChatError) return e.code;
    throw e;
  }
  return 'no error';
}

describe('L1 · join, leave, send, history', () => {
  it('members can send, and history returns messages in order with seq numbers', () => {
    chat.join('general', 'ana');
    chat.join('general', 'ben');
    const m1 = chat.send('general', 'ana', 'hi');
    t = 1005;
    chat.send('general', 'ben', 'hello');
    expect(m1).toEqual({ roomId: 'general', seq: 1, userId: 'ana', text: 'hi', sentAt: 1000 });
    expect(chat.history('general', 'ben').map((m) => [m.seq, m.userId, m.text, m.sentAt])).toEqual([
      [1, 'ana', 'hi', 1000],
      [2, 'ben', 'hello', 1005],
    ]);
  });

  it('members() lists users in join order, and joining twice is a no-op', () => {
    chat.join('general', 'ben');
    chat.join('general', 'ana');
    chat.join('general', 'ben');
    expect(chat.members('general')).toEqual(['ben', 'ana']);
    expect(chat.leave('general', 'ben')).toBe(true);
    expect(chat.leave('general', 'ben')).toBe(false);
    expect(chat.members('general')).toEqual(['ana']);
  });

  it('only members can send or read history', () => {
    chat.join('general', 'ana');
    expect(codeOf(() => chat.send('general', 'eve', 'sneaky'))).toBe('NOT_MEMBER');
    expect(codeOf(() => chat.history('general', 'eve'))).toBe('NOT_MEMBER');
    chat.leave('general', 'ana');
    expect(codeOf(() => chat.send('general', 'ana', 'bye'))).toBe('NOT_MEMBER');
  });

  it('validates rooms and empty messages', () => {
    expect(codeOf(() => chat.createRoom('general'))).toBe('ROOM_EXISTS');
    expect(codeOf(() => chat.join('nope', 'ana'))).toBe('NO_ROOM');
    chat.join('general', 'ana');
    expect(codeOf(() => chat.send('general', 'ana', '   '))).toBe('EMPTY');
    expect(chat.history('general', 'ana')).toEqual([]);
  });

  it('history returns copies', () => {
    chat.join('general', 'ana');
    chat.send('general', 'ana', 'original');
    chat.history('general', 'ana')[0]!.text = 'hacked';
    expect(chat.history('general', 'ana')[0]!.text).toBe('original');
  });
});

describe('L2 · unread counts and read receipts', () => {
  beforeEach(() => {
    chat.join('general', 'ana');
    chat.join('general', 'ben');
    chat.join('general', 'cy');
  });

  it('counts messages from others since the last read', () => {
    chat.send('general', 'ana', 'one');
    chat.send('general', 'ana', 'two');
    chat.send('general', 'ben', 'three');
    expect(chat.unreadCount('general', 'cy')).toBe(3);
    expect(chat.unreadCount('general', 'ana')).toBe(1); // own messages never count
    expect(chat.unreadCount('general', 'ben')).toBe(0); // sending marks everything before as read
  });

  it('markRead moves forward only, and defaults to everything', () => {
    for (const w of ['a', 'b', 'c', 'd']) chat.send('general', 'ana', w);
    chat.markRead('general', 'cy', 2);
    expect(chat.unreadCount('general', 'cy')).toBe(2);
    chat.markRead('general', 'cy', 1); // ignored: never moves back
    expect(chat.unreadCount('general', 'cy')).toBe(2);
    chat.markRead('general', 'cy', 99); // clamped
    expect(chat.unreadCount('general', 'cy')).toBe(0);
  });

  it('a new member does not inherit old messages as unread', () => {
    chat.send('general', 'ana', 'before you came');
    chat.join('general', 'dev');
    expect(chat.unreadCount('general', 'dev')).toBe(0);
    chat.send('general', 'ana', 'welcome');
    expect(chat.unreadCount('general', 'dev')).toBe(1);
  });

  it('readBy lists current members who read a message, excluding the author', () => {
    chat.send('general', 'ana', 'first');
    chat.send('general', 'ana', 'second');
    expect(chat.readBy('general', 1)).toEqual([]);
    chat.markRead('general', 'cy');
    chat.markRead('general', 'ben', 1);
    expect(chat.readBy('general', 1)).toEqual(['ben', 'cy']);
    expect(chat.readBy('general', 2)).toEqual(['cy']);
    expect(codeOf(() => chat.readBy('general', 3))).toBe('NO_MESSAGE');
  });

  it('totalUnread adds up every room the user is in', () => {
    chat.createRoom('random');
    chat.join('random', 'ana');
    chat.join('random', 'cy');
    chat.send('general', 'ana', 'x');
    chat.send('random', 'ana', 'y');
    chat.send('random', 'ana', 'z');
    expect(chat.totalUnread('cy')).toBe(3);
    expect(chat.totalUnread('ben')).toBe(1);
    expect(chat.totalUnread('stranger')).toBe(0);
  });
});

describe('L3 · pagination, edits and deletes, typing', () => {
  beforeEach(() => {
    chat.join('general', 'ana');
    chat.join('general', 'ben');
  });

  it('pages backwards from the newest message with opaque cursors', () => {
    for (let i = 1; i <= 7; i++) chat.send('general', 'ana', `m${i}`);
    const p1 = chat.page('general', 'ben', { limit: 3 });
    expect(p1.messages.map((m) => m.text)).toEqual(['m5', 'm6', 'm7']);
    expect(typeof p1.nextCursor).toBe('string');
    chat.send('general', 'ana', 'm8'); // arrives while scrolling: must not shift older pages
    const p2 = chat.page('general', 'ben', { limit: 3, cursor: p1.nextCursor! });
    expect(p2.messages.map((m) => m.text)).toEqual(['m2', 'm3', 'm4']);
    const p3 = chat.page('general', 'ben', { limit: 3, cursor: p2.nextCursor! });
    expect(p3.messages.map((m) => m.text)).toEqual(['m1']);
    expect(p3.nextCursor).toBeNull();
  });

  it('rejects bad cursors and limits', () => {
    chat.send('general', 'ana', 'x');
    expect(codeOf(() => chat.page('general', 'ben', { limit: 2, cursor: 'garbage!!' }))).toBe('BAD_CURSOR');
    expect(() => chat.page('general', 'ben', { limit: 0 })).toThrow(RangeError);
    expect(chat.page('general', 'ben', { limit: 5 })).toMatchObject({ nextCursor: null });
  });

  it('only the author can edit, and edits are timestamped', () => {
    chat.send('general', 'ana', 'teh typo');
    t = 2000;
    const edited = chat.edit('general', 'ana', 1, 'the typo');
    expect(edited).toMatchObject({ text: 'the typo', editedAt: 2000, sentAt: 1000 });
    expect(codeOf(() => chat.edit('general', 'ben', 1, 'mine now'))).toBe('FORBIDDEN');
    expect(codeOf(() => chat.edit('general', 'ana', 9, 'x'))).toBe('NO_MESSAGE');
  });

  it('delete leaves a tombstone, keeps seq numbers, and is not unread', () => {
    chat.send('general', 'ana', 'oops');
    chat.send('general', 'ana', 'keep');
    chat.delete('general', 'ana', 1);
    const h = chat.history('general', 'ben');
    expect(h.map((m) => [m.seq, m.text, m.deleted ?? false])).toEqual([
      [1, '', true],
      [2, 'keep', false],
    ]);
    expect(chat.unreadCount('general', 'ben')).toBe(1);
    expect(codeOf(() => chat.edit('general', 'ana', 1, 'undo'))).toBe('NO_MESSAGE');
    expect(codeOf(() => chat.delete('general', 'ben', 2))).toBe('FORBIDDEN');
  });

  it('typing indicators expire after the TTL and clear on send', () => {
    chat.setTyping('general', 'ana');
    t = 2000;
    chat.setTyping('general', 'ben');
    expect(chat.typingUsers('general')).toEqual(['ana', 'ben']);
    expect(chat.typingUsers('general', 'ben')).toEqual(['ana']);
    t = 4000; // ana typed at 1000, so 3000 ms have passed
    expect(chat.typingUsers('general')).toEqual(['ben']);
    chat.send('general', 'ben', 'done typing');
    expect(chat.typingUsers('general')).toEqual([]);
    expect(codeOf(() => chat.setTyping('general', 'eve'))).toBe('NOT_MEMBER');
  });
});
