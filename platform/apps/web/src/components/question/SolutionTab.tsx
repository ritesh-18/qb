import { useState } from 'react';
import { Eye, FileCode2, Lock } from 'lucide-react';
import { LANGUAGE_LABELS, languageOfPath, type Language, type QuestionDetail } from '@qbank/shared';
import { FENCE } from '@/lib/languages';
import { useQueryClient } from '@tanstack/react-query';
import { keys, useSolution } from '@/lib/queries';
import { trackEvent } from '@/lib/activity';
import { Button, ConfirmDialog, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { Markdown } from '@/components/Markdown';

export function SolutionTab({ q, language = 'ts' }: { q: QuestionDetail; language?: Language }) {
  const [confirm, setConfirm] = useState(false);
  const [revealed, setRevealed] = useState(!!q.progress.revealedAt);
  const s = useSolution(q.track, q.slug, language, revealed && q.hasSolution);
  const qc = useQueryClient();

  if (!q.hasSolution) return <EmptyState icon={FileCode2} title="No reference solution" description="This question doesn't ship with a solution yet." className="m-4" />;

  if (!revealed) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <div className="flex size-14 items-center justify-center rounded-[3px] border border-border">
          <Lock className="size-6 text-muted-foreground" />
        </div>
        <div className="space-y-1">
          <p className="font-semibold">The solution is hidden</p>
          <p className="max-w-sm text-sm text-muted-foreground">Struggling is where the learning happens. Reveal it when you're done or truly stuck.</p>
        </div>
        <Button onClick={() => setConfirm(true)}>
          <Eye /> Reveal solution
        </Button>
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title="Try for 20 more minutes?"
          description="Seeing the solution now takes away the chance to solve it yourself. It will be recorded as revealed."
          cancelLabel="Keep trying"
          confirmLabel="Reveal anyway"
          onConfirm={() => {
            setConfirm(false);
            setRevealed(true);
            trackEvent({ type: 'solution_reveal', questionId: q.id });
            void qc.invalidateQueries({ queryKey: keys.question(q.track, q.slug) });
          }}
        />
      </div>
    );
  }

  if (s.isPending)
    return (
      <div className="space-y-3 p-5">
        <Skeleton className="h-7 w-1/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  if (s.isError) return <ErrorState error={s.error} title="Couldn't load the solution" onRetry={() => s.refetch()} className="m-4" />;

  const files = Object.entries(s.data.solutionFiles);
  const shown: Language = s.data.language ?? 'ts';
  const dir = shown === 'ts' ? 'solution' : `solutions/${shown}`;
  return (
    <div className="space-y-6 p-5">
      {s.data.solutionMd && <Markdown track={q.track}>{s.data.solutionMd}</Markdown>}
      {files.length > 0 && (
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            Reference files
            {s.data.fallback && (
              <span className="rounded-[2px] border border-border px-1.5 py-0.5 font-mono text-[11px] font-normal text-muted-foreground" title={`No ${LANGUAGE_LABELS[language]} reference solution yet`}>
                shown in {LANGUAGE_LABELS[shown]}
              </span>
            )}
          </h2>
          {files.map(([name, content]) => (
            <div key={name} className="overflow-hidden rounded-[3px] border border-border">
              <div className="flex items-center gap-2 border-b border-border bg-muted/50 px-3 py-1.5 font-mono text-xs text-muted-foreground">
                <FileCode2 className="size-3.5" /> {dir}/{name}
              </div>
              <Markdown className="[&_pre]:m-0 [&_pre]:rounded-none [&_pre]:border-0">{'```' + FENCE[languageOfPath(name) ?? shown] + '\n' + content.replace(/\n$/, '') + '\n```'}</Markdown>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
