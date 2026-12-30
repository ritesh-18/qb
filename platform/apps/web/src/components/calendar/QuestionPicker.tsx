import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Check, ChevronsUpDown, Loader2, Search, X } from 'lucide-react';
import { TRACK_INFO } from '@qbank/shared';
import { useQuestions } from '@/lib/queries';
import { useDebouncedValue } from '@/hooks/useDebounce';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui';

/** Searchable picker over /questions?q=… */
export function QuestionPicker({
  value,
  label,
  onChange,
}: {
  value: string | null;
  label: string | null;
  onChange: (id: string | null, title: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const debounced = useDebouncedValue(term.trim(), 200);
  const q = useQuestions({ q: debounced || undefined, limit: 20 }, open && debounced.length > 0);
  const results = (q.data ?? []).slice(0, 20);

  return (
    <div className="flex gap-2">
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button
            type="button"
            className="flex h-9 min-w-0 flex-1 items-center justify-between gap-2 rounded-[3px] border border-input bg-card/60 px-3 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <span className={cn('truncate', !value && 'text-muted-foreground')}>{value ? (label ?? value) : 'Link a question (optional)'}</span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={6}
            className="z-[60] w-[var(--radix-popover-trigger-width)] min-w-72 overflow-hidden rounded-[3px] border border-foreground/30 bg-popover shadow-[4px_4px_0_0_color-mix(in_oklab,var(--color-foreground)_10%,transparent)] data-[state=open]:animate-fade-in"
          >
            <div className="relative border-b border-border p-2">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input autoFocus value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search all questions…" className="h-8 pl-8" />
            </div>
            <div className="max-h-64 overflow-y-auto p-1 scroll-thin">
              {!debounced ? (
                <p className="px-3 py-6 text-center text-xs text-muted-foreground">Type to search by title or topic.</p>
              ) : q.isFetching && !q.data ? (
                <p className="flex items-center justify-center gap-2 px-3 py-6 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" /> Searching…
                </p>
              ) : q.isError ? (
                <p className="px-3 py-6 text-center text-xs text-destructive">Search failed.</p>
              ) : results.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-muted-foreground">No questions found.</p>
              ) : (
                results.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      onChange(r.id, r.title);
                      setOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-[3px] px-2 py-1.5 text-left text-sm hover:bg-accent"
                  >
                    <Check className={cn('size-4 shrink-0', value === r.id ? 'opacity-100' : 'opacity-0')} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{r.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {TRACK_INFO[r.track]?.name} · #{r.number}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {value && (
        <button type="button" aria-label="Remove linked question" onClick={() => onChange(null, null)} className="flex size-9 items-center justify-center rounded-[3px] border border-input text-muted-foreground hover:bg-accent">
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
