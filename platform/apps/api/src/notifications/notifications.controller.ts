import { Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Query, Sse } from '@nestjs/common';
import type { Observable } from 'rxjs';
import { CurrentUser, type UserRow } from '../common/http.js';
import { NotificationsService } from './notifications.service.js';
import { type SseMessage, StreamService } from './stream.service.js';

@Controller()
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly stream: StreamService,
  ) {}

  @Get('notifications')
  list(@CurrentUser() user: UserRow, @Query('limit') limit?: string) {
    return this.notifications.list(user.id, Math.min(Math.max(Number(limit) || 30, 1), 100));
  }

  @Post('notifications/read-all')
  @HttpCode(200)
  async readAll(@CurrentUser() user: UserRow) {
    await this.notifications.markRead(user.id);
    return { ok: true };
  }

  @Post('notifications/:id/read')
  @HttpCode(200)
  async read(@CurrentUser() user: UserRow, @Param('id', ParseUUIDPipe) id: string) {
    await this.notifications.markRead(user.id, id);
    return { ok: true };
  }

  /** Server-sent events: notifications and submission updates, pushed live. */
  @Sse('stream')
  @Header('X-Accel-Buffering', 'no')
  @Header('Cache-Control', 'no-cache, no-transform')
  events(@CurrentUser() user: UserRow): Observable<SseMessage> {
    return this.stream.connect(user.id);
  }
}
