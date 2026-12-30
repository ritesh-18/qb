import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AdminController } from './admin/admin.controller.js';
import { AiController } from './ai/ai.controller.js';
import { AiService } from './ai/ai.service.js';
import { AuthController, MeController } from './auth/auth.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthService } from './auth/auth.service.js';
import { SessionsService } from './auth/sessions.service.js';
import { AuthoringController } from './authoring/authoring.controller.js';
import { AuthoringService } from './authoring/authoring.service.js';
import { AllExceptionsFilter } from './common/http.js';
import { ContentController } from './content/content.controller.js';
import { ContentService } from './content/content.service.js';
import { DbModule } from './db/db.module.js';
import { EventsController } from './events/events.controller.js';
import { EventsService } from './events/events.service.js';
import { HealthController } from './health.controller.js';
import { InterviewController } from './interview/interview.controller.js';
import { InterviewService } from './interview/interview.service.js';
import { InterviewSettingsService } from './interview/settings.service.js';
import { SpeechService } from './interview/speech.service.js';
import { DocsService } from './interview/docs.service.js';
import { NotifyProcessor } from './jobs/notify.processor.js';
import { QueuesModule } from './jobs/queues.module.js';
import { MailService } from './mail/mail.service.js';
import { NotificationsController } from './notifications/notifications.controller.js';
import { NotificationsService } from './notifications/notifications.service.js';
import { StreamService } from './notifications/stream.service.js';
import { RedisModule } from './redis/redis.module.js';
import { StatsController } from './stats/stats.controller.js';
import { StatsService } from './stats/stats.service.js';
import { SubmissionsController } from './submissions/submissions.controller.js';
import { SubmissionsService } from './submissions/submissions.service.js';
import { TodosController } from './todos/todos.controller.js';
import { TodosService } from './todos/todos.service.js';

@Module({
  imports: [DbModule, RedisModule, QueuesModule],
  controllers: [
    HealthController,
    AuthController,
    MeController,
    ContentController,
    SubmissionsController,
    StatsController,
    TodosController,
    NotificationsController,
    EventsController,
    AuthoringController,
    AdminController,
    AiController,
    InterviewController,
  ],
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    SessionsService,
    AuthService,
    MailService,
    EventsService,
    ContentService,
    StreamService,
    NotificationsService,
    SubmissionsService,
    StatsService,
    TodosService,
    AuthoringService,
    NotifyProcessor,
    AiService,
    InterviewService,
    InterviewSettingsService,
    SpeechService,
    DocsService,
  ],
})
export class AppModule {}
