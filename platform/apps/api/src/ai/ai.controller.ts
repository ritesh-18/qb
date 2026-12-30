import { Body, Controller, Delete, Get, Post, Query, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { z } from 'zod';
import { AiChatSchema } from '@qbank/shared';
import { AdminOnly } from '../auth/decorators.js';
import { type AuthedRequest, CurrentUser, type UserRow, Zod } from '../common/http.js';
import { AiService } from './ai.service.js';

@Controller('ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Get('status')
  status(@CurrentUser() user: UserRow) {
    return this.ai.status(user);
  }

  @Get('thread')
  thread(@CurrentUser() user: UserRow, @Query('questionId') questionId?: string) {
    return this.ai.thread(user, questionId || null);
  }

  @Delete('thread')
  async clear(@CurrentUser() user: UserRow, @Query('questionId') questionId?: string) {
    await this.ai.clear(user, questionId || null);
    return { ok: true };
  }

  /** Streams the reply as server-sent events (POST, so the browser uses fetch, not EventSource). */
  @Post('chat')
  async chat(@CurrentUser() user: UserRow, @Body(new Zod(AiChatSchema)) body: z.infer<typeof AiChatSchema>, @Req() req: AuthedRequest, @Res() res: Response) {
    const ctrl = new AbortController();
    res.on('close', () => ctrl.abort());
    await this.ai.chat(user, body, res, ctrl.signal);
  }

  @AdminOnly()
  @Get('usage')
  usage() {
    return this.ai.usage();
  }
}
