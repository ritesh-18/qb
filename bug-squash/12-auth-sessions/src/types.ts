export interface User {
  id: string;
  email: string;
  passwordHash: string;
  failedAttempts: number;
  /** Epoch ms until which logins are refused. 0 means not locked. */
  lockedUntil: number;
  lastLoginAt: number | null;
}

export interface Session {
  token: string;
  /** null for a guest (not logged in) session, e.g. a shopping cart before login. */
  userId: string | null;
  createdAt: number;
  expiresAt: number;
}

export interface AuthConfig {
  /** How long a session lasts, in seconds. */
  sessionTtlSeconds: number;
  /** Consecutive failed logins before the account is locked. */
  maxFailedAttempts: number;
  /** How long a lockout lasts, in seconds. */
  lockoutSeconds: number;
}

export interface AuthDeps {
  /** Current time in epoch milliseconds. */
  now: () => number;
  /** Returns a new, unguessable session token. */
  generateToken: () => string;
  /** Returns a new random salt for password hashing. */
  generateSalt: () => string;
}

export type LoginResult =
  | { ok: true; token: string; userId: string }
  | { ok: false; reason: 'invalid_credentials' | 'locked' };

export class AuthError extends Error {
  constructor(
    public readonly code: 'email_taken' | 'weak_password' | 'invalid_session' | 'invalid_credentials',
    message: string,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}
