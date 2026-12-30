import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';
import { and, asc, eq, gte, inArray, lt } from 'drizzle-orm';
import type { z } from 'zod';
import type { CreateTodoSchema, StudyPlanSchema, Todo, TodoColor, UpdateTodoSchema } from '@qbank/shared';
import type { UserRow } from '../common/http.js';
import { addDays, dayOfWeek, zonedToUtc } from '../common/time.js';
import { DB, type Db, questions, todos } from '../db/db.js';
import { NOTIFY_Q, type NotifyJob } from '../jobs/queues.module.js';

type TRow = typeof todos.$inferSelect;

export function toTodo(t: TRow, questionTitle: string | null): Todo {
  return {
    id: t.id,
    title: t.title,
    notes: t.notes,
    questionId: t.questionId,
    questionTitle,
    dueAt: t.dueAt.toISOString(),
    allDay: t.allDay,
    remindAt: t.remindAt?.toISOString() ?? null,
    repeat: t.repeat,
    color: t.color as TodoColor,
    doneAt: t.doneAt?.toISOString() ?? null,
    createdAt: t.createdAt.toISOString(),
  };
}

/** BullMQ custom job ids must not contain ':'. One reminder job per (todo, remindAt). */
const reminderJobId = (todoId: string, remindAt: Date) => `todo-${todoId}-${remindAt.getTime()}`;

