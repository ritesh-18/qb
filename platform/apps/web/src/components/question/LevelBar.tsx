import type { LevelId, LevelResult } from '@qbank/shared';
import { cn } from '@/lib/utils';
import { levelState } from '@/lib/levels';
import { Tooltip } from '@/components/ui';

/**
 * Level switcher for level-mode questions: each level is its own workspace
 * (description section, code and runs). Shows the best result per level.
 */
export function LevelBar({
  ids,
  titles,
  results,
  active,
  onChange,
  disabled = {},
}: {
  ids: LevelId[];
  titles: string[];
  results: LevelResult[];
  active: LevelId;
  onChange: (l: LevelId) => void;
  /** Levels the current language can't run, with the reason (shown as a tooltip). */
  disabled?: Partial<Record<LevelId, string>>;
}) {
  const doneCount = ids.filter((id) => levelState(results, id).state === 'passed').length;
  return (
    <div className="flex shrink-0 items-stretch gap-0 overflow-x-auto border-b border-border bg-paper scroll-thin" role="tablist" aria-label="Levels">
      {ids.map((id, i) => {
        const s = levelState(results, id);
        const title = (titles[i] ?? id).replace(/^L\d\s*[·:\-–—]?\s*/, '');
        const isActive = id === active;
        const blocked = disabled[id];
        const button = (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-disabled={!!blocked}
            disabled={!!blocked}
            onClick={() => onChange(id)}
            className={cn(
              'group relative flex min-w-0 max-w-[22rem] shrink-0 items-center gap-2.5 border-r border-border px-4 py-2.5 text-left transition-colors',
              isActive ? 'bg-background' : 'hover:bg-accent/60',
              blocked && 'cursor-not-allowed opacity-45 hover:bg-transparent',
            )}
          >
            {isActive && <span className="absolute inset-x-0 top-0 h-[3px] bg-foreground" aria-hidden />}
            <span
              className={cn(
                'grid size-6 shrink-0 place-items-center rounded-[2px] border font-mono text-[11px] font-semibold',
                s.state === 'passed'
                  ? 'border-pass bg-pass text-white dark:text-[#0e1a13]'
                  : s.state === 'partial'
                    ? 'border-warning text-warning'
                    : s.state === 'failed'
                      ? 'border-fail text-fail'
                      : isActive
                        ? 'border-foreground text-foreground'
                        : 'border-foreground/30 text-muted-foreground',
              )}
            >
              {s.state === 'passed' ? '✓' : id}
            </span>
            <span className="min-w-0">
              <span className={cn('block truncate text-[13px]', isActive ? 'font-medium text-foreground' : 'text-ink-2')}>{title}</span>
              <span className="block font-mono text-[10.5px] text-muted-foreground">
                {id} · {blocked ? 'not in this language' : s.total ? `${s.passed}/${s.total} tests` : 'not run yet'}
              </span>
            </span>
          </button>
        );
        return blocked ? (
          <Tooltip key={id} content={blocked}>
            <span className="flex shrink-0">{button}</span>
          </Tooltip>
        ) : (
          button
        );
      })}
      <span className="ml-auto hidden shrink-0 items-center px-4 font-mono text-[11px] text-muted-foreground md:flex">
        {doneCount}/{ids.length} levels passed
      </span>
    </div>
  );
}
