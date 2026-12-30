import { Body, Controller, Get, HttpCode, Inject, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Response } from 'express';
import { Redis } from 'ioredis';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import {
  ChangePasswordSchema,
  DEFAULT_REMINDER_PREFS,
  ForgotPasswordSchema,
  LoginSchema,
  ResetPasswordSchema,
  SignupSchema,
  UpdateProfileSchema,
  VerifyEmailSchema,
} from '@qbank/shared';
import { type AuthedRequest, CurrentUser, TooManyRequests, type UserRow, Zod } from '../common/http.js';
import { config, googleEnabled } from '../config.js';
import { DB, type Db, invites, users } from '../db/db.js';
import { rateLimit, REDIS } from '../redis/redis.module.js';
import { AuthService, toUser, validTimezone } from './auth.service.js';
import { Public } from './decorators.js';
import { SessionsService } from './sessions.service.js';

const ip = (req: AuthedRequest) => req.ip ?? 'unknown';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(DB) private readonly db: Db,
  ) {}

  private async limit(key: string, n: number, windowSec: number, msg?: string) {
    const wait = await rateLimit(this.redis, key, n, windowSec);
    if (wait) throw new TooManyRequests(wait, msg);
  }

  @Public()
  @Get('me')
  me(@Req() req: AuthedRequest) {
    return { user: req.user ? toUser(req.user) : null };
  }

  @Public()
  @Get('config')
  cfg() {
    return { google: googleEnabled(), inviteOnly: config.inviteOnly };
  }

  @Public()
  @Get('invite/:code')
  async invite(@Param('code') code: string) {
    const inv = await this.auth.checkInvite(code);
    return { valid: Boolean(inv) || !config.inviteOnly, email: inv?.email ?? null };
  }

  @Public()
  @Post('signup')
  async signup(@Body(new Zod(SignupSchema.extend({ inviteCode: config.inviteOnly ? SignupSchema.shape.inviteCode : z.string().default('') }))) body: z.infer<typeof SignupSchema>, @Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    await this.limit(`signup:${ip(req)}`, 10, 3600, 'Too many sign-ups from this network. Try again later.');
    const user = await this.auth.signup(body);
    this.sessions.setCookie(res, await this.sessions.create(user.id));
    return { user: toUser(user) };
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body(new Zod(LoginSchema)) body: z.infer<typeof LoginSchema>, @Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    await this.limit(`login:${ip(req)}:${body.email}`, 8, 900, 'Too many login attempts. Wait 15 minutes or reset your password.');
    const user = await this.auth.login(body.email, body.password);
    this.sessions.setCookie(res, await this.sessions.create(user.id));
    return { user: toUser(user) };
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    if (req.sessionId) await this.sessions.destroy(req.sessionId);
    this.sessions.clearCookie(res);
    return { ok: true };
  }

  @Public()
  @Post('verify-email')
  @HttpCode(200)
  async verifyEmail(@Body(new Zod(VerifyEmailSchema)) body: { token: string }) {
    await this.auth.verifyEmail(body.token);
    return { ok: true };
  }

  @Post('resend-verification')
  @HttpCode(200)
  async resend(@CurrentUser() user: UserRow) {
    await this.limit(`resend:${user.id}`, 3, 3600, 'We already sent a few emails. Check your spam folder, or try again in an hour.');
    await this.auth.sendVerification(user);
    return { ok: true };
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(200)
  async forgot(@Body(new Zod(ForgotPasswordSchema)) body: { email: string }, @Req() req: AuthedRequest) {
    await this.limit(`forgot:${ip(req)}`, 5, 3600);
    await this.auth.forgotPassword(body.email);
    return { ok: true };
  }

  @Public()
  @Post('reset-password')
  @HttpCode(200)
  async reset(@Body(new Zod(ResetPasswordSchema)) body: { token: string; password: string }) {
    const userId = await this.auth.resetPassword(body.token, body.password);
    await this.sessions.destroyAll(userId);
    return { ok: true };
  }

  // ── Google sign-in (enabled when GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are set) ──

  private callbackUrl() {
    return `${config.apiUrl}/api/auth/google/callback`;
  }

  @Public()
  @Get('google')
  async google(@Query('invite') invite: string | undefined, @Query('next') next: string | undefined, @Res() res: Response) {
    if (!googleEnabled()) return res.redirect(`${config.appUrl}/login?error=google_disabled`);
    const state = randomBytes(24).toString('base64url');
    const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
    await this.redis.set(`oauth:${state}`, JSON.stringify({ invite: invite ?? null, next: safeNext }), 'EX', 600);
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.search = new URLSearchParams({
      client_id: config.google.clientId,
      redirect_uri: this.callbackUrl(),
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    }).toString();
    return res.redirect(url.toString());
  }

  @Public()
  @Get('google/callback')
  async googleCallback(@Query('code') code: string, @Query('state') state: string, @Res() res: Response) {
    const fail = (reason: string) => res.redirect(`${config.appUrl}/login?error=${encodeURIComponent(reason)}`);
    const saved = state ? await this.redis.getdel(`oauth:${state}`) : null;
    if (!saved || !code) return fail('google_state');
    const { invite, next } = JSON.parse(saved) as { invite: string | null; next: string };

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: config.google.clientId, client_secret: config.google.clientSecret, redirect_uri: this.callbackUrl(), grant_type: 'authorization_code' }),
    });
    if (!tokenRes.ok) return fail('google_token');
    const { access_token } = (await tokenRes.json()) as { access_token: string };
    const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: `Bearer ${access_token}` } });
    if (!infoRes.ok) return fail('google_profile');
    const info = (await infoRes.json()) as { sub: string; email: string; email_verified: boolean; name?: string };
    if (!info.email_verified) return fail('google_unverified');
    const email = info.email.toLowerCase();

    let [user] = await this.db.select().from(users).where(eq(users.googleId, info.sub)).limit(1);
    if (!user) {
      const [byEmail] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
      if (byEmail) {
        [user] = await this.db.update(users).set({ googleId: info.sub, emailVerifiedAt: byEmail.emailVerifiedAt ?? new Date() }).where(eq(users.id, byEmail.id)).returning();
      } else {
        if (config.inviteOnly) {
          const inv = invite ? await this.auth.checkInvite(invite, email) : null;
          if (!inv) return fail('invite_required');
          [user] = await this.db.transaction(async (tx) => {
            const [u] = await tx
              .insert(users)
              .values({ email, name: info.name ?? email.split('@')[0]!, googleId: info.sub, emailVerifiedAt: new Date(), reminderPrefs: DEFAULT_REMINDER_PREFS, timezone: validTimezone(null) })
              .returning();
            await tx.update(invites).set({ usedAt: new Date(), usedBy: u!.id }).where(eq(invites.id, inv.id));
            return [u!];
          });
        } else {
          [user] = await this.db
            .insert(users)
            .values({ email, name: info.name ?? email.split('@')[0]!, googleId: info.sub, emailVerifiedAt: new Date(), reminderPrefs: DEFAULT_REMINDER_PREFS, timezone: validTimezone(null) })
            .returning();
        }
      }
    }
    if (!user || user.disabledAt) return fail('disabled');
    this.sessions.setCookie(res, await this.sessions.create(user.id));
    return res.redirect(`${config.appUrl}${next}`);
  }
}

@Controller('me')
export class MeController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    @Inject(DB) private readonly db: Db,
  ) {}

  @Patch()
  async update(@CurrentUser() user: UserRow, @Body(new Zod(UpdateProfileSchema)) body: z.infer<typeof UpdateProfileSchema>) {
    const [u] = await this.db
      .update(users)
      .set({
        ...(body.name ? { name: body.name } : {}),
        ...(body.timezone ? { timezone: validTimezone(body.timezone) } : {}),
        ...(body.reminderPrefs ? { reminderPrefs: { ...DEFAULT_REMINDER_PREFS, ...user.reminderPrefs, ...body.reminderPrefs } } : {}),
      })
      .where(eq(users.id, user.id))
      .returning();
    return { user: toUser(u!) };
  }

  @Post('password')
  @HttpCode(200)
  async password(@CurrentUser() user: UserRow, @Req() req: AuthedRequest, @Body(new Zod(ChangePasswordSchema)) body: z.infer<typeof ChangePasswordSchema>) {
    await this.auth.changePassword(user, body.currentPassword, body.newPassword);
    await this.sessions.destroyAll(user.id, req.sessionId); // log out other devices
    return { ok: true };
  }
}
