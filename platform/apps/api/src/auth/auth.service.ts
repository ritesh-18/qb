import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { createHash, randomBytes } from 'node:crypto';
import { DEFAULT_REMINDER_PREFS, isLanguage, type SignupInput, type User } from '@qbank/shared';
import type { UserRow } from '../common/http.js';
import { config } from '../config.js';
import { DB, type Db, emailTokens, invites, users } from '../db/db.js';
import { MailService } from '../mail/mail.service.js';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export function toUser(u: UserRow): User {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    emailVerified: Boolean(u.emailVerifiedAt),
    timezone: u.timezone,
    reminderPrefs: { ...DEFAULT_REMINDER_PREFS, ...u.reminderPrefs },
    hasPassword: Boolean(u.passwordHash),
    googleLinked: Boolean(u.googleId),
    preferredLanguage: u.preferredLanguage && isLanguage(u.preferredLanguage) ? u.preferredLanguage : null,
    createdAt: u.createdAt.toISOString(),
  };
}

export function validTimezone(tz: string | undefined | null): string {
  if (!tz) return 'Asia/Kolkata';
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    return 'Asia/Kolkata';
  }
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly mail: MailService,
  ) {}

  hashPassword(pw: string) {
    return hash(pw, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });
  }

  async checkInvite(code: string, email?: string) {
    const [inv] = await this.db
      .select()
      .from(invites)
      .where(and(eq(invites.code, code), isNull(invites.usedAt), gt(invites.expiresAt, new Date())))
      .limit(1);
    if (!inv) return null;
    if (email && inv.email && inv.email !== email) return null;
    return inv;
  }

  async signup(input: SignupInput): Promise<UserRow> {
    const existing = await this.db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
    if (existing.length) throw new ConflictException({ statusCode: 409, message: 'An account with this email already exists. Log in instead.' });

    const passwordHash = await this.hashPassword(input.password);
    const user = await this.db.transaction(async (tx) => {
      if (config.inviteOnly) {
        // Claim the invite atomically so two people can't use the same code.
        const claimed = await tx
          .update(invites)
          .set({ usedAt: new Date() })
          .where(and(eq(invites.code, input.inviteCode), isNull(invites.usedAt), gt(invites.expiresAt, new Date())))
          .returning();
        const inv = claimed[0];
        if (!inv) throw new BadRequestException({ statusCode: 400, message: 'This invite is invalid, expired or already used.' });
        if (inv.email && inv.email !== input.email) {
          throw new BadRequestException({ statusCode: 400, message: `This invite is for ${inv.email}. Sign up with that email.` });
        }
        const [u] = await tx
          .insert(users)
          .values({ email: input.email, name: input.name, passwordHash, timezone: validTimezone(input.timezone), reminderPrefs: DEFAULT_REMINDER_PREFS })
          .returning();
        await tx.update(invites).set({ usedBy: u!.id }).where(eq(invites.id, inv.id));
        return u!;
      }
      const [u] = await tx
        .insert(users)
        .values({ email: input.email, name: input.name, passwordHash, timezone: validTimezone(input.timezone), reminderPrefs: DEFAULT_REMINDER_PREFS })
        .returning();
      return u!;
    });
    await this.sendVerification(user);
    return user;
  }

  async login(email: string, password: string): Promise<UserRow> {
    const [user] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    // Same message for "no such user" and "wrong password", and still spend time hashing.
    const ok = user?.passwordHash ? await verify(user.passwordHash, password) : (await this.hashPassword(password), false);
    if (!user || !ok) throw new UnauthorizedException({ statusCode: 401, message: 'Wrong email or password.' });
    if (user.disabledAt) throw new ForbiddenException({ statusCode: 403, message: 'This account is disabled. Contact the admin.' });
    return user;
  }

  // ── One-time email tokens ────────────────────────────────────────────────

  private async issueToken(userId: string, kind: 'verify' | 'reset', ttlMs: number) {
    const token = randomBytes(32).toString('base64url');
    await this.db.insert(emailTokens).values({ userId, kind, tokenHash: sha(token), expiresAt: new Date(Date.now() + ttlMs) });
    return token;
  }

  private async consumeToken(token: string, kind: 'verify' | 'reset') {
    const [row] = await this.db
      .update(emailTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(emailTokens.tokenHash, sha(token)), eq(emailTokens.kind, kind), isNull(emailTokens.usedAt), gt(emailTokens.expiresAt, new Date())))
      .returning();
    if (!row) throw new BadRequestException({ statusCode: 400, message: 'This link is invalid or has expired. Request a new one.' });
    return row.userId;
  }

  async sendVerification(user: UserRow) {
    if (user.emailVerifiedAt) return;
    const token = await this.issueToken(user.id, 'verify', 48 * 3600_000);
    await this.mail.send(user.email, 'Confirm your email', {
      heading: `Welcome, ${user.name}`,
      paragraphs: ['Confirm your email address so we can send you reminders and password resets. The link works for 48 hours.'],
      cta: { label: 'Confirm email', url: `${config.appUrl}/verify-email?token=${token}` },
    });
  }

  async verifyEmail(token: string) {
    const userId = await this.consumeToken(token, 'verify');
    await this.db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId));
  }

  async forgotPassword(email: string) {
    const [user] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user || user.disabledAt) return; // don't reveal whether the email exists
    const token = await this.issueToken(user.id, 'reset', 3600_000);
    await this.mail.send(user.email, 'Reset your password', {
      heading: 'Reset your password',
      paragraphs: ['Someone (hopefully you) asked to reset your password. The link works for one hour. If it wasn’t you, ignore this email.'],
      cta: { label: 'Choose a new password', url: `${config.appUrl}/reset-password?token=${token}` },
    });
  }

  /** Returns the userId whose sessions should all be revoked. */
  async resetPassword(token: string, password: string) {
    const userId = await this.consumeToken(token, 'reset');
    // Resetting via email also proves the address.
    await this.db
      .update(users)
      .set({ passwordHash: await this.hashPassword(password), emailVerifiedAt: new Date() })
      .where(eq(users.id, userId));
    return userId;
  }

  async changePassword(user: UserRow, current: string | undefined, next: string) {
    if (user.passwordHash) {
      if (!current || !(await verify(user.passwordHash, current))) {
        throw new BadRequestException({ statusCode: 400, message: 'Your current password is wrong.' });
      }
    }
    await this.db.update(users).set({ passwordHash: await this.hashPassword(next) }).where(eq(users.id, user.id));
  }
}
