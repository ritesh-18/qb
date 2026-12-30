import { ChevronDown, ChevronUp, FlaskConical, Play, Terminal } from 'lucide-react';
import type { Submission } from '@qbank/shared';
import { Button, Tabs, TabsContent, TabsLine, TabsLineTrigger, Tooltip } from '@/components/ui';
import { SubmissionStatusBadge } from '@/components/SubmissionStatusBadge';
import { PendingView, ResultView } from './ResultView';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const MOD = isMac ? '⌘' : 'Ctrl';

export function RunPanel({
  submission,
  sending,
  collapsed,
  onToggle,
  onRun,
  hasChecks,
  runLabel = 'Run',
  aiAction,
  tab,
  onTab,
}: {
  submission: Submission | undefined;
  sending: boolean;
  collapsed: boolean;
  onToggle: () => void;
  onRun: (mode: 'run' | 'check') => void;
  hasChecks: boolean;
  runLabel?: string;
  aiAction?: React.ReactNode;
  tab: string;
  onTab: (t: string) => void;
}) {
  const busy = sending || submission?.status === 'queued' || submission?.status === 'running';
  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-2">
        <button type="button" onClick={onToggle} className="flex items-center gap-1.5 rounded-[2px] px-2 py-1 font-mono text-[13px] hover:bg-accent" aria-expanded={!collapsed}>
          <Terminal className="size-4 text-muted-foreground" /> Results
          {collapsed ? <ChevronUp className="size-4 text-muted-foreground" /> : <ChevronDown className="size-4 text-muted-foreground" />}
        </button>
        {submission && <SubmissionStatusBadge status={submission.status} />}
        <div className="ml-auto flex items-center gap-2">
          {aiAction}
          {hasChecks && (
            <Tooltip content="Runs the visible tests plus the hidden checks">
              <Button variant="outline" size="sm" disabled={busy} onClick={() => onRun('check')}>
                <FlaskConical /> <span className="hidden sm:inline">Run hidden checks</span><span className="sm:hidden">Checks</span>
              </Button>
            </Tooltip>
          )}
          <Tooltip content={`Run tests (${MOD} + Enter)`}>
            <Button size="sm" variant="success" loading={busy} onClick={() => onRun('run')}>
              {!busy && <Play className="fill-current" />} {runLabel}
            </Button>
          </Tooltip>
        </div>
      </div>
      {!collapsed && (
        <Tabs value={tab} onValueChange={onTab} className="flex min-h-0 flex-1 flex-col">
          <TabsLine>
            <TabsLineTrigger value="result">Test result</TabsLineTrigger>
            <TabsLineTrigger value="output">
              Output {submission?.stdout ? <span className="size-1.5 rounded-[1px] bg-foreground" /> : null}
            </TabsLineTrigger>
          </TabsLine>
          <TabsContent value="result" className="min-h-0 flex-1 overflow-y-auto p-4 scroll-thin">
            {sending && !submission ? (
              <PendingView status="sending" />
            ) : !submission ? (
              <div className="term py-1 text-[12.5px] text-muted-foreground">
                <p>
                  <span className="text-foreground">$</span> <span className="text-ink-2">waiting for your first run</span>
                  <span className="ml-1 inline-block h-[13px] w-[7px] translate-y-[2px] animate-blink bg-brand" />
                </p>
                <p className="mt-1">press Run or {MOD} + Enter. the tests run in a fresh sandbox and report each level.</p>
              </div>
            ) : submission.status === 'queued' || submission.status === 'running' ? (
              <PendingView status={submission.status} queuePosition={submission.queuePosition} />
            ) : (
              <ResultView result={submission} />
            )}
          </TabsContent>
          <TabsContent value="output" className="min-h-0 flex-1 overflow-y-auto p-4 scroll-thin">
            {submission?.stdout ? (
              <div className="term rounded-[3px] border border-border bg-card p-3 text-[12px]">
                <p className="text-muted-foreground">
                  <span className="text-foreground">$</span> console output
                </p>
                <pre className="mt-1 whitespace-pre-wrap font-mono leading-relaxed">{submission.stdout}</pre>
              </div>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">No console output. Use console.log in your code to print here.</p>
            )}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
