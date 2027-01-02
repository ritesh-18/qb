import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Req, Res } from '@nestjs/common';
import type { Request } from 'express';
import { Inject } from '@nestjs/common';
import { Redis } from 'ioredis';
import type { Response } from 'express';
import { z } from 'zod';
import { CreateDocSchema, LANGUAGES, InterviewSettingsSchema, InterviewTurnSchema, SpeechTtsSchema, StartInterviewSchema, type InterviewSettings } from '@qbank/shared';
import { DocsService } from './docs.service.js';
import { AdminOnly } from '../auth/decorators.js';
import { CurrentUser, TooManyRequests, type UserRow, Zod } from '../common/http.js';
import { rateLimit, REDIS } from '../redis/redis.module.js';
import { SpeechService } from './speech.service.js';
import { InterviewService } from './interview.service.js';
import { defaultInterviewSettings, InterviewSettingsService } from './settings.service.js';

const EndSchema = z.object({
  files: z
    .record(z.string().max(120), z.string().max(30_000))
    .refine((f) => Object.keys(f).length <= 10)
    .nullable()
    .default(null),
  language: z.enum(LANGUAGES).nullable().default(null),
});

@Controller('interviews')
export class InterviewController {
  constructor(
    private readonly iv: InterviewService,
    private readonly settings: InterviewSettingsService,
    private readonly speech: SpeechService,
    private readonly docs: DocsService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  // ── resumes and job descriptions (custom interviews) ──

  @Get('docs')
  listDocs(@CurrentUser() user: UserRow) {
    return this.docs.list(user);
  }

  /** Pasted text: { kind, name, text }. */
  @Post('docs')
  async createDoc(@CurrentUser() user: UserRow, @Body(new Zod(CreateDocSchema)) body: z.infer<typeof CreateDocSchema>) {
    await this.parseLimit(user);
    return this.docs.create(user, body.kind, body.name, body.text);
  }

  /** A file as the raw body (PDF, DOCX or text, up to 5 MB): /interviews/docs/upload?kind=resume&name=cv.pdf */
  @Post('docs/upload')
  async uploadDoc(@CurrentUser() user: UserRow, @Req() req: Request) {
    const kind = req.query.kind === 'jd' ? 'jd' : req.query.kind === 'resume' ? 'resume' : null;
    if (!kind) throw new BadRequestException({ statusCode: 400, message: 'kind must be resume or jd.' });
    const name = String(req.query.name ?? (kind === 'jd' ? 'Job description' : 'Resume')).slice(0, 120) || 'Untitled';
    if (!Buffer.isBuffer(req.body)) throw new BadRequestException({ statusCode: 400, message: 'Send the file as the request body.' });
    if (req.body.length > 5 * 1024 * 1024) throw new BadRequestException({ statusCode: 400, message: 'Files up to 5 MB.' });
    await this.parseLimit(user);
    return this.docs.fromFile(user, kind, name, req.body);
  }

  @Get('docs/match')
  match(@CurrentUser() user: UserRow, @Req() req: Request) {
    const resumeId = String(req.query.resumeId ?? '');
    const jdId = String(req.query.jdId ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(resumeId) || !/^[0-9a-f-]{36}$/i.test(jdId)) throw new BadRequestException({ statusCode: 400, message: 'resumeId and jdId are required.' });
    return this.docs.match(user, resumeId, jdId);
  }

  @Delete('docs/:docId')
  async removeDoc(@CurrentUser() user: UserRow, @Param('docId', ParseUUIDPipe) id: string) {
    await this.docs.remove(user, id);
    return { ok: true };
  }

  private async parseLimit(user: UserRow) {
    const wait = await rateLimit(this.redis, `doc:${user.id}`, 10, 60);
    if (wait) throw new TooManyRequests(wait, 'Too many uploads in a minute.');
  }

  // ── speech (the browser records and plays; everything else happens here) ──

  /** One sentence of the interviewer's voice. Returns audio (WAV from Kokoro, MP3 from Polly). */
  @Post('speech/tts')
  async tts(@CurrentUser() user: UserRow, @Body(new Zod(SpeechTtsSchema)) body: z.infer<typeof SpeechTtsSchema>, @Res() res: Response) {
    const wait = await rateLimit(this.redis, `tts:${user.id}`, 150, 60);
    if (wait) throw new TooManyRequests(wait, 'Too much speech in a minute.');
    const s = await this.settings.get();
    if (!s.voiceEnabled) throw new BadRequestException({ statusCode: 400, message: 'Voice is switched off. You can type your answers.' });
    const a = await this.speech.tts(body.text, body.voice, body.speed, s);
    res.setHeader('Content-Type', a.contentType);
    res.setHeader('X-Speech-Engine', a.engine);
    res.setHeader('Cache-Control', 'no-store');
    res.end(a.data);
  }

  /** One spoken answer (16 kHz mono WAV, raw body) to text. */
  @Post('speech/stt')
  async stt(@CurrentUser() user: UserRow, @Req() req: Request) {
    const wait = await rateLimit(this.redis, `stt:${user.id}`, 60, 60);
    if (wait) throw new TooManyRequests(wait, 'Too many recordings in a minute.');
    const body = req.body as unknown;
    if (!Buffer.isBuffer(body) || body.length < 1000) throw new BadRequestException({ statusCode: 400, message: 'No audio received.' });
    const s = await this.settings.get();
    if (!s.voiceEnabled) throw new BadRequestException({ statusCode: 400, message: 'Voice is switched off. You can type your answers.' });
    return this.speech.stt(body, s);
  }

  @AdminOnly()
  @Get('admin/speech')
  async speechHealth() {
    return this.speech.health(await this.settings.get());
  }

  @Get('config')
  config(@CurrentUser() user: UserRow) {
    return this.iv.config(user);
  }

  @Get()
  list(@CurrentUser() user: UserRow) {
    return this.iv.list(user);
  }

  @Post()
  start(@CurrentUser() user: UserRow, @Body(new Zod(StartInterviewSchema)) body: z.infer<typeof StartInterviewSchema>) {
    return this.iv.start(user, body);
  }

  // Admin routes come before ":id" so "settings" isn't read as an id.
  @AdminOnly()
  @Get('settings')
  getSettings() {
    return this.settings.get().then((value) => ({ value, defaults: defaultInterviewSettings() }));
  }

  @AdminOnly()
  @Put('settings')
  async putSettings(@CurrentUser() user: UserRow, @Body(new Zod(InterviewSettingsSchema)) body: InterviewSettings) {
    return { value: await this.settings.update(body, user.id), defaults: defaultInterviewSettings() };
  }

  @AdminOnly()
  @Post('settings/reset')
  async resetSettings(@CurrentUser() user: UserRow) {
    return { value: await this.settings.reset(user.id), defaults: defaultInterviewSettings() };
  }

  @AdminOnly()
  @Get('admin/stats')
  stats() {
    return this.iv.adminStats();
  }

  @Get(':id')
  get(@CurrentUser() user: UserRow, @Param('id', ParseUUIDPipe) id: string) {
    return this.iv.get(user, id);
  }

  /** Streams the interviewer's reply as server-sent events. */
  @Post(':id/turn')
  async turn(@CurrentUser() user: UserRow, @Param('id', ParseUUIDPipe) id: string, @Body(new Zod(InterviewTurnSchema)) body: z.infer<typeof InterviewTurnSchema>, @Res() res: Response) {
    const ctrl = new AbortController();
    res.on('close', () => ctrl.abort());
    await this.iv.turn(user, id, body, res, ctrl.signal);
  }

  @Post(':id/end')
  end(@CurrentUser() user: UserRow, @Param('id', ParseUUIDPipe) id: string, @Body(new Zod(EndSchema)) body: z.infer<typeof EndSchema>) {
    return this.iv.end(user, id, body.files, body.language);
  }

  @Delete(':id')
  async remove(@CurrentUser() user: UserRow, @Param('id', ParseUUIDPipe) id: string) {
    await this.iv.remove(user, id);
    return { ok: true };
  }
}
