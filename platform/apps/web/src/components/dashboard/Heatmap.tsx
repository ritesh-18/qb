import { useMemo, useRef, useState } from 'react';
import { addDays, format, parseISO, startOfWeek, subDays } from 'date-fns';
import { cn } from '@/lib/utils';

const LEVELS = [
  'bg-foreground/[0.07]',
  'bg-[#176a45]/30 dark:bg-[#52b886]/25',
  'bg-[#176a45]/55 dark:bg-[#52b886]/45',
  'bg-[#176a45]/80 dark:bg-[#52b886]/70',
  'bg-[#0f4a30] dark:bg-[#7cd9a8]',
];

function level(count: number, max: number) {
  if (count <= 0) return 0;
  if (max <= 4) return Math.min(4, count);
  const r = count / max;
  return r > 0.75 ? 4 : r > 0.5 ? 3 : r > 0.25 ? 2 : 1;
}

export function Heatmap({ data }: { data: { date: string; count: number }[] }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ x: number; y: number; date: string; count: number } | null>(null);

  const { weeks, max, months, total } = useMemo(() => {
    const map = new Map(data.map((d) => [d.date, d.count]));
    const end = data.length ? parseISO(data[data.length - 1]!.date) : new Date();
    const start = startOfWeek(subDays(end, 364));
    const weeks: { date: string; count: number; future: boolean }[][] = [];
    const months: { label: string; col: number }[] = [];
    let d = start;
    let col = 0;
    let lastMonth = -1;
    while (d <= end) {
      const week: { date: string; count: number; future: boolean }[] = [];
      for (let i = 0; i < 7; i++) {
        const key = format(d, 'yyyy-MM-dd');
        week.push({ date: key, count: map.get(key) ?? 0, future: d > end });
        if (i === 0 && d.getMonth() !== lastMonth && d.getDate() <= 7) {
          months.push({ label: format(d, 'MMM'), col });
          lastMonth = d.getMonth();
        }
        d = addDays(d, 1);
      }
      weeks.push(week);
      col++;
    }
    const max = Math.max(0, ...data.map((x) => x.count));
    const total = data.reduce((n, x) => n + x.count, 0);
    return { weeks, max, months, total };
  }, [data]);

  return (
    <div ref={wrapRef} className="relative">
      <div className="overflow-x-auto pb-1 scroll-thin">
        <div className="inline-block min-w-full">
          <div className="relative mb-1 ml-7 h-4 font-mono text-[10px] text-muted-foreground">
            {months.map((m) => (
              <span key={`${m.label}-${m.col}`} className="absolute" style={{ left: m.col * 13 }}>
                {m.label}
              </span>
            ))}
          </div>
          <div className="flex gap-[3px]">
            <div className="mr-1 flex w-6 flex-col gap-[3px] font-mono text-[10px] text-muted-foreground">
              {['', 'Mon', '', 'Wed', '', 'Fri', ''].map((l, i) => (
                <span key={i} className="h-[10px] leading-[10px]">
                  {l}
                </span>
              ))}
            </div>
            {weeks.map((w, wi) => (
              <div key={wi} className="flex flex-col gap-[3px]">
                {w.map((c) => (
                  <div
                    key={c.date}
                    className={cn('size-[10px] rounded-[1px]', c.future ? 'bg-transparent' : LEVELS[level(c.count, max)])}
                    onMouseEnter={(e) => {
                      if (c.future) return;
                      const r = (e.target as HTMLElement).getBoundingClientRect();
                      const p = wrapRef.current!.getBoundingClientRect();
                      setHover({ x: r.left - p.left + r.width / 2, y: r.top - p.top, date: c.date, count: c.count });
                    }}
                    onMouseLeave={() => setHover(null)}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground">
        <span>{total} activities in the last year</span>
        <span className="flex items-center gap-1">
          Less
          {LEVELS.map((l) => (
            <span key={l} className={cn('size-[10px] rounded-[1px]', l)} />
          ))}
          More
        </span>
      </div>
      {hover && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-[2px] bg-foreground px-2 py-1 font-mono text-[11px] text-background"
          style={{ left: hover.x, top: hover.y - 6 }}
        >
          <strong>{hover.count === 0 ? 'No activity' : `${hover.count} ${hover.count === 1 ? 'activity' : 'activities'}`}</strong> on{' '}
          {format(parseISO(hover.date), 'EEE, MMM d, yyyy')}
        </div>
      )}
    </div>
  );
}
