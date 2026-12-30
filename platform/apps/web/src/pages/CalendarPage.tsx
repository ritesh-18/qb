import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { addDays, addMonths, addWeeks, format, setHours, setMinutes, startOfDay, startOfMonth } from 'date-fns';
import { CalendarRange, ChevronLeft, ChevronRight, GraduationCap, Plus } from 'lucide-react';
import type { Todo } from '@qbank/shared';
import { useTodos } from '@/lib/queries';
import { useTodoMutations } from '@/lib/todos';
import { cn } from '@/lib/utils';
import { Button, ErrorState, Skeleton } from '@/components/ui';
import { PageContainer, PageHeader } from '@/components/PageHeader';
import { MonthView, monthRange } from '@/components/calendar/MonthView';
import { WeekView, weekRange } from '@/components/calendar/WeekView';
import { AgendaView } from '@/components/calendar/AgendaView';
import { TodoDialog, type TodoDraft } from '@/components/calendar/TodoDialog';
import { StudyPlanDialog } from '@/components/calendar/StudyPlanDialog';

type View = 'month' | 'week' | 'agenda';
const VIEWS: { id: View; label: string }[] = [
  { id: 'month', label: 'Month' },
  { id: 'week', label: 'Week' },
  { id: 'agenda', label: 'Agenda' },
];

function rangeFor(view: View, cursor: Date) {
  if (view === 'month') return monthRange(cursor);
  if (view === 'week') return weekRange(cursor);
  const start = startOfDay(cursor);
  return { start, end: addDays(start, 30) };
}

export default function CalendarPage() {
  const [params, setParams] = useSearchParams();
  const view = (['month', 'week', 'agenda'].includes(params.get('view') ?? '') ? params.get('view') : 'month') as View;
  const [cursor, setCursor] = useState(() => new Date());
  const [dialog, setDialog] = useState<{ todo: Todo | null; draft: TodoDraft | null }>({ todo: null, draft: null });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const { update } = useTodoMutations();

  const { start, end } = useMemo(() => rangeFor(view, cursor), [view, cursor]);
  const todos = useTodos(start.toISOString(), end.toISOString());

  const step = (dir: 1 | -1) =>
    setCursor((c) => (view === 'month' ? addMonths(startOfMonth(c), dir) : view === 'week' ? addWeeks(c, dir) : addDays(c, 30 * dir)));

  const title =
    view === 'month'
      ? format(cursor, 'MMMM yyyy')
      : view === 'week'
        ? `${format(start, 'MMM d')} – ${format(addDays(end, -1), 'MMM d, yyyy')}`
        : `${format(start, 'MMM d')} – ${format(addDays(end, -1), 'MMM d, yyyy')}`;

  const openNew = (date: Date, allDay = false) => {
    setDialog({ todo: null, draft: { date, allDay } });
    setDialogOpen(true);
  };
  // "new todo" from the command bar lands here with ?new=1.
  useEffect(() => {
    if (params.get('new') === '1') {
      openNew(setHours(startOfDay(new Date()), 9));
      const next = new URLSearchParams(params);
      next.delete('new');
      setParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const openEdit = (todo: Todo) => {
    setDialog({ todo, draft: null });
    setDialogOpen(true);
  };

  const move = (t: Todo, day: Date) => {
    const old = new Date(t.dueAt);
    const due = setMinutes(setHours(day, old.getHours()), old.getMinutes());
    const shift = due.getTime() - old.getTime();
    update.mutate({ id: t.id, dueAt: due.toISOString(), remindAt: t.remindAt ? new Date(new Date(t.remindAt).getTime() + shift).toISOString() : null });
  };

  const addButton = (
    <Button onClick={() => openNew(setHours(startOfDay(new Date()), 9))}>
      <Plus /> New todo
    </Button>
  );

  return (
    <PageContainer className="max-w-7xl">
      <PageHeader
        title="Calendar"
        description="Plan your practice, set reminders and tick things off."
        actions={
          <>
            <Button variant="outline" onClick={() => setPlanOpen(true)}>
              <GraduationCap /> Start 12-week study plan
            </Button>
            {addButton}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => setCursor(new Date())}>
            Today
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => step(-1)} aria-label="Previous">
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => step(1)} aria-label="Next">
            <ChevronRight />
          </Button>
        </div>
        <h2 className="display text-2xl">{title}</h2>
        {todos.isFetching && !todos.isPending && <span className="size-1.5 animate-pulse rounded-[1px] bg-foreground" aria-label="Refreshing" />}
        <div className="ml-auto flex gap-1 rounded-[3px] border border-border p-1">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setParams(v.id === 'month' ? {} : { view: v.id }, { replace: true })}
              className={cn('rounded-[2px] px-3 py-1 font-mono text-[12.5px] transition-colors', view === v.id ? 'bg-foreground text-background' : 'text-ink-2 hover:text-foreground')}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {todos.isError && !todos.data ? (
        <ErrorState error={todos.error} title="Couldn't load your calendar" onRetry={() => todos.refetch()} />
      ) : todos.isPending ? (
        <Skeleton className="h-[36rem] w-full" />
      ) : view === 'month' ? (
        <MonthView cursor={cursor} todos={todos.data} onDayClick={(d) => openNew(d, false)} onTodoClick={openEdit} onMove={move} />
      ) : view === 'week' ? (
        <WeekView cursor={cursor} todos={todos.data} onSlotClick={(d, allDay) => openNew(d, allDay)} onTodoClick={openEdit} />
      ) : (
        <AgendaView todos={todos.data} onTodoClick={openEdit} onEmptyAdd={addButton} />
      )}

      {view === 'month' && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarRange className="size-3.5" /> Click a day to add a todo. Drag a todo to move it to another day.
        </p>
      )}

      <TodoDialog open={dialogOpen} onOpenChange={setDialogOpen} todo={dialog.todo} draft={dialog.draft} />
      <StudyPlanDialog open={planOpen} onOpenChange={setPlanOpen} />
    </PageContainer>
  );
}
