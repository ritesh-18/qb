import { Link } from 'react-router';
import { formatDistanceToNowStrict } from 'date-fns';
import { LANGUAGE_LABELS, type SubmissionListItem } from '@qbank/shared';
import { cn, formatDuration, questionHref } from '@/lib/utils';
import { SubmissionStatusBadge } from './SubmissionStatusBadge';

/** A run log: one mono line per run, like test-runner output. */
export function SubmissionRows({ items, showQuestion = true }: { items: SubmissionListItem[]; showQuestion?: boolean }) {
  return (
    <ul className="divide-y divide-dashed divide-border">
      {items.map((s) => {
        const ok = s.status === 'passed';
        const bad = s.status === 'failed' || s.status === 'error' || s.status === 'timeout';
        return (
          <li key={s.id}>
            <Link to={questionHref(s.questionId)} className="group grid grid-cols-[1.25rem_1fr_auto] items-center gap-x-3 px-3 py-2.5 transition-colors sm:px-4 hover:bg-accent/60 sm:grid-cols-[1.25rem_1fr_6rem_4.5rem_auto]">
              <span className={cn('font-mono text-sm', ok ? 'text-pass' : bad ? 'text-fail' : 'text-muted-foreground')}>{ok ? '✓' : bad ? '✗' : '·'}</span>
              <span className="min-w-0">
                {showQuestion && <span className="block truncate text-[14.5px] group-hover:underline">{s.questionTitle}</span>}
                <span className="block truncate font-mono text-[11.5px] text-muted-foreground">
                  {s.questionId} · {s.mode === 'check' ? 'checks' : s.level ? `run ${s.level}` : 'run'}{s.language && s.language !== 'ts' ? ` · ${LANGUAGE_LABELS[s.language]}` : ''} · {formatDistanceToNowStrict(new Date(s.createdAt), { addSuffix: true })}
                </span>
              </span>
              <span className="num hidden text-right text-[13px] sm:block">{s.total != null && s.passed != null ? `${s.passed}/${s.total}` : ''}</span>
              <span className="num hidden text-right text-[12px] text-muted-foreground sm:block">{s.durationMs != null ? formatDuration(s.durationMs) : ''}</span>
              <SubmissionStatusBadge status={s.status} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
