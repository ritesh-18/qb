import { Inject, Injectable } from '@nestjs/common';
import { DB, type Db, events } from '../db/db.js';

export type EventType =
  | 'page_view'
  | 'question_open'
  | 'question_time'
  | 'solution_reveal'
  | 'hint_open'
  | 'search'
  | 'run_submitted'
  | 'question_solved'
  | 'login'
  | 'question_created';

/** Writes rows into the month-partitioned events table. Activity heatmaps and streaks read from here. */
@Injectable()
export class EventsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async record(userId: string, type: EventType, questionId: string | null = null, payload: Record<string, unknown> = {}) {
    await this.db.insert(events).values({ userId, type, questionId, payload } as typeof events.$inferInsert);
  }

  async recordMany(userId: string, list: { type: EventType; questionId?: string | null; payload?: Record<string, unknown> }[]) {
    if (!list.length) return;
    await this.db.insert(events).values(
      list.map((e) => ({ userId, type: e.type, questionId: e.questionId ?? null, payload: e.payload ?? {} }) as typeof events.$inferInsert),
    );
  }
}
