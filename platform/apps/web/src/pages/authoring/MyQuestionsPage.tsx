import { Link, useNavigate } from 'react-router';
import { formatDistanceToNowStrict } from 'date-fns';
import { CheckCircle2, ChevronRight, CircleDashed, PencilRuler, Plus } from 'lucide-react';
import { TRACK_INFO } from '@qbank/shared';
import { slugOf, useAuthoredList } from '@/lib/authoring';
import { useAuth } from '@/lib/auth';
import { TRACK_META } from '@/lib/tracks';
import { cn } from '@/lib/utils';
import { Badge, buttonVariants, Card, EmptyState, ErrorState, Skeleton, Tooltip } from '@/components/ui';
import { PageContainer, PageHeader } from '@/components/PageHeader';

export default function MyQuestionsPage() {
  const { user } = useAuth();
  const q = useAuthoredList();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'admin';
  const newButton = (
    <Link to="/create/new" className={buttonVariants()}>
      <Plus /> New question
    </Link>
  );

  return (
    <PageContainer className="max-w-5xl">
      <PageHeader
        title="My questions"
        description={isAdmin ? 'Questions written by the community. As an admin you can see and manage all of them.' : 'Write your own questions for the group. Publish them once the reference solution passes.'}
        actions={newButton}
      />
      {q.isPending ? (
        <Card className="divide-y divide-border">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-4">
              <Skeleton className="size-9" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3 w-1/4" />
              </div>
              <Skeleton className="h-5 w-20" />
            </div>
          ))}
        </Card>
      ) : q.isError ? (
        <ErrorState error={q.error} title="Couldn't load your questions" onRetry={() => q.refetch()} />
      ) : q.data.length === 0 ? (
        <EmptyState
          icon={PencilRuler}
          title="You haven't written any questions yet"
          description="Turn a question from your last interview into practice for everyone. Code questions get tests, a reference solution and a verify step."
          action={newButton}
        />
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-border">
            {q.data.map((item) => {
              const meta = TRACK_META[item.track];
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/create/${item.track}/${slugOf(item.id)}`)}
                    className="group flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-accent/40"
                  >
                    <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-[3px]', meta.tone)}>
                      <meta.icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium group-hover:underline">{item.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {TRACK_INFO[item.track].name}
                        {isAdmin && ` · by ${item.authorName}`} · updated {formatDistanceToNowStrict(new Date(item.updatedAt), { addSuffix: true })}
                      </span>
                    </span>
                    {item.kind !== 'reading' &&
                      (item.verified ? (
                        <Tooltip content="The reference solution passes and the starter fails">
                          <Badge variant="success">
                            <CheckCircle2 /> Verified
                          </Badge>
                        </Tooltip>
                      ) : (
                        <Tooltip content="Run Verify before publishing">
                          <Badge variant="outline">
                            <CircleDashed /> Not verified
                          </Badge>
                        </Tooltip>
                      ))}
                    {item.status === 'published' ? <Badge>Published</Badge> : <Badge variant="secondary">Draft</Badge>}
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground/50" />
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </PageContainer>
  );
}
