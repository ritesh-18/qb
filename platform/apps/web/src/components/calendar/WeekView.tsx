import { useEffect, useRef } from 'react';
import { addDays, format, isSameDay, isToday, setHours, startOfWeek } from 'date-fns';
import type { Todo } from '@qbank/shared';
import { cn } from '@/lib/utils';
import { TodoChip } from './TodoChip';

const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function weekRange(cursor: Date) {
  const start = startOfWeek(cursor);
  return { start, end: addDays(start, 7) };
}

export function WeekView({
  cursor,
  todos,
  onSlotClick,
  onTodoClick,
}: {
  cursor: Date;
  todos: Todo[];
  onSlotClick: (d: Date, allDay: boolean) => void;
  onTodoClick: (t: Todo) => void;
}) {
  const { start } = weekRange(cursor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroller.current?.scrollTo({ top: 7 * 48 });
  }, []);

  return (
    <div className="overflow-hidden rounded-[3px] border border-border">
      <div className="overflow-x-auto scroll-thin">
        <div className="min-w-[44rem]">
          <div className="grid grid-cols-[3.5rem_repeat(7,1fr)] border-b border-border bg-muted/40">
            <div />
            {days.map((d) => (
              <div key={d.toISOString()} className="border-l border-border px-2 py-2 text-center">
                <p className="text-xs text-muted-foreground">{format(d, 'EEE')}</p>
                <p className={cn('mx-auto mt-0.5 flex size-7 items-center justify-center rounded-[2px] font-mono text-sm font-medium', isToday(d) && 'bg-primary text-primary-foreground')}>
                  {format(d, 'd')}
                </p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-[3.5rem_repeat(7,1fr)] border-b border-border">
            <div className="py-1.5 pr-2.5 text-right font-mono text-[10px] text-muted-foreground">all day</div>
            {days.map((d) => (
              <div key={d.toISOString()} onClick={() => onSlotClick(d, true)} className="min-h-9 cursor-pointer space-y-0.5 border-l border-border p-1 hover:bg-accent/40">
                {todos
                  .filter((t) => t.allDay && isSameDay(new Date(t.dueAt), d))
                  .map((t) => (
                    <TodoChip key={t.id} todo={t} onClick={onTodoClick} />
                  ))}
              </div>
            ))}
          </div>
          <div ref={scroller} className="max-h-[60vh] overflow-y-auto scroll-thin">
            {HOURS.map((h) => (
              <div key={h} className="grid grid-cols-[3.5rem_repeat(7,1fr)]">
                <div className="relative h-12 border-t border-border/40 pr-2.5 pt-1 text-right font-mono text-[10px] text-muted-foreground">
                  <span>{format(setHours(new Date(2000, 0, 1), h), 'HH:mm')}</span>
                </div>
                {days.map((d) => {
                  const items = todos.filter((t) => !t.allDay && isSameDay(new Date(t.dueAt), d) && new Date(t.dueAt).getHours() === h);
                  return (
                    <div
                      key={d.toISOString()}
                      onClick={() => onSlotClick(setHours(d, h), false)}
                      className={cn('h-12 cursor-pointer space-y-0.5 overflow-hidden border-l border-t border-border/70 p-0.5 hover:bg-accent/40', isToday(d) && 'bg-mark/10')}
                    >
                      {items.map((t) => (
                        <TodoChip key={t.id} todo={t} onClick={onTodoClick} />
                      ))}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