@Injectable()
export class TodosService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(NOTIFY_Q) private readonly queue: Queue<NotifyJob>,
  ) {}

  private async withTitles(rows: TRow[]): Promise<Todo[]> {
    const ids = [...new Set(rows.map((r) => r.questionId).filter(Boolean))] as string[];
    const titles = ids.length ? await this.db.select({ id: questions.id, title: questions.title }).from(questions).where(inArray(questions.id, ids)) : [];
    const map = new Map(titles.map((t) => [t.id, t.title]));
    return rows.map((r) => toTodo(r, r.questionId ? (map.get(r.questionId) ?? null) : null));
  }

  async list(user: UserRow, from: Date, to: Date) {
    const rows = await this.db
      .select()
      .from(todos)
      .where(and(eq(todos.userId, user.id), gte(todos.dueAt, from), lt(todos.dueAt, to)))
      .orderBy(asc(todos.dueAt))
      .limit(2000);
    return { todos: await this.withTitles(rows) };
  }

  private async own(user: UserRow, id: string): Promise<TRow> {
    const [row] = await this.db.select().from(todos).where(and(eq(todos.id, id), eq(todos.userId, user.id))).limit(1);
    if (!row) throw new NotFoundException({ statusCode: 404, message: 'Todo not found.' });
    return row;
  }

  private async checkQuestion(id: string | null | undefined) {
    if (!id) return;
    const [q] = await this.db.select({ id: questions.id }).from(questions).where(eq(questions.id, id)).limit(1);
    if (!q) throw new BadRequestException({ statusCode: 400, message: 'Linked question not found.' });
  }

  private async schedule(t: TRow) {
    if (!t.remindAt || t.doneAt) return;
    const delay = t.remindAt.getTime() - Date.now();
    if (delay < -60_000) return; // in the past: don't fire late reminders
    await this.queue.add(
      'todo-reminder',
      { kind: 'todo-reminder', todoId: t.id, remindAt: t.remindAt.toISOString() },
      { jobId: reminderJobId(t.id, t.remindAt), delay: Math.max(delay, 0), removeOnComplete: true, removeOnFail: { age: 7 * 86_400 } },
    );
  }

  private async unschedule(t: TRow) {
    if (t.remindAt) await this.queue.remove(reminderJobId(t.id, t.remindAt)).catch(() => 0);
  }

  async create(user: UserRow, input: z.infer<typeof CreateTodoSchema>) {
    await this.checkQuestion(input.questionId);
    const [row] = await this.db
      .insert(todos)
      .values({
        userId: user.id,
        title: input.title,
        notes: input.notes,
        questionId: input.questionId,
        dueAt: new Date(input.dueAt),
        allDay: input.allDay,
        remindAt: input.remindAt ? new Date(input.remindAt) : null,
        repeat: input.repeat,
        color: input.color,
      })
      .returning();
    await this.schedule(row!);
    return (await this.withTitles([row!]))[0]!;
  }

  async update(user: UserRow, id: string, input: z.infer<typeof UpdateTodoSchema>) {
    const before = await this.own(user, id);
    if (input.questionId !== undefined) await this.checkQuestion(input.questionId);
    const patch: Partial<typeof todos.$inferInsert> = { updatedAt: new Date() };
    if (input.title !== undefined) patch.title = input.title;
    if (input.notes !== undefined) patch.notes = input.notes;
    if (input.questionId !== undefined) patch.questionId = input.questionId;
    if (input.dueAt !== undefined) patch.dueAt = new Date(input.dueAt);
    if (input.allDay !== undefined) patch.allDay = input.allDay;
    if (input.remindAt !== undefined) patch.remindAt = input.remindAt ? new Date(input.remindAt) : null;
    if (input.repeat !== undefined) patch.repeat = input.repeat;
    if (input.color !== undefined) patch.color = input.color;
    // Moving the due date without touching the reminder keeps the same lead time.
    if (input.dueAt !== undefined && input.remindAt === undefined && before.remindAt) {
      patch.remindAt = new Date(before.remindAt.getTime() + (new Date(input.dueAt).getTime() - before.dueAt.getTime()));
    }
    const completing = input.done === true && !before.doneAt;
    if (input.done !== undefined) patch.doneAt = input.done ? (before.doneAt ?? new Date()) : null;

    await this.unschedule(before);
    const [row] = await this.db.update(todos).set(patch).where(eq(todos.id, id)).returning();
    await this.schedule(row!);

    // Completing a repeating todo creates the next occurrence.
    if (completing && row!.repeat !== 'none') {
      const step = row!.repeat === 'daily' ? 1 : 7;
      const shift = (d: Date | null) => (d ? new Date(d.getTime() + step * 86_400_000) : null);
      const [next] = await this.db
        .insert(todos)
        .values({
          userId: user.id,
          title: row!.title,
          notes: row!.notes,
          questionId: row!.questionId,
          dueAt: shift(row!.dueAt)!,
          allDay: row!.allDay,
          remindAt: shift(row!.remindAt),
          repeat: row!.repeat,
          color: row!.color,
        })
        .returning();
      await this.schedule(next!);
    }
    return (await this.withTitles([row!]))[0]!;
  }

  async remove(user: UserRow, id: string) {
    const row = await this.own(user, id);
    await this.unschedule(row);
    await this.db.delete(todos).where(eq(todos.id, id));
  }

  /**
   * Fills the calendar with the 12-week plan from practice/README.md: one todo per study day
   * (Monday to Saturday; Saturday is review), each linking the day's questions in its notes.
   */
  async studyPlan(user: UserRow, input: z.infer<typeof StudyPlanSchema>) {
    const all = await this.db
      .select({ id: questions.id, track: questions.track, number: questions.number, title: questions.title, section: questions.section })
      .from(questions)
      .where(and(eq(questions.archived, false), eq(questions.published, true), eq(questions.source, 'git')))
      .orderBy(asc(questions.track), asc(questions.number));
    type Q = (typeof all)[number];
    const pick = (track: string, pred: (q: Q) => boolean = () => true) => all.filter((q) => q.track === track && pred(q));
    const inSections = (names: string[]) => (q: Q) => names.includes(q.section ?? '');

    const blocks: { weeks: string; focus: string; items: Q[] }[] = [
      { weeks: '1-2', focus: 'DSA arrays, two pointers, sliding window, stacks. Write your story bank.', items: [...pick('behavioral', (q) => q.number === 0), ...pick('dsa', inSections(['Arrays and hashing', 'Two pointers and sliding window', 'Stacks and queues']))] },
      { weeks: '3-4', focus: 'DSA binary search, linked lists, trees. HLD framework and three designs.', items: [...pick('hld', (q) => q.number <= 3), ...pick('dsa', inSections(['Binary search', 'Linked lists', 'Trees']))] },
      { weeks: '5-6', focus: 'DSA heaps, backtracking, graphs. SDE caching, rate limiting, concurrency.', items: [...pick('dsa', inSections(['Heaps and intervals', 'Backtracking', 'Graphs'])), ...pick('sde', inSections(['Caching', 'Rate limiting', 'Resilience and concurrency']))] },
      { weeks: '7-8', focus: 'DSA dynamic programming and greedy. LLD and five more HLD designs.', items: [...pick('dsa', inSections(['1-D dynamic programming', '2-D dynamic programming', 'Greedy, bits and math'])), ...pick('sde', (q) => q.number >= 65 && q.number <= 92), ...pick('hld', (q) => q.number >= 4 && q.number <= 8)] },
      { weeks: '9-10', focus: 'Distributed systems (or AI track), two Bug Squash rounds a week.', items: [...pick('sde', inSections(['Distributed basics and API patterns', 'Distributed systems', 'Distributed transactions, events and security'])), ...pick('bug-squash', (q) => q.number <= 4)] },
      { weeks: '11-12', focus: 'Mock interviews: coding, LLD, HLD and behavioural each week. Puzzles. Revisit mistakes.', items: [...pick('behavioral', (q) => q.number >= 1 && q.number <= 12), ...pick('puzzles', (q) => q.number >= 1 && q.number <= 10), ...pick('hld', (q) => q.number >= 9 && q.number <= 12)] },
    ];

    const values: (typeof todos.$inferInsert)[] = [];
    let date = input.startDate;
    const nextStudyDay = () => {
      while (dayOfWeek(date) === 0) date = addDays(date, 1); // skip Sundays
      const d = date;
      date = addDays(date, 1);
      return d;
    };
    const tz = user.timezone;
    const hour = input.remindHour ?? 9;
    blocks.forEach((block, b) => {
      // 12 study days per 2-week block (Mon-Sat x 2); Saturdays are review days.
      const studyDays: string[] = [];
      for (let i = 0; i < 12; i++) studyDays.push(nextStudyDay());
      const workDays = studyDays.filter((d) => dayOfWeek(d) !== 6);
      const per = Math.ceil(block.items.length / workDays.length);
      workDays.forEach((d, i) => {
        const items = block.items.slice(i * per, (i + 1) * per);
        if (!items.length) return;
        const dueAt = zonedToUtc(d, hour, 0, tz);
        values.push({
          userId: user.id,
          title: `Week ${b * 2 + (studyDays.indexOf(d) < 6 ? 1 : 2)}: ${items.length === 1 ? items[0]!.title : `${items[0]!.title} + ${items.length - 1} more`}`,
          notes: `${block.focus}\n\n${items.map((q) => `- [${q.title}](/q/${q.id})`).join('\n')}`,
          questionId: items[0]!.id,
          dueAt,
          allDay: false,
          remindAt: input.remindHour === null ? null : dueAt,
          repeat: 'none',
          color: (['blue', 'violet', 'green', 'amber', 'red', 'slate'] as const)[b] ?? 'blue',
        });
      });
      studyDays
        .filter((d) => dayOfWeek(d) === 6)
        .forEach((d) => {
          values.push({
            userId: user.id,
            title: 'Weekly review',
            notes: 'Redo anything you could not solve this week without the solution. Update your notes and story bank.',
            questionId: null,
            dueAt: zonedToUtc(d, hour, 0, tz),
            allDay: false,
            remindAt: input.remindHour === null ? null : zonedToUtc(d, hour, 0, tz),
            repeat: 'none',
            color: 'slate',
          });
        });
    });
    const rows = values.length ? await this.db.insert(todos).values(values).returning() : [];
    for (const r of rows) await this.schedule(r);
    return { created: rows.length };
  }
}
