import { Body, Controller, Get, HttpCode, Param, Patch, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { LANGUAGES, SaveDraftSchema, UpdateProgressSchema } from '@qbank/shared';
import { CurrentUser, type UserRow, Zod } from '../common/http.js';
import { ContentService } from './content.service.js';

const ListQuery = z.object({
  track: z.string().max(20).optional(),
  q: z.string().max(100).optional(),
  status: z.enum(['solved', 'attempted', 'todo', '']).optional(),
  bookmarked: z.string().optional(),
  section: z.string().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(1000).optional(),
});

const SolutionQuery = z.object({ language: z.enum(LANGUAGES).default('ts') });

@Controller()
export class ContentController {
  constructor(private readonly content: ContentService) {}

  @Get('tracks')
  tracks(@CurrentUser() user: UserRow) {
    return this.content.tracks(user);
  }

  @Get('questions')
  list(@CurrentUser() user: UserRow, @Query(new Zod(ListQuery)) q: z.infer<typeof ListQuery>) {
    return this.content.list(user, {
      track: q.track || undefined,
      q: q.q?.trim() || undefined,
      status: q.status || undefined,
      bookmarked: q.bookmarked === '1' || q.bookmarked === 'true',
      section: q.section || undefined,
      limit: q.limit,
    });
  }

  @Get('questions/:track/:slug')
  detail(@CurrentUser() user: UserRow, @Param('track') track: string, @Param('slug') slug: string) {
    return this.content.detail(user, `${track}/${slug}`);
  }

  @Get('questions/:track/:slug/solution')
  solution(@CurrentUser() user: UserRow, @Param('track') track: string, @Param('slug') slug: string, @Query(new Zod(SolutionQuery)) q: z.infer<typeof SolutionQuery>) {
    return this.content.solution(user, `${track}/${slug}`, q.language);
  }

  @Put('questions/:track/:slug/draft')
  @HttpCode(200)
  async draft(@CurrentUser() user: UserRow, @Param('track') track: string, @Param('slug') slug: string, @Body(new Zod(SaveDraftSchema)) body: z.infer<typeof SaveDraftSchema>) {
    await this.content.saveDraft(user, `${track}/${slug}`, body.files, body.language);
    return { ok: true };
  }

  @Patch('questions/:track/:slug/progress')
  progress(@CurrentUser() user: UserRow, @Param('track') track: string, @Param('slug') slug: string, @Body(new Zod(UpdateProgressSchema)) body: z.infer<typeof UpdateProgressSchema>) {
    return this.content.updateProgress(user, `${track}/${slug}`, body);
  }
}
