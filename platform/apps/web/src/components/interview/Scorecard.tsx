import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ChevronDown, RotateCcw } from 'lucide-react';
import type { InterviewSession } from '@qbank/shared';
import { Button, buttonVariants, Card } from '@/components/ui';
import { isPositive, KIND_LABEL, VERDICT_LABEL } from '@/lib/interview';
import { cn } from '@/lib/utils';

function Cells({ score }: { score: number }) {
  return (
    <span className="flex gap-[3px]" aria-label={`${score} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={cn('h-2.5 w-5 rounded-[1px] border', i <= score ? (score >= 3 ? 'border-brand bg-brand' : 'border-fail bg-fail') : 'border-border bg-transparent')} />
      ))}
    </span>
  );
}

function List({ title, items, tone }: { title: string; items: string[]; tone: 'good' | 'fix' | 'next' }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="label mb-3 !text-foreground">{title}</h3>
      <ul className="space-y-2.5">
        {items.map((s, i) => (
          <li key={i} className="flex gap-3 text-[15px] leading-relaxed">
            <span className={cn('num mt-[3px] shrink-0 text-[12px]', tone === 'good' ? 'text-brand' : tone === 'fix' ? 'text-fail' : 'text-muted-foreground')}>
              {tone === 'good' ? '+' : tone === 'fix' ? '–' : `${i + 1}.`}
            </span>
            <span>{s}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The end-of-interview result: verdict stamp, scores per dimension, and what to work on. */
export function Scorecard({ session, onAgain }: { session: InterviewSession; onAgain: () => void }) {
  const [showTranscript, setShowTranscript] = useState(false);
  const r = session.report;
  const minutes = session.endedAt ? Math.max(1, Math.round((Date.parse(session.endedAt) - Date.parse(session.startedAt)) / 60_000)) : null;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 lg:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link to="/interview" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
          <ArrowLeft /> All interviews
        </Link>
        <Button variant="outline" size="sm" onClick={onAgain}>
          <RotateCcw /> Practise again
        </Button>
      </div>

      <header className="relative border-b border-foreground pb-6">
        <div className="label">
          Mock interview · {KIND_LABEL[session.kind]} · {new Date(session.startedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
          {minutes && ` · ${minutes} min`}
        </div>
        <h1 className="display mt-2 max-w-[80%] text-[2.3rem]">{session.questionTitle}</h1>
        {r && (
          <div className={cn('stamp absolute right-0 top-2 animate-stamp text-lg sm:text-xl', isPositive(r.verdict) ? 'text-brand' : 'text-fail')}>{VERDICT_LABEL[r.verdict]}</div>
        )}
      </header>

      {!r ? (
        <Card className="mt-8 p-6">
          <p className="text-[15px]">
            {session.status === 'abandoned'
              ? 'This interview ended before there was enough to score. Answer at least two questions next time to get a scorecard.'
              : 'No scorecard for this interview.'}
          </p>
        </Card>
      ) : (
        <>
          <section className="grid gap-8 py-8 md:grid-cols-[180px_1fr]">
            <div>
              <div className="label">Overall</div>
              <div className="num mt-1 text-6xl font-medium">
                {r.overall}
                <span className="text-2xl text-muted-foreground">/5</span>
              </div>
            </div>
            <p className="text-[17px] leading-relaxed text-ink-2">{r.summary}</p>
          </section>

          {r.dimensions.length > 0 && (
            <section className="border-t border-dashed border-border py-8">
              <h2 className="label mb-4 !text-foreground">Scores</h2>
              <div className="divide-y divide-dashed divide-border">
                {r.dimensions.map((d) => (
                  <div key={d.name} className="grid gap-2 py-3.5 sm:grid-cols-[220px_130px_1fr] sm:items-baseline sm:gap-6">
                    <span className="font-medium">{d.name}</span>
                    <Cells score={d.score} />
                    <span className="text-[14px] text-ink-2">{d.comment}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="grid gap-8 border-t border-dashed border-border py-8 md:grid-cols-2">
            <List title="What went well" items={r.strengths} tone="good" />
            <List title="To improve" items={r.improvements} tone="fix" />
          </section>
          {r.nextSteps.length > 0 && (
            <section className="border-t border-dashed border-border py-8">
              <List title="Practise next" items={r.nextSteps} tone="next" />
            </section>
          )}
        </>
      )}

      <section className="border-t border-foreground pt-6">
        <button type="button" onClick={() => setShowTranscript((v) => !v)} className="label flex items-center gap-2 !text-foreground hover:underline">
          <ChevronDown className={cn('size-4 transition-transform', showTranscript && 'rotate-180')} /> Transcript · {session.turns.length} turns
        </button>
        {showTranscript && (
          <ol className="mt-5 space-y-4">
            {session.turns.map((t) => (
              <li key={t.id} className="grid gap-1 sm:grid-cols-[110px_1fr] sm:gap-4">
                <span className={cn('label pt-0.5', t.role === 'candidate' && '!text-brand')}>{t.role === 'candidate' ? 'You' : 'Interviewer'}</span>
                <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{t.content}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
