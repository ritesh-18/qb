import { useState } from 'react';
import { Columns2, Eye, PenLine } from 'lucide-react';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';
import { Markdown } from '@/components/Markdown';

type Mode = 'split' | 'write' | 'preview';

/** Markdown textarea with a live preview (side by side on wide screens, tabs otherwise). */
export function MarkdownEditor({
  value,
  onChange,
  track,
  label,
  minHeight = '28rem',
}: {
  value: string;
  onChange: (v: string) => void;
  track?: string;
  label: string;
  minHeight?: string;
}) {
  const wide = useMediaQuery('(min-width: 1024px)');
  const [mode, setMode] = useState<Mode>('split');
  const effective: Mode = !wide && mode === 'split' ? 'write' : mode;
  const modes: { id: Mode; icon: typeof Eye; label: string }[] = [
    ...(wide ? [{ id: 'split' as const, icon: Columns2, label: 'Split' }] : []),
    { id: 'write', icon: PenLine, label: 'Write' },
    { id: 'preview', icon: Eye, label: 'Preview' },
  ];

  return (
    <div className="overflow-hidden rounded-[3px] border border-border">
      <div className="flex items-center justify-between border-b border-border bg-muted/40 px-3 py-1.5">
        <span className="font-mono text-xs text-muted-foreground">{label}</span>
        <div className="flex gap-1 rounded-[3px] border border-border bg-background p-1">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={cn('flex items-center gap-1 rounded-[2px] px-2 py-0.5 text-xs font-medium', effective === m.id ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground')}
            >
              <m.icon className="size-3.5" /> {m.label}
            </button>
          ))}
        </div>
      </div>
      <div className={cn('grid', effective === 'split' && 'grid-cols-2 divide-x divide-border')} style={{ height: minHeight }}>
        {effective !== 'preview' && (
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            spellCheck={false}
            className="h-full w-full resize-none bg-background p-4 font-mono text-[13px] leading-relaxed outline-none scroll-thin"
            placeholder="Write markdown…"
          />
        )}
        {effective !== 'write' && (
          <div className="h-full overflow-y-auto bg-background p-5 scroll-thin">
            {value.trim() ? <Markdown track={track}>{value}</Markdown> : <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
