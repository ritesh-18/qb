import { lazy, Suspense, useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Bot, Eraser, Lightbulb, MessagesSquare, SearchCode, Sparkles, Square, X } from 'lucide-react';
import { AI_MAX_MESSAGE, type AiMessage, type AiMode, type AiThread } from '@qbank/shared';
import { aiKeys, streamAi, useAiStatus, useAiThread } from '@/lib/ai';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { keys } from '@/lib/queries';
import { aiPanel, useAiPanel, type AiRequest } from '@/hooks/useAi';
// The panel is on every page; load the Markdown renderer (and highlight.js) only when a message shows.
const LazyMarkdown = lazy(() => import('@/components/Markdown').then((m) => ({ default: m.Markdown })));
function Markdown({ className, children }: { className?: string; children: string }): ReactNode {
  return (
    <Suspense fallback={<p className={`whitespace-pre-wrap ${className ?? ''}`}>{children}</p>}>
      <LazyMarkdown className={className}>{children}</LazyMarkdown>
    </Suspense>
  );
}
import { Spinner } from '@/components/terminal/Spinner';
import { Tooltip } from '@/components/ui';

const MODE_TAG: Partial<Record<AiMode, string>> = { hint: 'hint', debug: 'why failing', review: 'review', interview: 'interview', feedback: 'feedback' };

/** Next rung of the hint ladder for a question (and level), remembered per browser. */
function hintKey(questionId: string, level?: string | null) {
  return `qb-hint:${questionId}:${level ?? 'all'}`;
}
export function nextHintStep(questionId: string, level?: string | null): number {
  return Math.min(3, Number(localStorage.getItem(hintKey(questionId, level)) ?? 0) + 1);
}

const SUGGESTIONS = ['Explain union-find in simple terms', 'When do I use a heap vs sorting?', 'How do I estimate QPS in an HLD round?', 'What is a good STAR answer?'];

