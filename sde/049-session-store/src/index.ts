// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface Session {
  id: string;
  userId: string;
  data: Record<string, unknown>;
  createdAt: number;
  lastAccessAt: number;
  version: number; // L3
}

export interface SessionStoreOptions {
  idleTimeoutMs: number;
  absoluteTimeoutMs?: number; // L2
  maxSessionsPerUser?: number; // L2
  now?: () => number;
  generateId?: () => string;
}

// L3
export class SessionConflictError extends Error {
  constructor(readonly keys: string[]) {
    super(`session conflict on keys: ${keys.join(', ')}`);
    this.name = 'SessionConflictError';
  }
}

export class SessionStore {
  constructor(options: SessionStoreOptions) {
    throw new Error('TODO');
  }

  create(userId: string, data: Record<string, unknown> = {}): Session {
    throw new Error('TODO');
  }

  get(id: string): Session | undefined {
    throw new Error('TODO');
  }

  destroy(id: string): boolean {
    throw new Error('TODO');
  }

  // L2
  listUserSessions(userId: string): Session[] {
    throw new Error('TODO');
  }

  destroyAllForUser(userId: string): number {
    throw new Error('TODO');
  }

  // L3
  regenerate(id: string): Session | undefined {
    throw new Error('TODO');
  }

  update(id: string, patch: Record<string, unknown>, expectedVersion: number): Session {
    throw new Error('TODO');
  }
}
