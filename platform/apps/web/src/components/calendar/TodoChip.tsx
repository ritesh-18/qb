import { format } from 'date-fns';
import { Check, Repeat } from 'lucide-react';
import type { Todo } from '@qbank/shared';
import { TODO_COLOR_CLASSES } from '@/lib/todos';
import { cn } from '@/lib/utils';

export function TodoChip({ todo, onClick, draggable, compact }: { todo: Todo; onClick: (t: Todo) => void; draggable?: boolean; compact?: boolean }) {
  const c = TODO_COLOR_CLASSES[todo.color] ?? TODO_COLOR_CLASSES.blue;
  const done = !!todo.doneAt;
  return (
    <button
      type="button"
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/todo-id', todo.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onClick={(e) => {
        e.stopPropagation();
        onClick(todo);
      }}
      title={todo.title}
      className={cn(
        'flex w-full min-w-0 items-center gap-1 rounded-[2px] border-l-[3px] px-1.5 py-0.5 text-left text-[11px] font-medium leading-tight transition hover:brightness-95 dark:hover:brightness-125',
        c.chip,
        done && 'opacity-55',
        draggable && 'cursor-grab active:cursor-grabbing',
      )}
    >
      {done ? <Check className="size-3 shrink-0" /> : !todo.allDay && !compact && <span className="shrink-0 font-mono tabular-nums opacity-75">{format(new Date(todo.dueAt), 'HH:mm')}</span>}
      <span className={cn('truncate', done && 'line-through')}>{todo.title}</span>
      {todo.repeat !== 'none' && <Repeat className="ml-auto size-2.5 shrink-0 opacity-60" />}
    </button>
  );
}
