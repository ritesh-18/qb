import { useEffect, useState, type FormEvent } from 'react';
import { format, parse } from 'date-fns';
import { CheckCircle2, Circle, Trash2 } from 'lucide-react';
import { TODO_COLORS, type Repeat, type Todo, type TodoColor } from '@qbank/shared';
import { TODO_COLOR_CLASSES, useTodoMutations } from '@/lib/todos';
import { cn } from '@/lib/utils';
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Field, Input, Select, Switch, Textarea } from '@/components/ui';
import { QuestionPicker } from './QuestionPicker';

type ReminderOption = 'none' | 'at' | '10m' | '1h' | '1d' | 'custom';
const OFFSETS: Record<Exclude<ReminderOption, 'none' | 'custom'>, number> = { at: 0, '10m': 10, '1h': 60, '1d': 1440 };

export interface TodoDraft {
  date: Date;
  allDay?: boolean;
}

function reminderFrom(todo: Todo): { opt: ReminderOption; custom: string } {
  if (!todo.remindAt) return { opt: 'none', custom: '' };
  const diff = Math.round((new Date(todo.dueAt).getTime() - new Date(todo.remindAt).getTime()) / 60_000);
  const hit = (Object.entries(OFFSETS) as [ReminderOption, number][]).find(([, m]) => m === diff);
  return hit ? { opt: hit[0], custom: '' } : { opt: 'custom', custom: format(new Date(todo.remindAt), "yyyy-MM-dd'T'HH:mm") };
}

