import { useCallback, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface SplitPaneProps {
  direction: 'horizontal' | 'vertical';
  first: ReactNode;
  second: ReactNode;
  /** Initial size of the first pane, in percent. */
  initial?: number;
  min?: number;
  max?: number;
  storageKey?: string;
  /** When true, the second pane takes only its natural size and the handle is hidden. */
  secondCollapsed?: boolean;
  className?: string;
}

function readStored(key: string | undefined, fallback: number) {
  if (!key) return fallback;
  try {
    const v = Number(localStorage.getItem(key));
    return Number.isFinite(v) && v > 0 && v < 100 ? v : fallback;
  } catch {
    return fallback;
  }
}

/** A minimal resizable split with a draggable handle (pointer + keyboard). */
export function SplitPane({ direction, first, second, initial = 50, min = 20, max = 80, storageKey, secondCollapsed, className }: SplitPaneProps) {
  const [size, setSize] = useState(() => readStored(storageKey, initial));
  const [dragging, setDragging] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const horizontal = direction === 'horizontal';

  const commit = useCallback(
    (v: number) => {
      const clamped = Math.max(min, Math.min(max, v));
      setSize(clamped);
      if (storageKey) {
        try {
          localStorage.setItem(storageKey, String(clamped));
        } catch {
          /* ignore */
        }
      }
    },
    [min, max, storageKey],
  );

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    commit(horizontal ? ((e.clientX - r.left) / r.width) * 100 : ((e.clientY - r.top) / r.height) * 100);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    setDragging(false);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 2;
    if ((horizontal && e.key === 'ArrowLeft') || (!horizontal && e.key === 'ArrowUp')) commit(size - step);
    else if ((horizontal && e.key === 'ArrowRight') || (!horizontal && e.key === 'ArrowDown')) commit(size + step);
    else return;
    e.preventDefault();
  };

  return (
    <div ref={ref} className={cn('flex min-h-0 min-w-0', horizontal ? 'flex-row' : 'flex-col', dragging && 'select-none', className)}>
      <div className="relative flex min-h-0 min-w-0 flex-col overflow-hidden" style={secondCollapsed ? { flex: '1 1 0%' } : { flex: `0 0 ${size}%` }}>
        {first}
        {dragging && <div className="absolute inset-0 z-10" />}
      </div>
      {!secondCollapsed && (
        <div
          role="separator"
          aria-orientation={horizontal ? 'vertical' : 'horizontal'}
          aria-valuenow={Math.round(size)}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onKeyDown={onKeyDown}
          onDoubleClick={() => commit(initial)}
          className={cn(
            'group relative z-20 flex shrink-0 touch-none items-center justify-center bg-border transition-colors hover:bg-primary/50 focus-visible:bg-primary/60 focus-visible:outline-none',
            horizontal ? 'w-px cursor-col-resize' : 'h-px cursor-row-resize',
            dragging && 'bg-primary/60',
          )}
        >
          <span className={cn('absolute rounded-full bg-muted-foreground/30 transition-colors group-hover:bg-primary', horizontal ? 'h-8 w-1' : 'h-1 w-8')} />
          <span className={cn('absolute', horizontal ? '-inset-x-2 inset-y-0' : '-inset-y-2 inset-x-0')} />
        </div>
      )}
      <div className={cn('relative flex min-h-0 min-w-0 flex-col overflow-hidden', secondCollapsed ? 'shrink-0' : 'flex-1')}>
        {second}
        {dragging && <div className="absolute inset-0 z-10" />}
      </div>
    </div>
  );
}
