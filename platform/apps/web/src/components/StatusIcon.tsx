import type { QuestionStatus } from '@qbank/shared';
import { cn } from '@/lib/utils';
import { Tooltip } from '@/components/ui';

/** Notebook checkboxes: empty = not started, half-filled = attempted, filled with a tick = solved. */
export function StatusIcon({ status, className }: { status: QuestionStatus; className?: string }) {
  const box = 'grid size-4 shrink-0 place-items-center rounded-[2px] border';
  if (status === 'solved')
    return (
      <Tooltip content="Solved">
        <span className={cn(box, 'border-pass bg-pass text-white dark:text-[#0e1a13]', className)} aria-label="Solved">
          <svg viewBox="0 0 12 12" className="size-3" aria-hidden>
            <path d="M2.5 6.2l2.2 2.2 4.8-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
          </svg>
        </span>
      </Tooltip>
    );
  if (status === 'attempted')
    return (
      <Tooltip content="Attempted">
        <span className={cn(box, 'overflow-hidden border-warning', className)} aria-label="Attempted">
          <span className="h-full w-full bg-[linear-gradient(135deg,transparent_50%,var(--color-warning)_50%)]" />
        </span>
      </Tooltip>
    );
  return <span className={cn(box, 'border-foreground/25', className)} aria-label="Not started" />;
}
