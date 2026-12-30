import { useEffect, useRef, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import type { QuestionDetail } from '@qbank/shared';
import { useUpdateProgress } from '@/lib/queries';
import { Textarea } from '@/components/ui';
import { cn } from '@/lib/utils';

/** Personal notes, autosaved to the progress endpoint. */
export function NotesPanel({ q, className, rows = 12 }: { q: QuestionDetail; className?: string; rows?: number }) {
  const [value, setValue] = useState(q.progress.notes ?? '');
  const [state, setState] = useState<'idle' | 'dirty' | 'saving' | 'saved' | 'error'>('idle');
  const m = useUpdateProgress(q.track, q.slug);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(value);
  latest.current = value;

  const save = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setState('saving');
    m.mutate({ notes: latest.current }, { onSuccess: () => setState('saved'), onError: () => setState('error') });
  };

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
        m.mutate({ notes: latest.current });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Your notes</p>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          {state === 'saving' && (
            <>
              <Loader2 className="size-3 animate-spin" /> Saving…
            </>
          )}
          {state === 'saved' && (
            <>
              <Check className="size-3 text-success" /> Saved
            </>
          )}
          {state === 'dirty' && 'Unsaved'}
          {state === 'error' && <span className="text-destructive">Couldn't save</span>}
        </span>
      </div>
      <Textarea
        value={value}
        rows={rows}
        maxLength={20_000}
        placeholder="Approach, edge cases, things to revisit… Only you can see these."
        onChange={(e) => {
          setValue(e.target.value);
          setState('dirty');
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(save, 1000);
        }}
        onBlur={() => timer.current && save()}
        className="resize-y font-mono text-[13px] leading-relaxed"
      />
      <p className="text-xs text-muted-foreground">Saved automatically. Private to you.</p>
    </div>
  );
}
