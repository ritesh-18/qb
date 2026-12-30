import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Inject, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Queue } from 'bullmq';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { CreateInviteSchema, type AdminUser, type Invite, type QueueStats, type RunJobData } from '@qbank/shared';
import { AdminOnly } from '../auth/decorators.js';
import { SessionsService } from '../auth/sessions.service.js';
import { CurrentUser, type UserRow, Zod } from '../common/http.js';
import { config } from '../config.js';
import { ContentService } from '../content/content.service.js';
import { syncContent } from '../content/sync.js';
import { DB, type Db, invites, progress, submissions, users } from '../db/db.js';
import { RUN_Q } from '../jobs/queues.module.js';
import { MailService } from '../mail/mail.service.js';

const UpdateUser = z.object({ disabled: z.boolean().optional(), role: z.enum(['user', 'admin']).optional() });

export function inviteLink(code: string) {
  return `${config.appUrl}/signup?invite=${code}`;
}

@AdminOnly()
@Controller('admin')
export class AdminController {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(RUN_Q) private readonly runs: Queue<RunJobData>,
    private readonly sessions: SessionsService,
    private readonly content: ContentService,
    private readonly mail: MailService,
  ) {}

  @Get('invites')
  async invites(): Promise<{ invites: Invite[] }> {
    const usedBy = alias(users, 'used_by');
    const rows = await this.db
      .select({ i: invites, name: usedBy.name })
      .from(invites)
      .leftJoin(usedBy, eq(usedBy.id, invites.usedBy))
      .orderBy(desc(invites.createdAt))
      .limit(200);
    return {
      invites: rows.map(({ i, name }) => ({
        id: i.id,
        code: i.code,
        email: i.email,
        createdAt: i.createdAt.toISOString(),
        expiresAt: i.expiresAt.toISOString(),
        usedAt: i.usedAt?.toISOString() ?? null,
        usedByName: name ?? null,
        link: inviteLink(i.code),
        emailedAt: i.emailedAt?.toISOString() ?? null,
      })),
    };
  }

  @Post('invites')
  async createInvite(@CurrentUser() me: UserRow, @Body(new Zod(CreateInviteSchema)) body: z.infer<typeof CreateInviteSchema>): Promise<Invite> {
    const code = randomBytes(9).toString('base64url');
    const [i] = await this.db
      .insert(invites)
      .values({ code, email: body.email, createdBy: me.id, expiresAt: new Date(Date.now() + body.days * 86_400_000) })
      .returning();
    let emailedAt: Date | null = null;
    if (body.sendEmail) {
      if (!body.email) throw new BadRequestException({ statusCode: 400, message: 'Add the friend’s email to send the invite.' });
      emailedAt = await this.sendInviteEmail(me, i!, body.name, body.note);
    }
    return {
      id: i!.id,
      code,
      email: i!.email,
      createdAt: i!.createdAt.toISOString(),
      expiresAt: i!.expiresAt.toISOString(),
      usedAt: null,
      usedByName: null,
      link: inviteLink(code),
      emailedAt: emailedAt?.toISOString() ?? null,
    };
  }

  /** Re-send (or first send) an invite email for an unused invite that has an email address. */
  @Post('invites/:id/send')
  @HttpCode(200)
  async sendInvite(@CurrentUser() me: UserRow, @Param('id', ParseUUIDPipe) id: string) {
    const [i] = await this.db.select().from(invites).where(eq(invites.id, id)).limit(1);
    if (!i) throw new NotFoundException({ statusCode: 404, message: 'Invite not found.' });
    if (i.usedAt) throw new BadRequestException({ statusCode: 400, message: 'This invite was already used.' });
    if (!i.email) throw new BadRequestException({ statusCode: 400, message: 'This invite has no email address. Copy the link instead.' });
    const at = await this.sendInviteEmail(me, i, null, null);
    return { ok: true, emailedAt: at?.toISOString() ?? null };
  }

  private async sendInviteEmail(me: UserRow, i: typeof invites.$inferSelect, name: string | null, note: string | null): Promise<Date | null> {
    const days = Math.max(1, Math.round((i.expiresAt.getTime() - Date.now()) / 86_400_000));
    const ok = await this.mail.send(i.email!, `${me.name} invited you to practise interviews together`, {
      heading: name ? `${name}, you're invited` : "You're invited",
      paragraphs: [
        `${me.name} invited you to qbank, a private practice notebook for software interviews: 478 questions across DSA, backend, LLD, AI engineering, system design and behavioural rounds, with real tests that run your code.`,
        ...(note ? [`“${note}” (${me.name})`] : []),
        `The link works once and expires in ${days} day${days === 1 ? '' : 's'}.`,
      ],
      cta: { label: 'Accept the invite', url: inviteLink(i.code) },
      footer: 'You got this email because a friend invited you. If you don’t know them, ignore it and the link will expire.',
    });
    if (!ok) throw new BadRequestException({ statusCode: 502, message: 'The invite was created but the email could not be sent. Copy the link instead.' });
    const at = new Date();
    await this.db.update(invites).set({ emailedAt: at }).where(eq(invites.id, i.id));
    return at;
  }

  @Delete('invites/:id')
  async deleteInvite(@Param('id', ParseUUIDPipe) id: string) {
    await this.db.delete(invites).where(and(eq(invites.id, id), isNull(invites.usedAt)));
    return { ok: true };
  }

  @Get('users')
  async users(): Promise<{ users: AdminUser[] }> {
    const rows = await this.db
      .select({
        u: users,
        // Fully qualified outer column: an unqualified "id" inside the subquery would bind to s.id.
        solved: sql<number>`(select count(*)::int from ${progress} p where p.user_id = "users"."id" and p.status = 'solved')`,
        subs: sql<number>`(select count(*)::int from ${submissions} s where s.user_id = "users"."id")`,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
    return {
      users: rows.map(({ u, solved, subs }) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        emailVerified: Boolean(u.emailVerifiedAt),
        solved,
        submissions: subs,
        lastActiveAt: u.lastActiveAt?.toISOString() ?? null,
        createdAt: u.createdAt.toISOString(),
        disabled: Boolean(u.disabledAt),
      })),
    };
  }

  @Patch('users/:id')
  async updateUser(@CurrentUser() me: UserRow, @Param('id', ParseUUIDPipe) id: string, @Body(new Zod(UpdateUser)) body: z.infer<typeof UpdateUser>) {
    if (id === me.id && (body.disabled || body.role === 'user')) {
      return { ok: false, message: "You can't disable or demote yourself." };
    }
    await this.db
      .update(users)
      .set({
        ...(body.disabled !== undefined ? { disabledAt: body.disabled ? new Date() : null } : {}),
        ...(body.role ? { role: body.role } : {}),
      })
      .where(eq(users.id, id));
    if (body.disabled) await this.sessions.destroyAll(id);
    return { ok: true };
  }

  @Get('queue')
  async queue(): Promise<QueueStats> {
    const c = await this.runs.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed');
    const workers = await this.runs.getWorkers();
    return { waiting: c.waiting ?? 0, active: c.active ?? 0, completed: c.completed ?? 0, failed: c.failed ?? 0, delayed: c.delayed ?? 0, workers: workers.length };
  }

  @Post('content/sync')
  async sync() {
    const r = await syncContent(this.db, config.contentDir);
    await this.content.invalidateCache();
    return r;
  }
}