export function AiPanel() {
  const { open, context, request } = useAiPanel();
  const { user } = useAuth();
  const qc = useQueryClient();
  const status = useAiStatus();
  const scope = context?.questionId ?? 'general';
  const thread = useAiThread(context?.questionId ?? null, open);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState<{ mode: AiMode; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [typedMode, setTypedMode] = useState<AiMode>('chat');
  const abort = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const isHld = context?.track === 'hld';
  const isBehavioral = context?.track === 'behavioral';
  const isCode = context?.kind === 'code' || context?.kind === 'bugsquash';
  // Default typed mode per page: HLD continues the interview, behavioural gets feedback.
  useEffect(() => setTypedMode(isHld ? 'interview' : isBehavioral ? 'feedback' : 'chat'), [scope, isHld, isBehavioral]);

  const messages = thread.data?.messages ?? [];
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, streaming?.text, open]);
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 50);
  }, [open, scope]);

  const append = useCallback(
    (m: AiMessage) =>
      qc.setQueryData<AiThread>(aiKeys.thread(scope), (old) =>
        old?.messages.some((x) => x.id === m.id) ? old : { threadId: old?.threadId ?? null, scope, messages: [...(old?.messages ?? []), m] },
      ),
    [qc, scope],
  );

  const send = useCallback(
    async (req: AiRequest) => {
      // Wait for the saved conversation to load first, or it would overwrite the new messages.
      if (streaming || !thread.isSuccess) return;
      setError(null);
      const ctrl = new AbortController();
      abort.current = ctrl;
      setStreaming({ mode: req.mode, text: '' });
      let acc = '';
      try {
        await streamAi(
          {
            mode: req.mode,
            questionId: context?.questionId ?? null,
            level: context?.level ?? null,
            language: context?.language ?? null,
            message: req.message ?? '',
            hintStep: req.hintStep ?? 1,
            submissionId: req.submissionId ?? null,
            files: req.mode === 'chat' || req.mode === 'hint' ? (context?.getFiles?.() ?? null) : null,
          },
          (e) => {
            if (e.type === 'start') append(e.userMessage);
            else if (e.type === 'delta') {
              acc += e.text;
              setStreaming({ mode: req.mode, text: acc });
            } else if (e.type === 'done') {
              append(e.message);
              qc.setQueryData(aiKeys.status, (old: typeof status.data) => (old ? { ...old, usedToday: e.usedToday } : old));
              if (req.mode === 'hint' && context) {
                localStorage.setItem(hintKey(context.questionId, context.level), String(req.hintStep ?? 1));
                void qc.invalidateQueries({ queryKey: keys.question(...(context.questionId.split('/') as [string, string])) });
              }
            } else if (e.type === 'error') setError(e.message);
          },
          ctrl.signal,
        );
      } catch (e) {
        if (!ctrl.signal.aborted) setError(errorMessage(e));
      } finally {
        if (ctrl.signal.aborted && acc) append({ id: `local-${Date.now()}`, role: 'assistant', mode: req.mode, content: `${acc}\n\n_(stopped)_`, createdAt: new Date().toISOString() });
        setStreaming(null);
        abort.current = null;
      }
    },
    [streaming, thread.isSuccess, context, append, qc, status.data],
  );

  // Buttons elsewhere in the app ("Get a hint", "Why is it failing?") queue a request.
  useEffect(() => {
    if (!open || !request || streaming || !status.data?.enabled || !thread.isSuccess) return;
    const r = aiPanel.takeRequest();
    if (r) void send(r);
  }, [open, request, streaming, status.data?.enabled, thread.isSuccess, send]);

  // Cmd/Ctrl + J toggles the panel.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.key === 'j' || e.key === 'J') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        aiPanel.toggle();
      } else if (e.key === 'Escape' && open && !streaming) aiPanel.close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, streaming]);

  const submit = () => {
    const text = input.trim();
    if (!text || streaming) return;
    setInput('');
    void send({ mode: typedMode, message: text });
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const clear = async () => {
    abort.current?.abort();
    await api.del(`/ai/thread${context ? `?questionId=${encodeURIComponent(context.questionId)}` : ''}`).catch(() => {});
    qc.setQueryData<AiThread>(aiKeys.thread(scope), { threadId: null, scope, messages: [] });
    if (context) for (const lv of ['all', 'L1', 'L2', 'L3']) localStorage.removeItem(`qb-hint:${context.questionId}:${lv}`);
  };

  if (!open) return null;
  const s = status.data;
  const hintStep = context ? nextHintStep(context.questionId, context.level) : 1;
  const run = context?.lastRun;
  const runFailed = run && ['failed', 'error', 'timeout'].includes(run.status);
  const runPassed = run?.status === 'passed';
  const providerName = s?.provider === 'bedrock' ? 'Amazon Bedrock (your AWS account)' : s?.provider === 'openai' ? 'OpenAI' : s?.provider === 'gemini' ? 'Google Gemini' : 'a mock model (local testing)';

  return (
    <aside
      className="fixed inset-0 z-40 flex flex-col border-l border-foreground/70 bg-background data-[open=true]:animate-fade-in sm:left-auto sm:w-[26rem] sm:shadow-[-8px_0_0_0_color-mix(in_oklab,var(--color-foreground)_8%,transparent)] lg:z-30 lg:shadow-none"
      data-open="true"
      aria-label="AI assistant"
    >
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
        <Bot className="size-4 text-brand" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{context ? context.title : 'Study assistant'}</p>
          <p className="truncate font-mono text-[11px] text-muted-foreground">
            {context ? `${context.questionId}${context.level ? ` · ${context.level}` : ''}` : 'general study'} · {s?.model ?? 'off'}
          </p>
        </div>
        <Tooltip content="Clear this conversation">
          <button type="button" onClick={clear} disabled={!messages.length} aria-label="Clear conversation" className="grid size-8 place-items-center rounded-[3px] text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40">
            <Eraser className="size-4" />
          </button>
        </Tooltip>
        <button type="button" onClick={aiPanel.close} aria-label="Close assistant" className="grid size-8 place-items-center rounded-[3px] text-muted-foreground hover:bg-accent hover:text-foreground">
          <X className="size-4" />
        </button>
      </header>

      {!s ? (
        <div className="grid flex-1 place-items-center text-muted-foreground">
          <Spinner className="text-brand" />
        </div>
      ) : !s.enabled ? (
        <div className="flex-1 p-6 font-mono text-[12.5px] leading-relaxed text-ink-2">
          <p className="text-fail">✗ assistant is off</p>
          {user?.role === 'admin' ? (
            <p className="mt-3">
              Set <span className="text-foreground">AI_PROVIDER=bedrock</span> (with AWS credentials), <span className="text-foreground">AI_PROVIDER=openai</span> (with OPENAI_API_KEY) or <span className="text-foreground">AI_PROVIDER=gemini</span> (with GEMINI_API_KEY) in the API’s .env and restart it. For local testing,{' '}
              <span className="text-foreground">AI_PROVIDER=mock</span> needs no key.
            </p>
          ) : (
            <p className="mt-3">The admin hasn’t switched the assistant on yet.</p>
          )}
        </div>
      ) : (
        <>
          <div ref={listRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 scroll-thin" role="log" aria-live="polite">
            {thread.isPending ? (
              <p className="font-mono text-[12px] text-muted-foreground">
                <Spinner className="mr-2 text-brand" /> loading conversation…
              </p>
            ) : messages.length === 0 && !streaming ? (
              <div className="font-mono text-[12.5px] leading-relaxed text-ink-2">
                <p className="text-foreground">$ assistant --study-only</p>
                <p className="mt-2">
                  {context
                    ? isCode
                      ? 'Ask about this question, take a hint (three steps, never the full answer), or let me look at a failing run.'
                      : isHld
                        ? 'I can play the interviewer for this design. Start the interview and answer my questions one at a time.'
                        : isBehavioral
                          ? 'Paste your answer to this question and I’ll check it for STAR structure, ownership and impact.'
                          : 'Stuck on this puzzle? Take a hint. I won’t give the answer straight away.'
                    : 'Ask anything about interview prep: algorithms, system design, backend, AI engineering or how to answer a round.'}
                </p>
                {!context && (
                  <div className="mt-4 flex flex-col items-start gap-1.5">
                    {SUGGESTIONS.map((q) => (
                      <button key={q} type="button" onClick={() => void send({ mode: 'chat', message: q })} className="text-left text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">
                        › {q}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              messages.map((m) => <Bubble key={m.id} m={m} />)
            )}
            {streaming && (
              <div className="animate-line-in">
                <p className="mb-1 font-mono text-[11px] text-muted-foreground">
                  ai{MODE_TAG[streaming.mode] ? ` · ${MODE_TAG[streaming.mode]}` : ''}
                </p>
                {streaming.text ? (
                  <Markdown className="text-[14px]">{streaming.text}</Markdown>
                ) : (
                  <p className="font-mono text-[12px] text-ink-2">
                    <Spinner className="mr-2 text-brand" /> thinking…
                  </p>
                )}
              </div>
            )}
            {error && <p className="border-l-2 border-fail pl-3 font-mono text-[12px] text-fail">✗ {error}</p>}
          </div>

          {context && (
            <div className="flex shrink-0 flex-wrap gap-1.5 border-t border-dashed border-border px-4 py-2.5">
              {(isCode || context.track === 'puzzles') && (
                <Chip icon={Lightbulb} disabled={!!streaming} onClick={() => void send({ mode: 'hint', hintStep })}>
                  hint {hintStep}/3
                </Chip>
              )}
              {isCode && runFailed && (
                <Chip icon={SearchCode} disabled={!!streaming} onClick={() => void send({ mode: 'debug', submissionId: run!.id })}>
                  why is it failing?
                </Chip>
              )}
              {isCode && runPassed && (
                <Chip icon={Sparkles} disabled={!!streaming} onClick={() => void send({ mode: 'review', submissionId: run!.id })}>
                  review my solution
                </Chip>
              )}
              {isHld && (
                <Chip icon={MessagesSquare} disabled={!!streaming} onClick={() => void send({ mode: 'interview' })}>
                  {messages.some((m) => m.mode === 'interview') ? 'next question' : 'start the interview'}
                </Chip>
              )}
              {(isHld || isBehavioral) && (
                <span className="ml-auto flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                  typing as
                  <select value={typedMode} onChange={(e) => setTypedMode(e.target.value as AiMode)} className="rounded-[2px] border border-border bg-card px-1 py-0.5 text-foreground">
                    <option value="chat">question</option>
                    {isHld && <option value="interview">interview answer</option>}
                    {isBehavioral && <option value="feedback">my answer (feedback)</option>}
                  </select>
                </span>
              )}
            </div>
          )}

          <div className="shrink-0 border-t border-border px-4 py-3">
            <div className="flex items-end gap-2 rounded-[3px] border border-foreground/40 bg-card px-3 py-2 focus-within:border-foreground">
              <span className="pb-0.5 font-mono text-[13px] text-muted-foreground">›</span>
              <textarea
                ref={inputRef}
                value={input}
                maxLength={AI_MAX_MESSAGE}
                onChange={(e) => setInput(e.target.value.slice(0, AI_MAX_MESSAGE))}
                onKeyDown={onKey}
                rows={Math.min(6, Math.max(1, input.split('\n').length))}
                placeholder={typedMode === 'feedback' ? 'Paste your STAR answer…' : typedMode === 'interview' ? 'Your answer to the interviewer…' : 'Ask a study question…'}
                aria-label="Message the assistant"
                className="max-h-40 min-w-0 flex-1 resize-none bg-transparent text-[14px] leading-relaxed outline-none placeholder:text-muted-foreground/70"
              />
              {streaming ? (
                <button type="button" onClick={() => abort.current?.abort()} aria-label="Stop" className="grid size-7 shrink-0 place-items-center rounded-[2px] bg-foreground text-background">
                  <Square className="size-3 fill-current" />
                </button>
              ) : (
                <button type="button" onClick={submit} disabled={!input.trim() || !thread.isSuccess} aria-label="Send" className="h-7 shrink-0 rounded-[2px] bg-foreground px-2.5 font-mono text-[12px] text-background disabled:opacity-40">
                  ↵
                </button>
              )}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-[10.5px] text-muted-foreground">
              <span>
                {s.usedToday}/{s.dailyLimit} today{input.length > AI_MAX_MESSAGE * 0.8 ? ` · ${input.length}/${AI_MAX_MESSAGE}` : ''}
              </span>
              <span className="truncate">messages go to {providerName}</span>
            </div>
          </div>
        </>
      )}
    </aside>
  );
}

function Bubble({ m }: { m: AiMessage }) {
  if (m.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-[3px] bg-foreground px-3 py-2 text-[14px] text-background">
          {MODE_TAG[m.mode] && <p className="mb-0.5 font-mono text-[10.5px] opacity-70">{MODE_TAG[m.mode]}</p>}
          <p className="whitespace-pre-wrap break-words">{m.content}</p>
        </div>
      </div>
    );
  }
  return (
    <div>
      <p className="mb-1 font-mono text-[11px] text-muted-foreground">ai{MODE_TAG[m.mode] ? ` · ${MODE_TAG[m.mode]}` : ''}</p>
      <Markdown className="text-[14px]">{m.content}</Markdown>
    </div>
  );
}

function Chip({ icon: Icon, children, onClick, disabled }: { icon: typeof Bot; children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 rounded-[3px] border border-foreground/30 px-2.5 py-1 font-mono text-[12px] text-foreground transition-colors hover:border-foreground hover:bg-card disabled:opacity-40"
    >
      <Icon className="size-3.5" />
      {children}
    </button>
  );
}
