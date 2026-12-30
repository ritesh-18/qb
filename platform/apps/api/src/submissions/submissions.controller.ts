import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import type { z } from 'zod';
import { CreateSubmissionSchema } from '@qbank/shared';
import { CurrentUser, type UserRow, Zod } from '../common/http.js';
import { SubmissionsService } from './submissions.service.js';

@Controller('submissions')
export class SubmissionsController {
  constructor(private readonly submissions: SubmissionsService) {}

  @Post()
  create(@CurrentUser() user: UserRow, @Body(new Zod(CreateSubmissionSchema)) body: z.infer<typeof CreateSubmissionSchema>) {
    return this.submissions.create(user, body);
  }

  @Get()
  list(@CurrentUser() user: UserRow, @Query('questionId') questionId?: string, @Query('limit') limit?: string) {
    return this.submissions.list(user, questionId || undefined, Math.min(Math.max(Number(limit) || 20, 1), 100));
  }

  @Get(':id')
  get(@CurrentUser() user: UserRow, @Param('id', ParseUUIDPipe) id: string) {
    return this.submissions.get(user, id);
  }
}
