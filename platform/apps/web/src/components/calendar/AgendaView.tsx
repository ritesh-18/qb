import { format, isToday, isTomorrow, startOfDay } from 'date-fns';
import { CalendarX2, CheckCircle2, Circle, Link2, Repeat } from 'lucide-react';
import { Link } from 'react-router';
import type { Todo } from '@qbank/shared';
import { TODO_COLOR_CLASSES, useTodoMutations } from '@/lib/todos';
import { cn, questionHref } from '@/lib/utils';
import { EmptyState } from '@/components/ui';

export function AgendaView({ todos, onTodoClick, onEmptyAdd }: { todos: Todo[]; onTodoClick: (t: Todo) => void; onEmptyAdd?: React.ReactNode }) {
  const { update } = useTodoMutations();
  if (!todos.length) return <EmptyState icon={CalendarX2} title="Nothing scheduled" description="No todos in this period." action={onEmptyAdd} />;

  const groups = new Map<string, Todo[]>();
  for (const t of [...todos].sort((a, b) => a.dueAt.localeCompare(b.dueAt))) {
    const k = startOfDay(new Date(t.dueAt)).toISOString();
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(t);
  }

  return (
    <div className="space-y-6">
      {[...groups.entries()].map(([k, items]) => {
        const d = new Date(k);
        return (
          <section key={k} className="grid gap-3 sm:grid-cols-[9rem_1fr]">
            <div className="sm:pt-2">
              <p className={cn('text-sm font-semibold', isToday(d) && 'marked')}>{isToday(d) ? 'Today' : isTomorrow(d) ? 'Tomorrow' : format(d, 'EEEE')}</p>
              <p className="text-xs text-muted-foreground">{format(d, 'MMM d, yyyy')}</p>
            </div>
            <ul className="divide-y divide-border overflow-hidden rounded-[3px] border border-border">
              {items.map((t) => {
                const done = !!t.doneAt;
                return (
                  <li key={t.id} className="flex items-start gap-3 bg-card px-4 py-3 transition-colors hover:bg-accent/40">
                    <button
                      type="button"
                      aria-label={done ? 'Mark as not done' : 'Mark as done'}
                      onClick={() => update.mutate({ id: t.id, done: !done })}
                      className="mt-0.5 text-muted-foreground hover:text-success"
                    >
                      {done ? <CheckCircle2 className="size-[18px] text-success" /> : <Circle className="size-[18px]" />}
                    </button>
                    <button type="button" onClick={() => onTodoClick(t)} className="min-w-0 flex-1 text-left">
                      <p className={cn('text-sm font-medium', done && 'text-muted-foreground line-through')}>{t.title}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <span className={cn('size-2 rounded-[1px]', TODO_COLOR_CLASSES[t.color]?.dot)} />
                          {t.allDay ? 'All day' : format(new Date(t.dueAt), 'p')}
                        </span>
                        {t.repeat !== 'none' && (
                          <span className="flex items-center gap-1">
                            <Repeat className="size-3" /> {t.repeat}
                          </span>
                        )}
                        {t.notes && <span className="truncate">{t.notes}</span>}
                      </p>
                    </button>
                    {t.questionId && (
                      <Link to={questionHref(t.questionId)} className="flex shrink-0 items-center gap-1 text-xs font-medium text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">
                        <Link2 className="size-3.5" /> <span className="hidden max-w-40 truncate sm:inline">{t.questionTitle ?? 'Open'}</span>
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
