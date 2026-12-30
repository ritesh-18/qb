import { Link } from 'react-router';
import { format } from 'date-fns';
import { ArrowRight, CalendarPlus, Check, Play } from 'lucide-react';
import type { DashboardStats, Todo } from '@qbank/shared';
import { TRACK_INFO } from '@qbank/shared';
import { useAuth } from '@/lib/auth';
import { useDashboard } from '@/lib/queries';
import { TODO_COLOR_CLASSES, useTodoMutations } from '@/lib/todos';
import { TRACK_META } from '@/lib/tracks';
import { cn, percent, questionHref } from '@/lib/utils';
import { Badge, buttonVariants, EmptyState, ErrorState, Progress, Skeleton } from '@/components/ui';
import { PageContainer } from '@/components/PageHeader';
import { Heatmap } from '@/components/dashboard/Heatmap';
import { useCountUp } from '@/hooks/useCountUp';
import { SubmissionRows } from '@/components/SubmissionList';

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** "01 — Today" style section heading with an optional link on the right. */
function Section({ n, title, to, link, children, className }: { n: string; title: string; to?: string; link?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('min-w-0', className)}>
      <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-foreground pb-2">
        <h2 className="flex items-baseline gap-3">
          <span className="num text-xs text-muted-foreground">{n}</span>
          <span className="display text-xl">{title}</span>
        </h2>
        {to && (
          <Link to={to} className="font-mono text-[12px] text-ink-2 underline-offset-4 hover:text-foreground hover:underline">
            {link} →
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function CountUp({ value }: { value: number | string }) {
  const n = useCountUp(typeof value === 'number' ? value : 0);
  return <>{typeof value === 'number' ? n : value}</>;
}

function Ledger({ items }: { items: { label: string; value: number | string; hint: string }[] }) {
  return (
    <dl className="grid grid-cols-2 border-y border-foreground lg:grid-cols-4">
      {items.map((it, i) => (
        <div key={it.label} className={cn('px-4 py-4 sm:px-5', i % 2 === 1 && 'border-l border-border', i >= 2 && 'border-t border-border lg:border-t-0', i === 2 && 'lg:border-l')}>
          <dt className="label">{it.label}</dt>
          <dd className="num mt-2 text-[2.1rem] font-medium leading-none">
            <CountUp value={it.value} />
          </dd>
          <dd className="mt-1.5 text-xs text-muted-foreground">{it.hint}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The last 14 days as tally boxes: filled = you practised. */
function StreakTally({ streak, heatmap }: { streak: number; heatmap: DashboardStats['heatmap'] }) {
  const last = heatmap.slice(-14);
  return (
    <div className="flex items-end gap-5">
      <div className="text-right">
        <p className="num text-5xl font-medium leading-none">
          <CountUp value={streak} />
        </p>
        <p className="label mt-1.5">{streak === 1 ? 'day streak' : 'day streak'}</p>
      </div>
      <div className="flex gap-[3px] pb-1" aria-label="Last 14 days">
        {last.map((d, i) => (
          <span
            key={d.date}
            title={`${d.date}: ${d.count} ${d.count === 1 ? 'activity' : 'activities'}`}
            style={{ animationDelay: `${i * 45}ms` }}
            className={cn('h-7 w-2.5 animate-line-in border border-foreground/50 transition-transform hover:-translate-y-0.5', d.count > 0 && 'border-foreground bg-foreground')}
          />
        ))}
      </div>
    </div>
  );
}

function TodayTodos({ todos }: { todos: Todo[] }) {
  const { update } = useTodoMutations();
  return (
    <Section n="02" title="Today" to="/calendar" link="calendar">
      <div>
        {todos.length === 0 ? (
          <EmptyState
            compact
            icon={CalendarPlus}
            title="Nothing planned today"
            description="Add a todo or start the 12-week plan."
            action={
              <Link to="/calendar" className={buttonVariants({ size: 'sm', variant: 'outline' })}>
                Open calendar
              </Link>
            }
          />
        ) : (
          <ul className="divide-y divide-dashed divide-border">
            {todos.map((t) => {
              const done = !!t.doneAt;
              return (
                <li key={t.id} className="group flex items-start gap-3 py-2.5">
                  <button
                    type="button"
                    aria-label={done ? 'Mark as not done' : 'Mark as done'}
                    onClick={() => update.mutate({ id: t.id, done: !done })}
                    className={cn(
                      'mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-[2px] border transition',
                      done ? 'border-foreground bg-foreground text-background' : 'border-foreground/50 hover:border-foreground',
                    )}
                  >
                    {done && <Check className="size-3" strokeWidth={3} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={cn('truncate text-[15px]', done && 'text-muted-foreground line-through decoration-foreground/40')}>{t.title}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[11.5px] text-muted-foreground">
                      <span className={cn('size-2 rounded-[1px]', TODO_COLOR_CLASSES[t.color]?.dot)} />
                      {t.allDay ? 'All day' : format(new Date(t.dueAt), 'p')}
                      {t.questionId && (
                        <>
                          {' · '}
                          <Link to={questionHref(t.questionId)} className="truncate text-ink-2 underline decoration-foreground/30 underline-offset-2 hover:text-foreground">
                            {t.questionTitle ?? t.questionId}
                          </Link>
                        </>
                      )}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Section>
  );
}

function ContinueCard({ q }: { q: DashboardStats['continue'] }) {
  if (!q) {
    return (
      <div className="border border-foreground/80 bg-card p-6">
        <p className="label">Start here</p>
        <h3 className="display mt-3 text-3xl">LRU Cache</h3>
        <p className="mt-2 max-w-md text-ink-2">The classic opener. Three levels, about 45 minutes. A map, a linked list, and a lot of follow-up questions.</p>
        <div className="mt-6 flex gap-2">
          <Link to="/q/sde/001-lru-cache" className={buttonVariants()}>
            <Play /> Start
          </Link>
          <Link to="/tracks" className={buttonVariants({ variant: 'outline' })}>
            Browse tracks
          </Link>
        </div>
      </div>
    );
  }
  const meta = TRACK_META[q.track];
  return (
    <div className="relative border border-foreground/80 bg-card p-6 shadow-[6px_6px_0_0_color-mix(in_oklab,var(--color-foreground)_8%,transparent)]">
      <p className="flex items-center gap-2 font-mono text-[12px]">
        <span className={meta.tone}>{meta.folder}</span>
        <span className="text-muted-foreground">{String(q.number).padStart(3, '0')}</span>
        {q.status === 'attempted' && <Badge variant="warning" className="ml-auto">in progress</Badge>}
      </p>
      <h3 className="display mt-3 text-[2rem] leading-tight">{q.title}</h3>
      <p className="mt-1.5 text-ink-2">
        {TRACK_INFO[q.track].name}
        {q.topic ? ` · ${q.topic}` : ''}
      </p>
      {q.levels.length > 0 && (
        <ol className="mt-4 space-y-1 font-mono text-[12px] text-ink-2">
          {q.levels.slice(0, 3).map((l) => (
            <li key={l} className="truncate">
              {l}
            </li>
          ))}
        </ol>
      )}
      <Link to={questionHref(q.id)} className={cn(buttonVariants(), 'mt-6')}>
        Resume <ArrowRight />
      </Link>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-72" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-44 lg:col-span-2" />
        <Skeleton className="h-44" />
      </div>
      <Skeleton className="h-48" />
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const q = useDashboard();
  const firstName = user?.name.split(' ')[0] ?? '';

  return (
    <PageContainer>
      {q.isPending ? (
        <DashboardSkeleton />
      ) : q.isError ? (
        <ErrorState error={q.error} title="Couldn't load your dashboard" onRetry={() => q.refetch()} />
      ) : (
        <div className="space-y-10">
          <header className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="label">{format(new Date(), 'EEE · d MMM yyyy')}</p>
              <h1 className="display mt-2 text-[2.6rem]">
                {greeting()}, {firstName}.
              </h1>
              <p className="mt-1.5 text-ink-2">
                {q.data.streak > 0
                  ? q.data.runsToday > 0
                    ? `${q.data.runsToday} ${q.data.runsToday === 1 ? 'run' : 'runs'} today. The streak is safe.`
                    : 'Nothing run yet today. One question keeps the streak.'
                  : 'No streak yet. Today is a fine day to start one.'}
              </p>
            </div>
            <StreakTally streak={q.data.streak} heatmap={q.data.heatmap} />
          </header>

          <Ledger
            items={[
              { label: 'Solved', value: q.data.solvedTotal, hint: 'every test passing' },
              { label: 'In progress', value: q.data.attemptedTotal, hint: 'started, not done' },
              { label: 'Runs today', value: q.data.runsToday, hint: 'tests and checks' },
              { label: 'Longest streak', value: q.data.longestStreak, hint: q.data.longestStreak === 1 ? 'day' : 'days' },
            ]}
          />

          <div className="grid gap-10 lg:grid-cols-[1.6fr_1fr]">
            <Section n="01" title="Continue">
              <ContinueCard q={q.data.continue} />
            </Section>
            <TodayTodos todos={q.data.todayTodos} />
          </div>

          <div className="grid gap-10 lg:grid-cols-[1.6fr_1fr]">
            <Section n="03" title="The year so far">
              <Heatmap data={q.data.heatmap} />
            </Section>
            <Section n="04" title="Tracks" to="/tracks" link="all">
              <ul className="space-y-3">
                {q.data.tracks.map((t) => {
                  const meta = TRACK_META[t.track];
                  return (
                    <li key={t.track}>
                      <Link to={`/tracks/${t.track}`} className="group block">
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="font-mono text-[13px] group-hover:underline">{meta.folder}</span>
                          <span className="num text-xs text-muted-foreground">
                            <span className="text-foreground">{t.solved}</span>/{t.total}
                          </span>
                        </div>
                        <Progress value={percent(t.solved, t.total)} className="mt-1.5" barClassName={meta.bar} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Section>
          </div>

          <Section n="05" title="Recent runs" to="/activity" link="all activity">
            {q.data.recent.length === 0 ? (
              <EmptyState compact icon={Play} title="No runs yet" description="Your test runs will show up here." />
            ) : (
              <SubmissionRows items={q.data.recent.slice(0, 8)} />
            )}
          </Section>
        </div>
      )}
    </PageContainer>
  );
}
