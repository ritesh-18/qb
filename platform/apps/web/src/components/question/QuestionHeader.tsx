import { Link } from 'react-router';
import { Bookmark, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import type { QuestionDetail } from '@qbank/shared';
import { TRACK_INFO } from '@qbank/shared';
import { useUpdateProgress } from '@/lib/queries';
import { errorMessage } from '@/lib/api';
import { cn, questionHref } from '@/lib/utils';
import { Badge, Button, Tooltip } from '@/components/ui';
import { CommunityBadge } from '@/components/CommunityBadge';
import type { ReactNode } from 'react';

export function StatusBadge({ status }: { status: QuestionDetail['status'] }) {
  if (status === 'solved') return <Badge variant="success">Solved</Badge>;
  if (status === 'attempted') return <Badge variant="warning">Attempted</Badge>;
  return <Badge variant="outline">Not started</Badge>;
}

export function BookmarkButton({ q, size = 'icon-sm' }: { q: QuestionDetail; size?: 'icon-sm' | 'sm' }) {
  const m = useUpdateProgress(q.track, q.slug);
  const on = q.progress.bookmarked;
  return (
    <Tooltip content={on ? 'Remove bookmark' : 'Bookmark'}>
      <Button
        variant="ghost"
        size={size}
        aria-pressed={on}
        aria-label={on ? 'Remove bookmark' : 'Bookmark'}
        onClick={() =>
          m.mutate(
            { bookmarked: !on },
            { onSuccess: (p) => toast.success(p.bookmarked ? 'Bookmarked' : 'Bookmark removed'), onError: (e) => toast.error(errorMessage(e)) },
          )
        }
      >
        <Bookmark className={cn(on && 'fill-current')} />
        {size === 'sm' && (on ? 'Bookmarked' : 'Bookmark')}
      </Button>
    </Tooltip>
  );
}

export function PrevNext({ q, compact }: { q: QuestionDetail; compact?: boolean }) {
  return (
    <div className="flex items-center gap-1">
      <Tooltip content={q.prev ? `Previous: ${q.prev.title}` : 'No previous question'}>
        <span>
          {q.prev ? (
            <Link to={questionHref(q.prev.id)} aria-label="Previous question" className="inline-flex h-8 items-center gap-1 rounded-[3px] px-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
              <ChevronLeft className="size-4" /> {!compact && 'Prev'}
            </Link>
          ) : (
            <span className="inline-flex h-8 items-center gap-1 rounded-[3px] px-2 text-sm text-muted-foreground/40">
              <ChevronLeft className="size-4" /> {!compact && 'Prev'}
            </span>
          )}
        </span>
      </Tooltip>
      <Tooltip content={q.next ? `Next: ${q.next.title}` : 'No next question'}>
        <span>
          {q.next ? (
            <Link to={questionHref(q.next.id)} aria-label="Next question" className="inline-flex h-8 items-center gap-1 rounded-[3px] px-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
              {!compact && 'Next'} <ChevronRight className="size-4" />
            </Link>
          ) : (
            <span className="inline-flex h-8 items-center gap-1 rounded-[3px] px-2 text-sm text-muted-foreground/40">
              {!compact && 'Next'} <ChevronRight className="size-4" />
            </span>
          )}
        </span>
      </Tooltip>
    </div>
  );
}

export function Breadcrumbs({ q }: { q: QuestionDetail }) {
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
      <Link to="/tracks" className="hidden text-muted-foreground hover:text-foreground sm:inline">
        Tracks
      </Link>
      <ChevronRight className="hidden size-3.5 shrink-0 text-muted-foreground/60 sm:inline" />
      <Link to={`/tracks/${q.track}`} className="shrink-0 text-muted-foreground hover:text-foreground">
        {TRACK_INFO[q.track]?.name ?? q.track}
      </Link>
      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" />
      <span className="truncate font-medium">
        <span className="text-muted-foreground">#{q.number}</span> {q.title}
      </span>
    </nav>
  );
}

export function QuestionHeader({ q, children }: { q: QuestionDetail; children?: ReactNode }) {
  return (
    <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 sm:px-4">
      <Breadcrumbs q={q} />
      <div className="hidden items-center gap-2 md:flex">
        <StatusBadge status={q.status} />
        <CommunityBadge q={q} />
      </div>
      <div className="ml-auto flex items-center gap-1">
        {children}
        <BookmarkButton q={q} />
        <PrevNext q={q} compact />
      </div>
    </div>
  );
}
