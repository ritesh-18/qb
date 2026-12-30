import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Bookmark, ChevronRight, Search, SearchX, X } from 'lucide-react';
import type { QuestionSummary } from '@qbank/shared';
import { TRACK_INFO } from '@qbank/shared';
import { useQuestions, useTracks, type QuestionFilters } from '@/lib/queries';
import { isTrack, TRACK_META } from '@/lib/tracks';
import { cn, percent } from '@/lib/utils';
import { useDebouncedValue } from '@/hooks/useDebounce';
import { trackEvent } from '@/lib/activity';
import { Button, Card, EmptyState, ErrorState, Input, Progress, Select, Skeleton, Tooltip } from '@/components/ui';
import { PageContainer } from '@/components/PageHeader';
import { StatusIcon } from '@/components/StatusIcon';
import { CommunityBadge } from '@/components/CommunityBadge';
import NotFoundPage from './NotFoundPage';

const STATUS_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'solved', label: 'Solved' },
  { value: 'attempted', label: 'Attempted' },
  { value: 'todo', label: 'To do' },
] as const;

function QuestionRow({ q }: { q: QuestionSummary }) {
  return (
    <Link to={`/q/${q.track}/${q.slug}`} className="group flex items-center gap-3 py-2.5 transition-colors hover:bg-accent/60 sm:gap-4">
      <StatusIcon status={q.status} />
      <span className="num w-9 shrink-0 text-[13px] text-muted-foreground">{String(q.number).padStart(q.number < 100 ? 2 : 3, '0')}</span>
      <span className="flex min-w-0 flex-1 items-baseline gap-2">
        <span className="truncate text-[15px] group-hover:underline group-hover:decoration-foreground/40 group-hover:underline-offset-4">{q.title}</span>
        {q.topic && <span className="hidden truncate font-mono text-[11.5px] text-muted-foreground lg:inline">{q.topic}</span>}
        <span className="hidden flex-1 border-b border-dotted border-foreground/25 sm:block" aria-hidden />
      </span>
      <CommunityBadge q={q} className="hidden md:inline-flex" />
      {q.bookmarked && <Bookmark className="size-3.5 shrink-0 fill-foreground" aria-label="Bookmarked" />}
      {q.levels.length > 0 && (
        <Tooltip content={q.levels.join(' · ')}>
          <span className="hidden shrink-0 gap-[3px] sm:flex" aria-label={`${q.levels.length} levels`}>
            {q.levels.slice(0, 3).map((l, i) => (
              <span key={l} className="grid h-4 w-5 place-items-center border border-foreground/30 font-mono text-[9px] text-muted-foreground">
                L{i + 1}
              </span>
            ))}
          </span>
        </Tooltip>
      )}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground/40 transition group-hover:translate-x-0.5 group-hover:text-foreground" />
    </Link>
  );
}

