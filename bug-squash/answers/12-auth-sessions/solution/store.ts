import type { Session, User } from './types';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** In-memory users and sessions. A real service would use a database and Redis. */
export class AuthStore {
  private readonly users = new Map<string, User>();
  private readonly userIdByEmail = new Map<string, string>();
  private readonly sessions = new Map<string, Session>();
  private nextUserId = 1;

  createUser(email: string, passwordHash: string): User {
    const user: User = {
      id: `u_${this.nextUserId++}`,
      email: normalizeEmail(email),
      passwordHash,
      failedAttempts: 0,
      lockedUntil: 0,
      lastLoginAt: null,
    };
    this.users.set(user.id, user);
    this.userIdByEmail.set(user.email, user.id);
    return user;
  }

  findUserByEmail(email: string): User | undefined {
    const id = this.userIdByEmail.get(normalizeEmail(email));
    return id === undefined ? undefined : this.users.get(id);
  }

  getUser(id: string): User | undefined {
    return this.users.get(id);
  }

  recordFailedLogin(user: User, now: number, maxAttempts: number, lockoutMs: number): void {
    user.failedAttempts += 1;
    if (user.failedAttempts >= maxAttempts) {
      user.lockedUntil = now + lockoutMs;
      user.failedAttempts = 0;
    }
  }

  recordSuccessfulLogin(user: User, now: number): void {
    user.failedAttempts = 0;
    user.lastLoginAt = now;
  }

  saveSession(session: Session): void {
    this.sessions.set(session.token, session);
  }

  getSession(token: string): Session | undefined {
    return this.sessions.get(token);
  }

  deleteSession(token: string): boolean {
    return this.sessions.delete(token);
  }

  /** Deletes every session of a user except `keepToken`. Returns how many were deleted. */
  deleteSessionsForUser(userId: string, keepToken?: string): number {
    let deleted = 0;
    for (const [token, session] of this.sessions) {
      if (session.userId === userId && token !== keepToken) {
        this.sessions.delete(token);
        deleted++;
      }
    }
    return deleted;
  }

  sessionsForUser(userId: string): Session[] {
    return [...this.sessions.values()].filter((s) => s.userId === userId);
  }
}
