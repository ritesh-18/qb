import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { config } from './config.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  app.set('trust proxy', 1); // behind Caddy / nginx / a load balancer
  app.setGlobalPrefix('api');
  app.useBodyParser('json', { limit: '1mb' }); // submissions carry up to 500 KB of code
  // Spoken answers for /interviews/speech/stt: 16 kHz mono WAV, about 32 KB a second (cap ~3 minutes).
  // Resume / JD uploads for /interviews/docs/upload: PDF, DOCX or text, up to 5 MB.
  app.useBodyParser('raw', {
    type: ['audio/wav', 'audio/x-wav', 'audio/wave', 'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'text/markdown', 'application/octet-stream'],
    limit: '6mb',
  });
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(cookieParser());

  const origins = new Set([config.appUrl, config.apiUrl, ...config.allowedOrigins]);
  if (config.allowedOrigins.length) app.enableCors({ origin: [...origins], credentials: true });

  // CSRF: state-changing requests must carry a custom header (a cross-site form can't set it)
  // and, when the browser sends an Origin, it must be one of ours.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.headers.origin;
    if (req.headers['x-requested-with'] !== 'qbank' || (origin && !origins.has(origin))) {
      res.status(403).json({ statusCode: 403, message: 'Request blocked (CSRF check failed).' });
      return;
    }
    next();
  });

  app.enableShutdownHooks();
  await app.listen(config.port);
  Logger.log(`API on http://localhost:${config.port}/api (${config.env}), content from ${config.contentDir}`, 'Bootstrap');
}

void bootstrap();
