import { bigint, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Activity events. The table is PARTITIONED BY RANGE (created_at), one partition per month,
 * created by a hand-written migration (drizzle-kit can't express partitioning). It is declared
 * here for queries only; drizzle.config.ts points at schema.ts, so drizzle-kit never sees it.
 */
export const events = pgTable(
  'events',
  {
    id: bigint('id', { mode: 'number' }).notNull(),
    userId: uuid('user_id').notNull(),
    type: text('type').notNull(),
    questionId: text('question_id'),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.id, t.createdAt] })],
);
