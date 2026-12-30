// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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

export class ChatService {
  constructor(opts?: ChatOptions) {
    throw new Error('TODO: implement ChatService');
  }

  // L1
  createRoom(roomId: string): void {
    throw new Error('TODO');
  }

  join(roomId: string, userId: string): void {
    throw new Error('TODO');
  }

  leave(roomId: string, userId: string): boolean {
    throw new Error('TODO');
  }

  members(roomId: string): string[] {
    throw new Error('TODO');
  }

  send(roomId: string, userId: string, text: string): Message {
    throw new Error('TODO');
  }

  history(roomId: string, userId: string): Message[] {
    throw new Error('TODO');
  }

  // L2
  unreadCount(roomId: string, userId: string): number {
    throw new Error('TODO');
  }

  totalUnread(userId: string): number {
    throw new Error('TODO');
  }

  markRead(roomId: string, userId: string, upToSeq?: number): void {
    throw new Error('TODO');
  }

  readBy(roomId: string, seq: number): string[] {
    throw new Error('TODO');
  }

  // L3
  page(roomId: string, userId: string, opts: { limit: number; cursor?: string }): { messages: Message[]; nextCursor: string | null } {
    throw new Error('TODO');
  }

  edit(roomId: string, userId: string, seq: number, text: string): Message {
    throw new Error('TODO');
  }

  delete(roomId: string, userId: string, seq: number): void {
    throw new Error('TODO');
  }

  setTyping(roomId: string, userId: string): void {
    throw new Error('TODO');
  }

  typingUsers(roomId: string, viewerId?: string): string[] {
    throw new Error('TODO');
  }
}
