import { useState } from 'react';
import { format, nextMonday } from 'date-fns';
import { GraduationCap } from 'lucide-react';
import { useTodoMutations } from '@/lib/todos';
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Field, Input, Select } from '@/components/ui';

export function StudyPlanDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { studyPlan } = useTodoMutations();
  const [startDate, setStartDate] = useState(() => format(nextMonday(new Date()), 'yyyy-MM-dd'));
  const [hour, setHour] = useState('9');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-2 flex size-10 items-center justify-center rounded-[3px] border border-foreground text-foreground">
            <GraduationCap className="size-5" />
          </div>
          <DialogTitle>Start the 12-week study plan</DialogTitle>
          <DialogDescription>We'll fill your calendar with daily sessions across all tracks for 12 weeks. You can edit or delete any of them later.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Start date" htmlFor="sp-start">
            <Input id="sp-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </Field>
          <Field label="Daily reminder" htmlFor="sp-hour">
            <Select id="sp-hour" value={hour} onChange={(e) => setHour(e.target.value)}>
              <option value="none">No reminders</option>
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {format(new Date(2000, 0, 1, h), 'h:00 a')}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            loading={studyPlan.isPending}
            disabled={!startDate}
            onClick={() => studyPlan.mutate({ startDate, remindHour: hour === 'none' ? null : Number(hour) }, { onSuccess: () => onOpenChange(false) })}
          >
            Create plan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