export default function TrackPage() {
  const { track } = useParams();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const debounced = useDebouncedValue(search.trim(), 250);
  const status = (params.get('status') ?? '') as '' | 'solved' | 'attempted' | 'todo';
  const section = params.get('section') ?? '';
  const bookmarked = params.get('bookmarked') === '1';
  const tracks = useTracks();

  // Keep the search box in sync when the top-bar search navigates here.
  const urlQ = params.get('q') ?? '';
  useEffect(() => setSearch(urlQ), [urlQ]);

  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if ((params.get('q') ?? '') !== debounced) setParam('q', debounced || null);
    if (debounced) trackEvent({ type: 'search', payload: { q: debounced, track } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const filters: QuestionFilters = { track, q: debounced || undefined, status: status || undefined, section: section || undefined, bookmarked: bookmarked || undefined };
  const q = useQuestions(filters, isTrack(track));

  const groups = useMemo(() => {
    const map = new Map<string, QuestionSummary[]>();
    for (const item of q.data ?? []) {
      const key = item.section ?? '';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return [...map.entries()];
  }, [q.data]);

  if (!isTrack(track)) return <NotFoundPage inApp />;
  const info = TRACK_INFO[track];
  const meta = TRACK_META[track];
  const progress = tracks.data?.find((t) => t.id === track);
  const sections = progress?.sections ?? [];
  const hasFilters = !!(debounced || status || section || bookmarked);

  return (
    <PageContainer>
      <div className="mb-8 grid gap-6 border-b border-foreground pb-5 md:grid-cols-[1fr_16rem] md:items-end">
        <div>
          <p className={cn('font-mono text-sm font-medium', meta.tone)}>~/practice/{meta.folder}</p>
          <h1 className="display mt-2 text-[2.6rem]">{info.name}</h1>
          <p className="mt-2 max-w-xl text-[15px] text-ink-2">{info.description}</p>
        </div>
        <div>
          {progress ? (
            <>
              <div className="flex items-baseline justify-between">
                <span className="num text-4xl font-medium leading-none">
                  {progress.solved}
                  <span className="text-lg text-muted-foreground">/{progress.total}</span>
                </span>
                <span className="label">{percent(progress.solved, progress.total)}% solved</span>
              </div>
              <Progress value={percent(progress.solved, progress.total)} className="mt-3" barClassName={meta.bar} />
              <p className="mt-2 font-mono text-[11.5px] text-muted-foreground">{progress.attempted} in progress</p>
            </>
          ) : (
            <div className="space-y-2">
              <Skeleton className="h-9 w-24" />
              <Skeleton className="h-1 w-full" />
            </div>
          )}
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative flex-1 sm:min-w-56">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="search title, topic or number" className="pl-8 font-mono text-[13px]" aria-label="Search" />
        </div>
        <div className="flex rounded-[3px] border border-foreground/30 p-0.5" role="radiogroup" aria-label="Status">
          {STATUS_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={status === o.value}
              onClick={() => setParam('status', o.value || null)}
              className={cn(
                'rounded-[2px] px-2.5 py-1 font-mono text-[12px] transition-colors',
                status === o.value ? 'bg-foreground text-background' : 'text-ink-2 hover:text-foreground',
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
        {sections.length > 0 && (
          <Select value={section} onChange={(e) => setParam('section', e.target.value || null)} className="sm:w-52" aria-label="Section">
            <option value="">All sections</option>
            {sections.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        )}
        <Button variant={bookmarked ? 'secondary' : 'outline'} onClick={() => setParam('bookmarked', bookmarked ? null : '1')} aria-pressed={bookmarked}>
          <Bookmark className={cn(bookmarked && 'fill-current')} /> Bookmarked
        </Button>
        {hasFilters && (
          <Button
            variant="ghost"
            onClick={() => {
              setSearch('');
              setParams(new URLSearchParams(), { replace: true });
            }}
          >
            <X /> Clear
          </Button>
        )}
      </div>

      {q.isPending ? (
        <Card className="border-0 bg-transparent">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 border-b border-dashed border-border py-3.5 last:border-0">
              <Skeleton className="size-4" />
              <Skeleton className="h-4 w-8" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-1/4" />
              </div>
            </div>
          ))}
        </Card>
      ) : q.isError ? (
        <ErrorState error={q.error} title="Couldn't load questions" onRetry={() => q.refetch()} />
      ) : q.data.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={hasFilters ? 'No questions match these filters' : 'No questions here yet'}
          description={hasFilters ? 'Try a different search or clear the filters.' : 'Content for this track has not been synced yet.'}
          action={
            hasFilters && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setParams(new URLSearchParams(), { replace: true });
                }}
              >
                Clear filters
              </Button>
            )
          }
        />
      ) : (
        <div className={cn('space-y-10 transition-opacity', q.isPlaceholderData && 'opacity-60')}>
          {groups.map(([name, items]) => (
            <section key={name || 'all'}>
              {name && (
                <div className="mb-1 flex items-baseline justify-between gap-2 border-b border-foreground/70 pb-1.5">
                  <h2 className="display text-lg">{name}</h2>
                  <span className="num text-xs text-muted-foreground">
                    {items.filter((i) => i.status === 'solved').length}/{items.length}
                  </span>
                </div>
              )}
              <div className="divide-y divide-dashed divide-border">
                {items.map((item) => (
                  <QuestionRow key={item.id} q={item} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
