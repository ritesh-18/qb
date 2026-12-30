import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Play } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui';
import { Spinner } from '@/components/terminal/Spinner';

/* Three steps, each with a small working specimen you can click. */

function Box({ on, partial }: { on?: boolean; partial?: boolean }) {
  return (
    <span
      className={cn(
        'grid size-4 shrink-0 place-items-center rounded-[2px] border transition-colors duration-200',
        on ? 'border-pass bg-pass text-white dark:text-[#0e1a13]' : partial ? 'border-warning' : 'border-foreground/30',
      )}
    >
      {on && (
        <svg viewBox="0 0 12 12" className="size-3" aria-hidden>
          <path d="M2.5 6.2l2.2 2.2 4.8-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
        </svg>
      )}
    </span>
  );
}

function PickSpecimen() {
  const [done, setDone] = useState<Record<number, boolean>>({ 0: true });
  const rows = ['Two Sum', 'Valid Anagram', 'Group Anagrams', 'Top K Frequent'];
  return (
    <div className="font-mono text-[12px]">
      <p className="mb-2 flex justify-between text-muted-foreground">
        <span>dsa/ · arrays and hashing</span>
        <span>{Object.values(done).filter(Boolean).length}/4</span>
      </p>
      <ul className="divide-y divide-dashed divide-border">
        {rows.map((r, i) => (
          <li key={r}>
            <button type="button" onClick={() => setDone((d) => ({ ...d, [i]: !d[i] }))} className="flex w-full items-center gap-2.5 py-1.5 text-left hover:bg-accent/60">
              <Box on={done[i]} />
              <span className="text-muted-foreground">{String(i + 1).padStart(3, '0')}</span>
              <span className={cn('flex-1 font-sans text-[13px]', done[i] && 'text-muted-foreground line-through decoration-foreground/30')}>{r}</span>
              <span className="text-[10px] text-muted-foreground">L1 L2 L3</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-muted-foreground">click a row to tick it</p>
    </div>
  );
}

function RunSpecimen() {
  const [state, setState] = useState<'idle' | 'running' | number>('idle');
  const levels = [
    ['L1', 'one pair', '5/5'],
    ['L2', 'O(n) with a map', '4/4'],
    ['L3', 'streaming input', '4/4'],
  ] as const;
  const run = () => {
    if (state === 'running' || (typeof state === 'number' && state < levels.length)) return; // already running
    setState('running');
    setTimeout(() => setState(0), 700);
    levels.forEach((_, i) => setTimeout(() => setState(i + 1), 900 + i * 260));
  };
  const shown = typeof state === 'number' ? state : 0;
  return (
    <div className="font-mono text-[12px]">
      <pre className="overflow-hidden rounded-[2px] border border-border bg-background px-3 py-2 leading-[1.65] text-ink-2">
        <span className="font-semibold text-foreground">export function</span> twoSum(nums, target) {'{'}
        {'\n  '}
        <span className="font-semibold text-foreground">const</span> seen = <span className="font-semibold text-foreground">new</span> Map();
        {'\n  '}…{'\n'}
        {'}'}
      </pre>
      <div className="mt-2 flex items-center gap-3">
        <button type="button" onClick={run} className="inline-flex h-7 items-center gap-1.5 rounded-[3px] bg-brand px-3 font-sans text-[12.5px] font-medium text-white dark:text-[#0e1a13]">
          <Play className="size-3 fill-current" /> {typeof state === 'number' && state >= levels.length ? 'Again' : 'Run'}
        </button>
        <span className="text-muted-foreground">
          {state === 'running' ? (
            <>
              <Spinner className="mr-1.5 text-brand" />
              sandbox…
            </>
          ) : shown >= levels.length ? (
            <span className="text-pass">13/13 passed · 640 ms</span>
          ) : state === 'idle' ? (
            'press run'
          ) : null}
        </span>
      </div>
      <div className="mt-2 min-h-[4.2rem] space-y-0.5">
        {levels.slice(0, shown).map(([l, t, n]) => (
          <p key={l} className="flex animate-line-in gap-2 text-pass">
            <span>✓</span>
            <span className="w-5 text-foreground">{l}</span>
            <span className="flex-1 text-ink-2">{t}</span>
            <span>{n}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

function StreakSpecimen() {
  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const [done, setDone] = useState<boolean[]>([true, true, true, false, false, false, false]);
  let streak = 0;
  for (const d of done) {
    if (d) streak++;
    else break;
  }
  return (
    <div className="font-mono text-[12px]">
      <div className="flex items-end justify-between">
        <div>
          <p className="num text-3xl font-medium leading-none text-foreground">{streak}</p>
          <p className="mt-1 text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">day streak</p>
        </div>
        <div className="flex gap-1">
          {days.map((d, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Day ${i + 1}`}
              onClick={() => setDone((ds) => ds.map((v, j) => (j === i ? !v : v)))}
              className="flex flex-col items-center gap-1"
            >
              <span className={cn('h-8 w-3 border transition-colors duration-200', done[i] ? 'border-foreground bg-foreground' : 'border-foreground/40 hover:border-foreground')} />
              <span className="text-[10px] text-muted-foreground">{d}</span>
            </button>
          ))}
        </div>
      </div>
      <ul className="mt-3 space-y-1">
        <li className="rounded-[2px] border-l-[3px] border-l-[#176a45] bg-[#176a45]/8 px-2 py-1 text-[11px] dark:border-l-[#7cc9a0]">09:00 · Week 2: Binary search + 2 more</li>
        <li className="rounded-[2px] border-l-[3px] border-l-[#a8620a] bg-[#a8620a]/10 px-2 py-1 text-[11px] dark:border-l-[#e0a145]">20:00 · reminder: your streak ends at midnight</li>
      </ul>
      <table className="mt-3 w-full text-[11.5px]">
        <tbody className="divide-y divide-dashed divide-border">
          {[
            ['1st', 'Riya', 42, '9d'],
            ['2nd', 'you', 38, `${streak}d`],
            ['3rd', 'Arjun', 31, '2d'],
          ].map(([r, n, sv, st]) => (
            <tr key={String(n)} className={n === 'you' ? 'bg-mark/30' : undefined}>
              <td className="py-1 pr-2 text-muted-foreground">{r}</td>
              <td className="py-1 font-sans text-[12.5px]">{n}</td>
              <td className="py-1 text-right">{sv} solved</td>
              <td className="py-1 pl-3 text-right text-muted-foreground">{st}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-muted-foreground">click the days</p>
    </div>
  );
}

const STEPS = [
  { n: 'i.', title: 'Pick a question', body: 'Seven tracks, from DSA to system design. Every coding question grows in three levels, from the basic version to the one a senior interviewer pushes for.', specimen: <PickSpecimen /> },
  { n: 'ii.', title: 'Write it, run it', body: 'TypeScript in the browser. Hidden tests run in a fresh, locked-down sandbox and report every level in a second or two.', specimen: <RunSpecimen /> },
  { n: 'iii.', title: 'Keep at it, together', body: 'A calendar plan with email reminders, a streak to protect, and a leaderboard of your friends.', specimen: <StreakSpecimen /> },
];

export function HowItWorks() {
  return (
    <section id="how" className="border-t border-border">
      <div className="mx-auto max-w-6xl px-6 py-20">
        <div className="mb-12 flex items-end justify-between gap-6 border-b border-foreground pb-3">
          <h2 className="display text-4xl">How it works</h2>
          <p className="label">three steps · try each one</p>
        </div>

        <ol className="relative grid gap-12 md:grid-cols-3 md:gap-8">
          {/* The dashed thread joining the three steps */}
          <span aria-hidden className="absolute left-5 right-5 top-5 hidden border-t border-dashed border-foreground/40 md:block" />
          {STEPS.map((s) => (
            <li key={s.n} className="relative flex flex-col">
              <span className="display relative z-10 grid size-10 place-items-center rounded-full border border-foreground bg-background text-lg italic">{s.n}</span>
              <h3 className="mt-5 text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 leading-relaxed text-ink-2 md:min-h-[6.5rem]">{s.body}</p>
              <div className="mt-6 flex-1 rounded-[3px] border border-foreground/70 bg-card p-4 shadow-[5px_5px_0_0_color-mix(in_oklab,var(--color-foreground)_8%,transparent)] transition-transform duration-200 hover:-translate-y-0.5">
                {s.specimen}
              </div>
            </li>
          ))}
        </ol>

        {/* Ticket-stub call to action */}
        <div className="mt-16 grid overflow-hidden rounded-[3px] border border-foreground bg-card sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="px-6 py-4">
            <p className="label">Admit one · invite only</p>
            <p className="display mt-1 text-2xl">
              Your friends are already on <em className="italic">page 40</em>.
            </p>
            <p className="mt-1 text-sm text-ink-2">Got an invite link? Open it to make your account. Already in? Pick up where you left off.</p>
          </div>
          <div className="relative flex items-center justify-center border-t border-dashed border-foreground/50 px-6 py-4 sm:border-l sm:border-t-0 sm:px-8 sm:py-4">
            <span className="absolute -left-2.5 -top-2.5 hidden size-5 rounded-full border border-foreground bg-background sm:block" aria-hidden />
            <span className="absolute -bottom-2.5 -left-2.5 hidden size-5 rounded-full border border-foreground bg-background sm:block" aria-hidden />
            <Link to="/login" className={cn(buttonVariants(), 'group')}>
              Log in <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
