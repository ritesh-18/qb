import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, isNull } from 'drizzle-orm';
import type { AppNotification } from '@qbank/shared';
import { config } from '../config.js';
import { DB, type Db, notifications, users } from '../db/db.js';
import { MailService } from '../mail/mail.service.js';
import { StreamService } from './stream.service.js';

type Row = typeof notifications.$inferSelect;

export function toNotification(n: Row): AppNotification {
  return {
    id: n.id,
    type: n.type as AppNotification['type'],
    title: n.title,
    body: n.body,
    link: n.link,
    readAt: n.readAt?.toISOString() ?? null,
    createdAt: n.createdAt.toISOString(),
  };
}

export interface NotifyInput {
  type: AppNotification['type'];
  title: string;
  body?: string;
  link?: string | null;
}

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly stream: StreamService,
    private readonly mail: MailService,
  ) {}

  /** In-app notification (stored + pushed live) and/or an email, depending on the flags. */
  async notify(userId: string, n: NotifyInput, opts: { inApp?: boolean; email?: boolean; ctaLabel?: string } = { inApp: true }) {
    if (opts.inApp !== false) {
      const [row] = await this.db
        .insert(notifications)
        .values({ userId, type: n.type, title: n.title, body: n.body ?? '', link: n.link ?? null })
        .returning();
      await this.stream.publish(userId, { type: 'notification', notification: toNotification(row!) });
    }
    if (opts.email) {
      const [u] = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (u?.emailVerifiedAt && !u.disabledAt) {
        await this.mail.send(u.email, n.title, {
          heading: n.title,
          paragraphs: (n.body ?? '').split('\n').filter(Boolean),
          cta: n.link ? { label: opts.ctaLabel ?? 'Open', url: `${config.appUrl}${n.link}` } : undefined,
        });
      }
    }
  }

  async list(userId: string, limit: number) {
    const rows = await this.db.select().from(notifications).where(eq(notifications.userId, userId)).orderBy(desc(notifications.createdAt)).limit(limit);
    const [unread] = await this.db
      .select({ n: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
    return { notifications: rows.map(toNotification), unread: unread?.n ?? 0 };
  }

  async markRead(userId: string, id?: string) {
    await this.db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt), ...(id ? [eq(notifications.id, id)] : [])));
  }
}