export function TodoDialog({
  open,
  onOpenChange,
  todo,
  draft,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  todo: Todo | null;
  draft: TodoDraft | null;
}) {
  const { create, update, remove } = useTodoMutations();
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('09:00');
  const [allDay, setAllDay] = useState(false);
  const [reminder, setReminder] = useState<ReminderOption>('none');
  const [customRemind, setCustomRemind] = useState('');
  const [repeat, setRepeat] = useState<Repeat>('none');
  const [color, setColor] = useState<TodoColor>('blue');
  const [questionId, setQuestionId] = useState<string | null>(null);
  const [questionTitle, setQuestionTitle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (todo) {
      const due = new Date(todo.dueAt);
      setTitle(todo.title);
      setNotes(todo.notes);
      setDate(format(due, 'yyyy-MM-dd'));
      setTime(format(due, 'HH:mm'));
      setAllDay(todo.allDay);
      const r = reminderFrom(todo);
      setReminder(r.opt);
      setCustomRemind(r.custom);
      setRepeat(todo.repeat);
      setColor(todo.color);
      setQuestionId(todo.questionId);
      setQuestionTitle(todo.questionTitle);
    } else {
      const d = draft?.date ?? new Date();
      setTitle('');
      setNotes('');
      setDate(format(d, 'yyyy-MM-dd'));
      const hasTime = d.getHours() !== 0 || d.getMinutes() !== 0;
      setTime(hasTime ? format(d, 'HH:mm') : '09:00');
      setAllDay(draft?.allDay ?? false);
      setReminder('none');
      setCustomRemind('');
      setRepeat('none');
      setColor('blue');
      setQuestionId(null);
      setQuestionTitle(null);
    }
  }, [open, todo, draft]);

  const pending = create.isPending || update.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Give it a title.');
    if (!date) return setError('Pick a date.');
    const due = parse(`${date} ${allDay ? '00:00' : time || '09:00'}`, 'yyyy-MM-dd HH:mm', new Date());
    if (Number.isNaN(due.getTime())) return setError('That date or time is invalid.');
    let remindAt: string | null = null;
    if (reminder === 'custom') {
      if (!customRemind) return setError('Pick when to remind you.');
      remindAt = new Date(customRemind).toISOString();
    } else if (reminder !== 'none') {
      const base = allDay ? parse(`${date} 09:00`, 'yyyy-MM-dd HH:mm', new Date()) : due;
      remindAt = new Date(base.getTime() - OFFSETS[reminder] * 60_000).toISOString();
    }
    const body = { title: title.trim(), notes, dueAt: due.toISOString(), allDay, remindAt, repeat, color, questionId };
    const done = { onSuccess: () => onOpenChange(false) };
    if (todo) update.mutate({ id: todo.id, ...body }, done);
    else create.mutate(body, done);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{todo ? 'Edit todo' : 'New todo'}</DialogTitle>
          <DialogDescription>{todo ? 'Update the details or tick it off.' : 'Plan a practice session or a reminder.'}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          {error && <p className="rounded-[3px] bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <Field label="Title" htmlFor="todo-title">
            <Input id="todo-title" autoFocus value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Solve 2 sliding-window problems" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Field label="Date" htmlFor="todo-date">
              <Input id="todo-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Time" htmlFor="todo-time">
              <Input id="todo-time" type="time" value={time} disabled={allDay} onChange={(e) => setTime(e.target.value)} />
            </Field>
            <label className="flex h-9 items-center gap-2 text-sm">
              <Switch checked={allDay} onCheckedChange={setAllDay} aria-label="All day" /> All day
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Reminder" htmlFor="todo-remind">
              <Select id="todo-remind" value={reminder} onChange={(e) => setReminder(e.target.value as ReminderOption)}>
                <option value="none">No reminder</option>
                <option value="at">{allDay ? 'At 9:00 that day' : 'At the time'}</option>
                <option value="10m">10 minutes before</option>
                <option value="1h">1 hour before</option>
                <option value="1d">1 day before</option>
                <option value="custom">Custom…</option>
              </Select>
            </Field>
            <Field label="Repeat" htmlFor="todo-repeat">
              <Select id="todo-repeat" value={repeat} onChange={(e) => setRepeat(e.target.value as Repeat)}>
                <option value="none">Doesn't repeat</option>
                <option value="daily">Every day</option>
                <option value="weekly">Every week</option>
              </Select>
            </Field>
          </div>
          {reminder === 'custom' && (
            <Field label="Remind me at" htmlFor="todo-custom">
              <Input id="todo-custom" type="datetime-local" value={customRemind} onChange={(e) => setCustomRemind(e.target.value)} />
            </Field>
          )}
          <Field label="Colour">
            <div className="flex gap-2">
              {TODO_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={c}
                  aria-pressed={color === c}
                  onClick={() => setColor(c)}
                  className={cn(
                    'size-7 rounded-[2px] ring-offset-2 ring-offset-background transition',
                    TODO_COLOR_CLASSES[c].swatch,
                    color === c ? 'ring-2 ring-foreground/60' : 'opacity-70 hover:opacity-100',
                  )}
                />
              ))}
            </div>
          </Field>
          <Field label="Linked question">
            <QuestionPicker
              value={questionId}
              label={questionTitle}
              onChange={(id, t) => {
                setQuestionId(id);
                setQuestionTitle(t);
                if (id && !title.trim() && t) setTitle(`Practise: ${t}`);
              }}
            />
          </Field>
          <Field label="Notes" htmlFor="todo-notes">
            <Textarea id="todo-notes" rows={3} value={notes} maxLength={5000} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
          </Field>
          <DialogFooter className="items-center pt-2 sm:justify-between">
            <div className="flex gap-2">
              {todo && (
                <>
                  <Button
                    variant="ghost"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    loading={remove.isPending}
                    onClick={() => remove.mutate(todo.id, { onSuccess: () => onOpenChange(false) })}
                  >
                    <Trash2 /> Delete
                  </Button>
                  <Button variant="outline" onClick={() => update.mutate({ id: todo.id, done: !todo.doneAt }, { onSuccess: () => onOpenChange(false) })}>
                    {todo.doneAt ? <Circle /> : <CheckCircle2 />}
                    {todo.doneAt ? 'Mark not done' : 'Mark done'}
                  </Button>
                </>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={pending}>
                {todo ? 'Save changes' : 'Add todo'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
