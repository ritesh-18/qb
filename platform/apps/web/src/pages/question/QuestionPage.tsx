import { lazy, Suspense } from 'react';
import { Link, useParams } from 'react-router';
import { FileQuestion } from 'lucide-react';
import { useQuestion } from '@/lib/queries';
import { HttpError } from '@/lib/api';
import { useQuestionTimeTracking } from '@/hooks/useActivity';
import { buttonVariants, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import ReadingQuestion from '@/components/question/ReadingQuestion';

// Monaco is only loaded for code questions.
const CodeQuestion = lazy(() => import('@/components/question/CodeQuestion'));

function WorkspaceSkeleton() {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 items-center gap-3 border-b border-border px-4">
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="w-[42%] space-y-3 border-r border-border p-5">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-32 w-full" />
        </div>
        <div className="flex-1 space-y-2 p-5">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="h-3.5" style={{ width: `${30 + ((i * 37) % 60)}%` }} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function QuestionPage() {
  const { track = '', slug = '' } = useParams();
  const q = useQuestion(track, slug);
  useQuestionTimeTracking(q.data?.id);

  if (q.isPending) return <WorkspaceSkeleton />;
  if (q.isError) {
    const notFound = q.error instanceof HttpError && q.error.statusCode === 404;
    return (
      <div className="h-full overflow-y-auto p-6">
        {notFound ? (
          <EmptyState
            icon={FileQuestion}
            title="Question not found"
            description="It may have been renamed or removed."
            className="mx-auto mt-10 max-w-lg"
            action={
              <Link to={`/tracks/${track}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                Back to the track
              </Link>
            }
          />
        ) : (
          <ErrorState error={q.error} title="Couldn't load this question" onRetry={() => q.refetch()} className="mx-auto mt-10 max-w-lg" />
        )}
      </div>
    );
  }

  if (q.data.kind === 'reading') {
    return (
      <div className="h-full overflow-y-auto scroll-thin" id="reading-scroll">
        <ReadingQuestion key={q.data.id} q={q.data} />
      </div>
    );
  }
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <CodeQuestion key={q.data.id} q={q.data} />
    </Suspense>
  );
}
