import {
  type ArgumentMetadata,
  type ArgumentsHost,
  BadRequestException,
  Catch,
  createParamDecorator,
  type ExceptionFilter,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  type PipeTransform,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ZodError, type ZodType } from 'zod';
import type { users } from '../db/schema.js';

export type UserRow = typeof users.$inferSelect;
export interface AuthedRequest extends Request {
  user?: UserRow;
  sessionId?: string;
}

/** Validates a body or query against a zod schema: @Body(new Zod(LoginSchema)) */
@Injectable()
export class Zod<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}
  transform(value: unknown, _meta: ArgumentMetadata): T {
    const r = this.schema.safeParse(value ?? {});
    if (!r.success) throw zodToHttp(r.error);
    return r.data;
  }
}

export function zodToHttp(err: ZodError): BadRequestException {
  const issues = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  const first = issues[0];
  return new BadRequestException({
    statusCode: 400,
    message: first ? `${first.path ? first.path + ': ' : ''}${first.message}` : 'Invalid input',
    issues,
  });
}

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): UserRow => {
  const req = ctx.switchToHttp().getRequest<AuthedRequest>();
  return req.user!;
});

export class TooManyRequests extends HttpException {
  constructor(public readonly retryAfter: number, message = 'Too many requests. Try again shortly.') {
    super({ statusCode: 429, message }, HttpStatus.TOO_MANY_REQUESTS);
  }
}

/** Every error leaves as { statusCode, message, issues? }. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly log = new Logger('Http');
  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const req = host.switchToHttp().getRequest<Request>();
    if (exception instanceof ZodError) exception = zodToHttp(exception);
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (exception instanceof TooManyRequests) res.setHeader('Retry-After', String(exception.retryAfter));
      const payload =
        typeof body === 'string'
          ? { statusCode: status, message: body }
          : { statusCode: status, ...(body as object), message: normalizeMessage((body as { message?: unknown }).message, exception.message) };
      res.status(status).json(payload);
      return;
    }
    this.log.error(`${req.method} ${req.url}`, exception instanceof Error ? exception.stack : String(exception));
    res.status(500).json({ statusCode: 500, message: 'Something went wrong on our side.' });
  }
}

function normalizeMessage(m: unknown, fallback: string): string {
  if (Array.isArray(m)) return m.join(', ');
  return typeof m === 'string' ? m : fallback;
}

export const iso = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);
