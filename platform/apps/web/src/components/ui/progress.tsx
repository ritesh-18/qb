import { cn } from '@/lib/utils';

/** A thin ink rule that fills up. */
export function Progress({
  value,
  className,
  barClassName,
}: {
  value: number; // 0..100
  className?: string;
  barClassName?: string;
}) {
  const v = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v)}
      className={cn('h-[3px] w-full overflow-hidden bg-border', className)}
    >
      <div className={cn('h-full bg-foreground transition-[width] duration-500', barClassName)} style={{ width: `${v}%` }} />
    </div>
  );
}
