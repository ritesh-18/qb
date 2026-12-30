import { AuthError, type AuthConfig, type AuthDeps, type LoginResult, type Session, type User } from './types';
import { hashPassword, isStrongEnough, verifyPassword } from './passwords';
import { AuthStore } from './store';

export const DEFAULT_CONFIG: AuthConfig = {
  sessionTtlSeconds: 30 * 60,
  maxFailedAttempts: 5,
  lockoutSeconds: 15 * 60,
};

export class AuthService {
  readonly store = new AuthStore();
  private readonly config: AuthConfig;

  constructor(
    private readonly deps: AuthDeps,
    config: Partial<AuthConfig> = {},
  ) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  register(email: string, password: string): User {
    if (this.store.findUserByEmail(email)) throw new AuthError('email_taken', 'Email already registered');
    if (!isStrongEnough(password)) throw new AuthError('weak_password', 'Password too weak');
    return this.store.createUser(email, hashPassword(password, this.deps.generateSalt()));
  }

  /** Starts a session for a visitor who hasn't logged in yet. */
  startGuestSession(): string {
    return this.createSession(null).token;
  }

  /**
   * Logs a user in. `currentToken` is the session the browser already has
   * (for example a guest cart). It is always replaced by a new token.
   */
  login(email: string, password: string, currentToken?: string): LoginResult {
    const now = this.deps.now();
    const user = this.store.findUserByEmail(email);
    if (!user) return { ok: false, reason: 'invalid_credentials' };
    if (user.lockedUntil > now) return { ok: false, reason: 'locked' };

    if (!verifyPassword(password, user.passwordHash)) {
      this.store.recordFailedLogin(user, now, this.config.maxFailedAttempts, this.config.lockoutSeconds * 1000);
      return { ok: false, reason: 'invalid_credentials' };
    }

    this.store.recordSuccessfulLogin(user, now);
    const guest = currentToken === undefined ? undefined : this.store.getSession(currentToken);
    const session = guest ?? this.createSession(user.id);
    session.userId = user.id;
    return { ok: true, token: session.token, userId: user.id };
  }

  /** Returns the session if the token is valid and not expired, otherwise null. */
  validate(token: string): Session | null {
    const session = this.store.getSession(token);
    if (!session) return null;
    if (this.deps.now() > session.expiresAt) {
      this.store.deleteSession(token);
      return null;
    }
    return session;
  }

  logout(token: string): void {
    const session = this.validate(token);
    if (!session) return;
    this.store.deleteSession(session.token);
  }

  /** Changes the password and logs out every other device. The current session stays. */
  changePassword(token: string, oldPassword: string, newPassword: string): void {
    const session = this.validate(token);
    if (!session || session.userId === null) throw new AuthError('invalid_session', 'Not logged in');
    const user = this.store.getUser(session.userId);
    if (!user) throw new AuthError('invalid_session', 'Unknown user');
    if (!verifyPassword(oldPassword, user.passwordHash)) {
      throw new AuthError('invalid_credentials', 'Old password is wrong');
    }
    if (!isStrongEnough(newPassword)) throw new AuthError('weak_password', 'Password too weak');
    user.passwordHash = hashPassword(newPassword, this.deps.generateSalt());
    this.store.deleteSessionsForUser(user.email, token);
  }

  private createSession(userId: string | null): Session {
    const now = this.deps.now();
    const session: Session = {
      token: this.deps.generateToken(),
      userId,
      createdAt: now,
      expiresAt: now + this.config.sessionTtlSeconds,
    };
    this.store.saveSession(session);
    return session;
  }
}
