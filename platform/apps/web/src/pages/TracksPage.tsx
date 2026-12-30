import { Link } from 'react-router';
import { useTracks } from '@/lib/queries';
import { ALL_TRACKS, TRACK_META } from '@/lib/tracks';
import { cn, percent } from '@/lib/utils';
import { ErrorState, Progress, Skeleton } from '@/components/ui';
import { PageContainer, PageHeader } from '@/components/PageHeader';

export default function TracksPage() {
  const q = useTracks();
  const byId = new Map(q.data?.map((t) => [t.id, t]) ?? []);
  const coding = ALL_TRACKS.filter((t) => t.kind !== 'reading');
  const reading = ALL_TRACKS.filter((t) => t.kind === 'reading');

  const block = (title: string, note: string, list: typeof ALL_TRACKS, offset: number) => (
    <section className="mb-14">
      <div className="mb-2 flex items-baseline justify-between border-b border-foreground pb-2">
        <h2 className="display text-2xl">{title}</h2>
        <span className="label">{note}</span>
      </div>
      <ol>
        {list.map((t, i) => {
          const p = byId.get(t.id);
          const meta = TRACK_META[t.id];
          const total = p?.total ?? t.count;
          return (
            <li key={t.id}>
              <Link
                to={`/tracks/${t.id}`}
                className="group grid grid-cols-[2rem_1fr] gap-x-4 gap-y-3 border-b border-dashed border-border py-5 transition-colors hover:bg-accent/50 md:grid-cols-[2rem_10rem_1fr_14rem] md:items-center"
              >
                <span className="num text-sm text-muted-foreground">{String(i + 1 + offset).padStart(2, '0')}</span>
                <span className={cn('font-mono text-[15px] font-medium', meta.tone)}>{meta.folder}</span>
                <span className="col-start-2 md:col-start-3">
                  <span className="block text-[17px] font-medium group-hover:underline group-hover:underline-offset-4">{t.name}</span>
                  <span className="mt-0.5 block text-sm text-ink-2">{t.description}</span>
                </span>
                <span className="col-start-2 md:col-start-4">
                  {q.isPending ? (
                    <Skeleton className="h-4 w-full" />
                  ) : (
                    <>
                      <span className="flex items-baseline justify-between font-mono text-[12px]">
                        <span>
                          <span className="text-foreground">{p?.solved ?? 0}</span>
                          <span className="text-muted-foreground">/{total} {t.unit}</span>
                        </span>
                        {p && p.attempted > 0 && <span className="text-muted-foreground">{p.attempted} open</span>}
                      </span>
                      <Progress value={percent(p?.solved ?? 0, total)} className="mt-2" barClassName={meta.bar} />
                    </>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );

  return (
    <PageContainer>
      <PageHeader title="Tracks" description="Everything in the notebook. Four tracks you code and three you read and talk through." />
      {q.isError && <ErrorState error={q.error} title="Couldn't load your progress" onRetry={() => q.refetch()} className="mb-6" compact />}
      {block('You write code', 'hidden tests · three levels', coding, 0)}
      {block('You read and rehearse', 'hints · model answers', reading, coding.length)}
    </PageContainer>
  );
}
