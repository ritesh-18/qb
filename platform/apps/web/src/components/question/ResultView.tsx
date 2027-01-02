import { useState } from 'react';
import { AlertOctagon, CheckCircle2, ChevronRight, CircleSlash, TimerOff, XCircle } from 'lucide-react';
import type { LevelResult, Submission, SubmissionResult, TestResult } from '@qbank/shared';
import { cn, formatDuration, percent } from '@/lib/utils';
import { Progress } from '@/components/ui';
import { Spinner, useElapsed } from '@/components/terminal/Spinner';

type ResultLike = Partial<Omit<SubmissionResult, 'status'>> & { status: Submission['status'] };

const BANNER = {
  passed: { icon: CheckCircle2, title: 'All tests passed', cls: 'border-pass bg-pass/8 text-pass' },
  failed: { icon: XCircle, title: 'Some tests failed', cls: 'border-fail bg-fail/6 text-fail' },
  error: { icon: AlertOctagon, title: 'Error', cls: 'border-fail bg-fail/6 text-fail' },
  timeout: { icon: TimerOff, title: 'Timed out', cls: 'border-warning bg-warning/8 text-warning' },
} as const;

/** A live terminal while the run is queued or running. */
export function PendingView({ status, queuePosition }: { status: 'queued' | 'running' | 'sending'; queuePosition?: number | null }) {
  const elapsed = useElapsed(true);
  return (
    <div className="term py-1 text-[12.5px]">
      <p className="text-muted-foreground">
        <span className="text-foreground">$</span> qbank run --levels
      </p>
      <p className="animate-line-in text-ink-2">› submitted {status === 'sending' ? <Spinner className="ml-1 text-brand" /> : '✓'}</p>
      {status !== 'sending' && (
        <p className="animate-line-in text-ink-2">
          › queued{status === 'queued' && queuePosition != null ? ` (position ${queuePosition})` : ''} {status === 'queued' ? <Spinner className="ml-1 text-brand" /> : '✓'}
        </p>
      )}
      {status === 'running' && (
        <>
          <p className="animate-line-in text-ink-2">› sandbox up: no network · memory and time limits ✓</p>
          <p className="animate-line-in text-foreground">
            <Spinner className="mr-2 text-brand" />
            running tests… <span className="num text-muted-foreground">{(elapsed / 1000).toFixed(1)}s</span>
          </p>
        </>
      )}
    </div>
  );
}

function LevelRow({ l, i }: { l: LevelResult; i: number }) {
  const ok = l.total > 0 && l.passed === l.total;
  return (
    <div className="flex animate-line-in items-center gap-3 font-mono" style={{ animationDelay: `${120 + i * 110}ms` }}>
      <span className={cn('w-4 shrink-0 text-xs', ok ? 'text-pass' : 'text-fail')}>{ok ? '✓' : '✗'}</span>
      <span className={cn('w-14 shrink-0 text-xs font-semibold', ok ? 'text-success' : 'text-foreground')}>{l.level}</span>
      <span className="hidden w-48 shrink-0 truncate text-xs text-muted-foreground sm:block" title={l.title}>
        {l.title}
      </span>
      <Progress value={percent(l.passed, l.total)} className="flex-1" barClassName={ok ? 'bg-success' : l.passed > 0 ? 'bg-warning' : 'bg-destructive'} />
      <span className="w-12 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
        {l.passed}/{l.total}
      </span>
    </div>
  );
}

function TestRow({ t, i }: { t: TestResult; i: number }) {
  const [open, setOpen] = useState(t.status === 'failed');
  const Icon = t.status === 'passed' ? CheckCircle2 : t.status === 'failed' ? XCircle : CircleSlash;
  return (
    <li className="animate-line-in rounded-[2px] border border-border/70" style={{ animationDelay: `${300 + Math.min(i, 20) * 35}ms` }}>
      <button
        type="button"
        onClick={() => t.error && setOpen((o) => !o)}
        className={cn('flex w-full items-center gap-2 px-3 py-2 text-left text-sm', t.error && 'hover:bg-accent/50')}
      >
        <Icon className={cn('size-4 shrink-0', t.status === 'passed' ? 'text-success' : t.status === 'failed' ? 'text-destructive' : 'text-muted-foreground')} />
        <span className="shrink-0 rounded-[2px] bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">{t.level}</span>
        <span className="min-w-0 flex-1 truncate">{t.name}</span>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{formatDuration(t.durationMs)}</span>
        {t.error && <ChevronRight className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} />}
      </button>
      {open && t.error && (
        <pre className="mx-3 mb-3 max-h-64 overflow-auto whitespace-pre-wrap border-l-2 border-fail bg-fail/5 p-3 font-mono text-xs leading-relaxed text-fail scroll-thin">
          {t.error}
        </pre>
      )}
    </li>
  );
}

/** Summary banner + per-level progress + expandable test list. */
export function ResultView({ result, title, compact }: { result: ResultLike; title?: string; compact?: boolean }) {
  const [showPassed, setShowPassed] = useState(false);
  if (result.status === 'queued' || result.status === 'running') return <PendingView status={result.status} />;
  const b = BANNER[result.status];
  const tests = result.tests ?? [];
  const failing = tests.filter((t) => t.status === 'failed');
  const passing = tests.filter((t) => t.status === 'passed');
  const shown = showPassed || failing.length === 0 ? tests : failing;

  return (
    <div className="space-y-4">
      <div className={cn('relative flex animate-line-in flex-wrap items-center gap-x-4 gap-y-1 rounded-[3px] border border-l-[3px] px-4 py-3', b.cls)}>
        {result.status === 'passed' && !compact && (
          <span className="stamp pointer-events-none absolute -top-3 left-52 animate-stamp bg-card text-[13px] text-pass" style={{ animationDelay: '450ms' }} aria-hidden>
            solved
          </span>
        )}
        <b.icon className="size-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{title ?? b.title}</p>
          {title && <p className="text-xs opacity-80">{b.title}</p>}
        </div>
        <div className="flex gap-4 text-sm tabular-nums">
          {result.total != null && (
            <span>
              <strong>{result.passed ?? 0}</strong>/{result.total} tests
            </span>
          )}
          {result.durationMs != null && <span className="opacity-80">{formatDuration(result.durationMs)}</span>}
        </div>
      </div>

      {result.error && (
        <div>
          <p className="label mb-1.5">
            {result.status === 'timeout' ? 'Timeout' : 'Error output'}
          </p>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap border-l-2 border-fail bg-fail/5 p-3 font-mono text-xs leading-relaxed text-fail scroll-thin">
            {result.error}
          </pre>
        </div>
      )}

      {!!result.levels?.length && (
        <div className="space-y-2.5 rounded-[3px] border border-border p-4">
          {result.levels.map((l, i) => (
            <LevelRow key={l.level} l={l} i={i} />
          ))}
        </div>
      )}

      {tests.length > 0 && !compact && (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="label">
              Tests {failing.length > 0 && <span className="text-destructive">· {failing.length} failing</span>}
            </p>
            {failing.length > 0 && passing.length > 0 && (
              <button type="button" className="text-xs font-medium text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground" onClick={() => setShowPassed((s) => !s)}>
                {showPassed ? 'Show failing only' : `Show all ${tests.length}`}
              </button>
            )}
          </div>
          <ul className="space-y-1.5">
            {shown.map((t, i) => (
              <TestRow key={`${t.level}-${t.name}-${i}`} t={t} i={i} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
