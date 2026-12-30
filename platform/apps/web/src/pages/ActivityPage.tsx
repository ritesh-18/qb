import { Link } from 'react-router';
import { History } from 'lucide-react';
import { useSubmissions } from '@/lib/queries';
import { buttonVariants, Card, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { PageContainer, PageHeader } from '@/components/PageHeader';
import { SubmissionRows } from '@/components/SubmissionList';

export default function ActivityPage() {
  const q = useSubmissions(undefined, 50);
  return (
    <PageContainer className="max-w-4xl">
      <PageHeader title="Activity" description="Your last 50 runs and checks." />
      {q.isPending ? (
        <Card className="divide-y divide-border">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-5 py-3.5">
              <Skeleton className="size-8" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="h-5 w-16" />
            </div>
          ))}
        </Card>
      ) : q.isError ? (
        <ErrorState error={q.error} title="Couldn't load your activity" onRetry={() => q.refetch()} />
      ) : q.data.length === 0 ? (
        <EmptyState
          icon={History}
          title="No activity yet"
          description="Run your first test to see it here."
          action={
            <Link to="/tracks" className={buttonVariants({ size: 'sm' })}>
              Browse tracks
            </Link>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <SubmissionRows items={q.data} />
        </Card>
      )}
    </PageContainer>
  );
}
