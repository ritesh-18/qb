import { Users } from 'lucide-react';
import type { QuestionSummary } from '@qbank/shared';
import { Badge } from '@/components/ui';

export function CommunityBadge({ q, className }: { q: Pick<QuestionSummary, 'source' | 'authorName'>; className?: string }) {
  if (q.source !== 'community') return null;
  return (
    <Badge variant="secondary" className={className}>
      <Users /> Community{q.authorName ? ` · by ${q.authorName}` : ''}
    </Badge>
  );
}
