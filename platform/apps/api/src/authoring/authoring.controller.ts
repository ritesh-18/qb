import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import type { z } from 'zod';
import { AuthoredQuestionSchema, NEW_QUESTION_TEMPLATE, UpdateAuthoredQuestionSchema } from '@qbank/shared';
import { CurrentUser, type UserRow, Zod } from '../common/http.js';
import { AuthoringService } from './authoring.service.js';

@Controller('authoring')
export class AuthoringController {
  constructor(private readonly authoring: AuthoringService) {}

  @Get('template')
  template() {
    return NEW_QUESTION_TEMPLATE;
  }

  @Get('questions')
  list(@CurrentUser() user: UserRow) {
    return this.authoring.list(user);
  }

  @Post('questions')
  create(@CurrentUser() user: UserRow, @Body(new Zod(AuthoredQuestionSchema)) body: z.infer<typeof AuthoredQuestionSchema>) {
    return this.authoring.create(user, body);
  }

  @Get('questions/:track/:slug')
  get(@CurrentUser() user: UserRow, @Param('track') track: string, @Param('slug') slug: string) {
    return this.authoring.get(user, `${track}/${slug}`);
  }

  @Patch('questions/:track/:slug')
  update(@CurrentUser() user: UserRow, @Param('track') track: string, @Param('slug') slug: string, @Body(new Zod(UpdateAuthoredQuestionSchema)) body: z.infer<typeof UpdateAuthoredQuestionSchema>) {
    return this.authoring.update(user, `${track}/${slug}`, body);
  }

  @Post('questions/:track/:slug/verify')
  @HttpCode(200)
  verify(@CurrentUser() user: UserRow, @Param('track') track: string, @Param('slug') slug: string) {
    return this.authoring.verify(user, `${track}/${slug}`);
  }

  @Post('questions/:track/:slug/publish')
  @HttpCode(200)
  publish(@CurrentUser() user: UserRow, @Param('track') track: string, @Param('slug') slug: string) {
    return this.authoring.publish(user, `${track}/${slug}`, true);
  }

  @Post('questions/:track/:slug/unpublish')
  @HttpCode(200)
  unpublish(@CurrentUser() user: UserRow, @Param('track') track: string, @Param('slug') slug: string) {
    return this.authoring.publish(user, `${track}/${slug}`, false);
  }

  @Delete('questions/:track/:slug')
  async remove(@CurrentUser() user: UserRow, @Param('track') track: string, @Param('slug') slug: string) {
    await this.authoring.remove(user, `${track}/${slug}`);
    return { ok: true };
  }

  @Get('questions/:track/:slug/export')
  export(@CurrentUser() user: UserRow, @Param('track') track: string, @Param('slug') slug: string) {
    return this.authoring.export(user, `${track}/${slug}`);
  }
}
