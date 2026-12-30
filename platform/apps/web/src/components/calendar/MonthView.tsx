import { useState } from 'react';
import { addDays, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, isToday, startOfDay, startOfMonth, startOfWeek } from 'date-fns';
import type { Todo } from '@qbank/shared';
import { cn } from '@/lib/utils';
import { TodoChip } from './TodoChip';

export function monthRange(cursor: Date) {
  const start = startOfWeek(startOfMonth(cursor));
  const end = startOfDay(addDays(endOfWeek(endOfMonth(cursor)), 1));
  return { start, end };
}

export function MonthView({
  cursor,
  todos,
  onDayClick,
  onTodoClick,
  onMove,
}: {
  cursor: Date;
  todos: Todo[];
  onDayClick: (d: Date) => void;
  onTodoClick: (t: Todo) => void;
  onMove: (todo: Todo, day: Date) => void;
}) {
  const { start, end } = monthRange(cursor);
  const days: Date[] = [];
  for (let d = start; d < end; d = addDays(d, 1)) days.push(d);
  const [dragOver, setDragOver] = useState<string | null>(null);

  return (
    <div className="overflow-hidden rounded-[3px] border border-border">
      <div className="grid grid-cols-7 border-b border-border bg-muted/40">
        {days.slice(0, 7).map((d) => (
          <div key={d.toISOString()} className="px-2 py-2 text-center text-xs font-medium text-muted-foreground">
            <span className="hidden sm:inline">{format(d, 'EEE')}</span>
            <span className="sm:hidden">{format(d, 'EEEEE')}</span>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d, i) => {
          const key = format(d, 'yyyy-MM-dd');
          const items = todos.filter((t) => isSameDay(new Date(t.dueAt), d)).sort((a, b) => +a.allDay - +b.allDay || a.dueAt.localeCompare(b.dueAt));
          const outside = !isSameMonth(d, cursor);
          return (
            <div
              key={key}
              role="button"
              tabIndex={0}
              onClick={() => onDayClick(d)}
              onKeyDown={(e) => e.key === 'Enter' && onDayClick(d)}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(key);
              }}
              onDragLeave={() => setDragOver((k) => (k === key ? null : k))}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(null);
                const id = e.dataTransfer.getData('text/todo-id');
                const t = todos.find((x) => x.id === id);
                if (t && !isSameDay(new Date(t.dueAt), d)) onMove(t, d);
              }}
              className={cn(
                'group min-h-20 cursor-pointer border-border p-1 text-left transition-colors hover:bg-accent/40 sm:min-h-28 sm:p-1.5',
                i % 7 !== 6 && 'border-r',
                i < days.length - 7 && 'border-b',
                outside && 'bg-muted/30',
                dragOver === key && 'bg-mark/30 ring-2 ring-inset ring-foreground/50',
              )}
            >
              <div className="mb-1 flex items-center justify-between">
                <span
                  className={cn(
                    'flex size-6 items-center justify-center rounded-[2px] font-mono text-xs tabular-nums',
                    isToday(d) ? 'bg-primary font-semibold text-primary-foreground' : outside ? 'text-muted-foreground/60' : 'text-foreground',
                  )}
                >
                  {format(d, 'd')}
                </span>
                <span className="hidden text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100 sm:inline">+ Add</span>
              </div>
              <div className="space-y-0.5">
                {items.slice(0, 3).map((t) => (
                  <TodoChip key={t.id} todo={t} onClick={onTodoClick} draggable compact />
                ))}
                {items.length > 3 && <p className="px-1 text-[10px] font-medium text-muted-foreground">+{items.length - 3} more</p>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
