import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ChevronDown, Keyboard, Loader2, Mic, MicOff, Phone, Play, RotateCcw, Send, SkipForward } from 'lucide-react';
import type { InterviewSession, InterviewTurn, Language, Submission } from '@qbank/shared';
import { LanguagePicker } from '@/components/question/LanguagePicker';
import { mainFile, rememberLanguage, starterFor } from '@/lib/languages';
import { Button, ConfirmDialog, ErrorState, Skeleton, Textarea } from '@/components/ui';
import { Markdown } from '@/components/Markdown';
import { MultiFileEditor, type EditorFile } from '@/components/question/MultiFileEditor';
import { Scorecard } from '@/components/interview/Scorecard';
import { VoiceOrb, type OrbState } from '@/components/interview/VoiceOrb';
import { api, errorMessage } from '@/lib/api';
import { KIND_LABEL, streamTurn, useEndInterview, useInterview, useInterviewConfig } from '@/lib/interview';
import { FINAL_STATUSES, useQuestion, useSubmission } from '@/lib/queries';
import { useVoice, voice, type Speech } from '@/lib/voice/engine';
import { cn } from '@/lib/utils';

type Status = 'idle' | 'thinking' | 'speaking';
/** What the layout shares with the interviewer on each turn. */
type RoomContext = { files: Record<string, string> | null; run: string | null; language?: Language | null };

function clock(ms: number) {
  const s = Math.round(Math.abs(ms) / 1000);
  return `${ms < 0 ? '+' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Remaining time, ticking every second. Negative once over time. */
function useRemaining(session: InterviewSession | undefined) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!session) return 0;
  return Date.parse(session.startedAt) + session.durationMin * 60_000 - now;
}

export default function InterviewRoomPage() {
  const { id = '' } = useParams();
  const q = useInterview(id);
  const nav = useNavigate();
  if (q.isPending) return <div className="p-10"><Skeleton className="h-[60vh]" /></div>;
  if (q.isError) return <div className="p-10"><ErrorState error={q.error} title="Couldn't load this interview" onRetry={() => q.refetch()} /></div>;
  if (q.data.status !== 'active') return <Scorecard session={q.data} onAgain={() => nav(`/interview?kind=${q.data.kind}`)} />;
  return <Room key={q.data.id} initial={q.data} />;
}

function Room({ initial }: { initial: InterviewSession }) {
  const location = useLocation();
  const cfg = useInterviewConfig();
  const v = useVoice();
  const end = useEndInterview(initial.id);
  const remaining = useRemaining(initial);

  const voiceMode = initial.voice;
  const voiceId = (location.state as { voiceId?: string } | null)?.voiceId ?? cfg.data?.defaultVoice ?? 'af_heart';
  const rate = cfg.data?.speechRate ?? 1;
  const autoSendMs = cfg.data?.autoSendMs ?? 2200;
  const name = cfg.data?.interviewerNames[initial.kind] ?? 'Interviewer';

  const [turns, setTurns] = useState<InterviewTurn[]>(initial.turns);
  const [live, setLive] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(!voiceMode);
  const [muted, setMuted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [wrapUp, setWrapUp] = useState(false);

  const draftRef = useRef('');
  draftRef.current = draft;
  const busy = useRef(false);
  const speech = useRef<Speech | null>(null);
  const abort = useRef<AbortController | null>(null);
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const getContext = useRef<() => RoomContext>(() => ({ files: null, run: null }));
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const sendRef = useRef<(m: string) => Promise<void>>(async () => {});

  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [turns.length, live, draft]);

  const clearAuto = () => {
    if (autoTimer.current) clearTimeout(autoTimer.current);
    autoTimer.current = null;
  };

  const listen = useCallback(async () => {
    if (!voiceMode || mutedRef.current) return;
    await voice.startListening({
      onStart: clearAuto,
      onText: (text) => {
        setDraft((d) => (d ? `${d} ${text}` : text));
        clearAuto();
        // A pause this long after the last words sends the answer.
        autoTimer.current = setTimeout(() => {
          const st = voice.getState();
          if (!st.userSpeaking && st.transcribing === 0 && draftRef.current.trim()) void sendRef.current(draftRef.current);
        }, autoSendMs);
      },
    });
  }, [voiceMode, autoSendMs]);

  const finish = useCallback(async () => {
    clearAuto();
    abort.current?.abort();
    await voice.stop();
    const ctx = getContext.current();
    end.mutate({ files: ctx.files, language: ctx.language ?? null }, { onError: (e) => toast.error("Couldn't finish the interview", { description: errorMessage(e) }) });
  }, [end]);

  /** Sends what the candidate said (or '' to open / retry) and plays the interviewer's reply. */
  const send = useCallback(
    async (message: string) => {
      if (busy.current) return;
      busy.current = true;
      clearAuto();
      setFailed(false);
      const text = message.trim();
      setDraft('');
      if (voiceMode) await voice.pauseListening();
      const temp: InterviewTurn | null = text ? { id: `tmp-${Date.now()}`, role: 'candidate', content: text, createdAt: new Date().toISOString() } : null;
      if (temp) setTurns((t) => [...t, temp]);
      setStatus('thinking');
      setLive('');
      const ctrl = new AbortController();
      abort.current = ctrl;
      let ended = false;
      let ok = false;
      let saved = false; // the server stored the candidate's words
      if (voiceMode) speech.current = voice.speak(voiceId, rate);
      try {
        const ctx = getContext.current();
        await streamTurn(
          initial.id,
          { message: text, files: ctx.files, run: ctx.run, language: ctx.language ?? null },
          (e) => {
            if (e.type === 'start') {
              saved = true;
              if (e.candidate && temp) setTurns((t) => t.map((x) => (x.id === temp.id ? e.candidate! : x)));
            }
            else if (e.type === 'delta') {
              setStatus('speaking');
              setLive((l) => l + e.text);
              speech.current?.push(e.text);
            } else if (e.type === 'done') {
              ok = true;
              ended = e.ended;
              setTurns((t) => [...t, e.turn]);
              setLive('');
            } else if (e.type === 'error') {
              toast.error(e.message);
            }
          },
          ctrl.signal,
        );
      } catch (e) {
        if (!ctrl.signal.aborted) toast.error("The interviewer didn't answer", { description: errorMessage(e) });
      }
      speech.current?.end();
      if (!ok) {
        speech.current?.cancel();
        setLive('');
        if (saved) setFailed(true); // "Ask again" re-asks for a reply to the saved answer
        else if (temp) {
          // Never reached the server: put the words back so they can send them again.
          setTurns((t) => t.filter((x) => x.id !== temp.id));
          setDraft(text);
        } else setFailed(true);
      }
      await speech.current?.done;
      speech.current = null;
      setStatus('idle');
      busy.current = false;
      if (ended) {
        setWrapUp(true);
        void finish();
      } else if (voiceMode) void listen();
    },
    [initial.id, voiceMode, voiceId, rate, listen, finish],
  );
  sendRef.current = send;

  const join = async () => {
    setJoining(true);
    try {
      if (voiceMode) await voice.unlock();
      setJoined(true);
      const last = turns.at(-1);
      if (!last) await send('');
      else if (last.role === 'candidate') setFailed(true);
      else void listen();
    } finally {
      setJoining(false);
    }
  };

  // Leave cleanly: close the mic and stop speech.
  useEffect(
    () => () => {
      clearAuto();
      abort.current?.abort();
      void voice.stop();
    },
    [],
  );

  // Well over time and nobody wrapped up: end it.
  useEffect(() => {
    if (joined && remaining < -5 * 60_000 && !end.isPending && !wrapUp) {
      setWrapUp(true);
      void finish();
    }
  }, [joined, remaining, end.isPending, wrapUp, finish]);

  const toggleMute = async () => {
    const next = !muted;
    setMuted(next);
    mutedRef.current = next;
    if (next) await voice.pauseListening();
    else if (status === 'idle') void listen();
  };

  const orb: OrbState =
    status === 'thinking' ? 'thinking' : status === 'speaking' || v.speaking ? 'speaking' : !voiceMode || muted || !v.listening ? 'off' : v.userSpeaking ? 'hearing' : 'listening';

  if (end.isPending || wrapUp) {
    return (
      <div className="grid min-h-[70vh] place-items-center p-10 text-center">
        <div className="space-y-4">
          <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
          <p className="display text-2xl">Writing your scorecard…</p>
          <p className="text-sm text-muted-foreground">{name} is reviewing the transcript. This takes a few seconds.</p>
        </div>
      </div>
    );
  }

  const conversation = (
    <Conversation
      big={initial.kind === 'behavioral'}
      name={name}
      orb={orb}
      level={v.level}
      turns={turns}
      live={live}
      draft={draft}
      setDraft={setDraft}
      typing={typing}
      setTyping={setTyping}
      voiceMode={voiceMode}
      muted={muted}
      toggleMute={toggleMute}
      status={status}
      transcribing={v.transcribing > 0}
      voiceError={v.error}
      failed={failed}
      scroller={scroller}
      onSend={() => void send(draft)}
      onRetry={() => void send('')}
      onInterrupt={() => voice.interrupt()}
    />
  );

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col">
      {/* top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-foreground px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <div className="label">
            Mock interview · {KIND_LABEL[initial.kind]} · {name}
          </div>
          <h1 className="display truncate text-[1.45rem]">{initial.questionTitle}</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className={cn('num text-2xl tabular-nums', remaining < 0 ? 'text-fail' : remaining < 2 * 60_000 ? 'text-foreground' : 'text-ink-2')} aria-label="Time left">
            {clock(remaining)}
          </span>
          <Button variant="outline" size="sm" className="border-fail/50 text-fail hover:border-fail hover:bg-fail/5" onClick={() => setConfirmEnd(true)} disabled={!joined}>
            <Phone className="rotate-[135deg]" /> End interview
          </Button>
        </div>
      </div>

      {!joined ? (
        <Gate name={name} kind={KIND_LABEL[initial.kind]} minutes={initial.durationMin} voiceMode={voiceMode} joining={joining} resume={turns.length > 0} onJoin={() => void join()} />
      ) : initial.kind === 'coding' ? (
        <CodingLayout session={initial} getContext={getContext}>
          {conversation}
        </CodingLayout>
      ) : initial.kind === 'custom' ? (
        <BriefLayout session={initial} getContext={getContext}>
          {conversation}
        </BriefLayout>
      ) : initial.kind === 'system_design' ? (
        <DesignLayout id={initial.id} getContext={getContext}>
          {conversation}
        </DesignLayout>
      ) : (
        <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">{conversation}</div>
      )}

      <ConfirmDialog
        open={confirmEnd}
        onOpenChange={setConfirmEnd}
        title="End the interview?"
        description={
          turns.filter((t) => t.role === 'candidate').length >= 2
            ? "You'll get your scorecard straight away."
            : "You've answered fewer than two questions, so there won't be a scorecard."
        }
        confirmLabel="End interview"
        destructive
        onConfirm={() => {
          setConfirmEnd(false);
          setWrapUp(true);
          void finish();
        }}
      />
    </div>
  );
}

function Gate({ name, kind, minutes, voiceMode, joining, resume, onJoin }: { name: string; kind: string; minutes: number; voiceMode: boolean; joining: boolean; resume: boolean; onJoin: () => void }) {
  return (
    <div className="ruled grid flex-1 place-items-center p-6">
      <div className="w-full max-w-md space-y-6 rounded-[3px] border border-foreground bg-card p-8 text-center shadow-[4px_4px_0_0_var(--color-foreground)]">
        <VoiceOrb state="off" level={0} name={name} />
        <div>
          <p className="display text-[1.7rem]">{resume ? 'Pick up where you left off' : `${name} is ready for you`}</p>
          <p className="mt-2 text-[15px] text-ink-2">
            {kind} · {minutes} minutes · {voiceMode ? 'answer out loud; a short pause sends your answer' : 'type your answers'}
          </p>
        </div>
        <Button size="xl" className="w-full" onClick={onJoin} disabled={joining}>
          {joining ? <Loader2 className="animate-spin" /> : <Play />} {resume ? 'Rejoin' : 'Join interview'}
        </Button>
        {voiceMode && <p className="text-[12.5px] text-muted-foreground">Your browser will ask for the microphone. Use headphones if you can, so the interviewer doesn't hear itself.</p>}
      </div>
    </div>
  );
}

function Conversation(p: {
  big: boolean;
  name: string;
  orb: OrbState;
  level: number;
  turns: InterviewTurn[];
  live: string;
  draft: string;
  setDraft: (s: string) => void;
  typing: boolean;
  setTyping: (b: boolean) => void;
  voiceMode: boolean;
  muted: boolean;
  toggleMute: () => void;
  status: Status;
  transcribing: boolean;
  voiceError: string | null;
  failed: boolean;
  scroller: React.RefObject<HTMLDivElement | null>;
  onSend: () => void;
  onRetry: () => void;
  onInterrupt: () => void;
}) {
  const canSend = p.status === 'idle' && p.draft.trim().length > 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={cn('flex shrink-0 justify-center border-b border-dashed border-border', p.big ? 'py-8' : 'py-4')}>
        <VoiceOrb state={p.orb} level={p.level} name={p.name} size={p.big ? 'lg' : 'sm'} textMode={!p.voiceMode} />
      </div>

      <div ref={p.scroller} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 scroll-thin">
        {p.turns.map((t) => (
          <div key={t.id} className={cn('animate-line-in', t.role === 'candidate' && 'pl-8')}>
            <div className={cn('label mb-1', t.role === 'candidate' && '!text-brand')}>{t.role === 'candidate' ? 'You' : p.name}</div>
            <p className={cn('whitespace-pre-wrap leading-relaxed', t.role === 'interviewer' ? 'text-[16px]' : 'text-[15px] text-ink-2')}>{t.content}</p>
          </div>
        ))}
        {p.live && (
          <div>
            <div className="label mb-1">{p.name}</div>
            <p className="whitespace-pre-wrap text-[16px] leading-relaxed">
              {p.live.replace('[END]', '')}
              <span className="ml-0.5 inline-block h-4 w-[7px] translate-y-[2px] bg-foreground [animation:blink_1s_steps(2)_infinite]" />
            </p>
          </div>
        )}
        {p.failed && (
          <div className="flex items-center gap-3 rounded-[3px] border border-dashed border-fail/50 px-4 py-3 text-[14px]">
            <span className="flex-1 text-fail">The interviewer didn't reply.</span>
            <Button size="sm" variant="outline" onClick={p.onRetry}>
              <RotateCcw /> Ask again
            </Button>
          </div>
        )}
      </div>

      {/* composer */}
      <div className="shrink-0 border-t border-foreground bg-card/60 p-3">
        {p.voiceMode && !p.typing ? (
          <div className="space-y-2">
            {p.voiceError && <p className="text-[12.5px] text-fail">{p.voiceError}</p>}
            <div className={cn('min-h-[3.25rem] rounded-[3px] border px-3 py-2 text-[15px]', p.draft ? 'border-brand/50 bg-card' : 'border-dashed border-border text-muted-foreground')}>
              {p.draft || (p.orb === 'hearing' ? 'Listening…' : p.transcribing ? 'Writing down what you said…' : p.status === 'idle' ? (p.muted ? 'Mic is muted.' : 'Speak when you’re ready. A short pause sends your answer.') : '…')}
              {p.transcribing && p.draft && <Loader2 className="ml-2 inline size-3.5 animate-spin text-muted-foreground" />}
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant={p.muted ? 'default' : 'outline'} onClick={p.toggleMute} aria-label={p.muted ? 'Unmute' : 'Mute'}>
                {p.muted ? <MicOff /> : <Mic />} {p.muted ? 'Muted' : 'Mic on'}
              </Button>
              <Button size="icon-sm" variant="ghost" onClick={() => p.setTyping(true)} aria-label="Type instead" title="Type instead">
                <Keyboard />
              </Button>
              <div className="flex-1" />
              {p.status !== 'idle' && (
                <Button size="icon-sm" variant="ghost" onClick={p.onInterrupt} aria-label="Skip: stop the interviewer talking" title="Stop the interviewer talking">
                  <SkipForward />
                </Button>
              )}
              <Button size="sm" onClick={p.onSend} disabled={!canSend}>
                <Send /> Send now
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <Textarea
              value={p.draft}
              onChange={(e) => p.setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (canSend) p.onSend();
                }
              }}
              rows={3}
              maxLength={4000}
              placeholder="Type your answer… (Enter sends, Shift+Enter for a new line)"
              aria-label="Your answer"
              className="resize-none text-[15px]"
            />
            <div className="flex items-center gap-2">
              {p.voiceMode && (
                <Button size="sm" variant="ghost" onClick={() => p.setTyping(false)}>
                  <Mic /> Speak instead
                </Button>
              )}
              <div className="flex-1" />
              <Button size="sm" onClick={p.onSend} disabled={!canSend}>
                <Send /> Send
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Coding round: conversation on the left; problem, editor and test runs on the right. */
function CodingLayout({ session, getContext, children }: { session: InterviewSession; getContext: React.RefObject<() => RoomContext>; children: React.ReactNode }) {
  const [track, slug] = [session.track ?? '', session.questionSlug ?? ''];
  const q = useQuestion(track, slug);
  const languages = q.data?.languages?.length ? q.data.languages : (['ts'] as Language[]);
  const [picked, setPicked] = useState<Language>(session.language ?? 'ts');
  const language: Language = languages.includes(picked) ? picked : 'ts';
  // One workspace per language, kept in localStorage (TypeScript keeps the original key).
  const storeKey = (l: Language) => `qbank.interview.code.${session.id}${l === 'ts' ? '' : `.${l}`}`;
  const load = (l: Language): Record<string, string> | null => {
    try {
      return JSON.parse(localStorage.getItem(storeKey(l)) ?? 'null') as Record<string, string> | null;
    } catch {
      return null;
    }
  };
  const [byLang, setByLang] = useState<Partial<Record<Language, Record<string, string>>>>(() => {
    const l = session.language ?? 'ts';
    const saved = load(l);
    return saved ? { [l]: saved } : {};
  });
  const starter = q.data ? starterFor(q.data, language) : null;
  const files = byLang[language] ?? load(language);
  const current = files ?? starter;
  const main = mainFile(language, Object.keys(current ?? {}));
  const [activeChoice, setActive] = useState('src/index.ts');
  const [showProblem, setShowProblem] = useState(true);
  const [runId, setRunId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const sub = useSubmission(runId);
  const done = sub.data && FINAL_STATUSES.has(sub.data.status) ? sub.data : null;

  const setFiles = (next: Record<string, string>) => {
    setByLang((m) => ({ ...m, [language]: next }));
    localStorage.setItem(storeKey(language), JSON.stringify(next));
  };
  const switchLanguage = (l: Language) => {
    setPicked(l);
    rememberLanguage(q.data?.id ?? session.questionId ?? '', l);
    setRunId(null);
  };

  getContext.current = () => ({ files: current, run: done ? summarise(done) : null, language });

  const editorFiles: EditorFile[] = useMemo(
    () => [
      ...Object.entries(current ?? {})
        .sort(([a], [b]) => (a === main ? -1 : b === main ? 1 : a.localeCompare(b)))
        .map(([n, value]) => ({ path: `src/${n}`, value })),
      ...Object.entries(q.data?.testFiles ?? {}).map(([n, value]) => ({ path: `tests/${n}`, value, readOnly: true })),
    ],
    [current, q.data?.testFiles, main],
  );
  const active = editorFiles.some((f) => f.path === activeChoice) ? activeChoice : `src/${main}`;

  const run = async () => {
    if (!q.data || !current) return;
    setStarting(true);
    try {
      const s = await api.post<Submission>('/submissions', { questionId: q.data.id, mode: 'run', files: current, level: null, language });
      setRunId(s.id);
    } catch (e) {
      toast.error("Couldn't run the tests", { description: errorMessage(e) });
    } finally {
      setStarting(false);
    }
  };
  const running = starting || (sub.data && !done);

  return (
    <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(360px,420px)_minmax(0,1fr)]">
      <div className="flex min-h-0 min-w-0 flex-col border-r border-border">{children}</div>
      <div className="flex min-h-0 min-w-0 flex-col">
        <div className={cn('shrink-0 border-b border-border', showProblem && 'max-h-[34vh] overflow-y-auto scroll-thin')}>
          <button type="button" onClick={() => setShowProblem((s) => !s)} className="label sticky top-0 flex w-full items-center gap-2 bg-background px-5 py-2.5 !text-foreground">
            <ChevronDown className={cn('size-4 transition-transform', !showProblem && '-rotate-90')} /> Problem
          </button>
          {showProblem && <div className="px-5 pb-5">{q.data ? <Markdown track={track}>{q.data.readme}</Markdown> : <Skeleton className="h-24" />}</div>}
        </div>
        <div className="flex shrink-0 items-end gap-1 overflow-x-auto border-b border-border px-3 pt-2">
          {editorFiles.map((f) => (
            <button key={f.path} type="button" onClick={() => setActive(f.path)} className={cn('num rounded-t-[3px] border border-b-0 px-3 py-1.5 text-[12.5px]', active === f.path ? 'border-border bg-card' : 'border-transparent text-muted-foreground')}>
              {f.path.replace('src/', '')}
              {f.readOnly && ' · read only'}
            </button>
          ))}
          <LanguagePicker languages={languages} value={language} onChange={switchLanguage} className="mb-1.5 ml-auto" />
        </div>
        <div className="min-h-0 flex-1">
          {current ? (
            <MultiFileEditor
              key={language}
              root={`file:///iv/${session.id}/${language}/`}
              files={editorFiles}
              active={active}
              onChange={(path, value) => {
                if (!path.startsWith('src/')) return;
                setFiles({ ...(current ?? {}), [path.slice(4)]: value });
              }}
            />
          ) : (
            <Skeleton className="m-4 h-64" />
          )}
        </div>
        <div className="flex shrink-0 items-center gap-3 border-t border-border px-4 py-2.5">
          <span className="min-w-0 flex-1 truncate text-[13px]">
            {done ? (
              <span className={done.status === 'passed' ? 'text-brand' : 'text-fail'}>
                {done.status === 'passed' ? 'All tests pass' : done.status === 'failed' ? `${done.passed ?? 0}/${done.total ?? 0} tests pass` : done.error?.split('\n')[0] || done.status}
                <span className="text-muted-foreground"> · the interviewer sees this with your next answer</span>
              </span>
            ) : running ? (
              <span className="text-muted-foreground">Running tests…</span>
            ) : (
              <span className="text-muted-foreground">Your code is shared with the interviewer when you answer.</span>
            )}
          </span>
          <Button size="sm" variant="success" onClick={() => void run()} disabled={!!running || !current}>
            {running ? <Loader2 className="animate-spin" /> : <Play />} Run tests
          </Button>
        </div>
      </div>
    </div>
  );
}

function summarise(s: Submission): string {
  const lines = [`status: ${s.status}, ${s.passed ?? 0}/${s.total ?? 0} tests passed`];
  if (s.error) lines.push(`error: ${s.error.slice(0, 600)}`);
  for (const t of (s.tests ?? []).filter((t) => t.status === 'failed').slice(0, 5)) lines.push(`FAILED ${t.name}: ${(t.error ?? '').slice(0, 300)}`);
  return lines.join('\n');
}

/** System design round: conversation on the left, a notes pad on the right (shared with the interviewer). */
function DesignLayout({ id, getContext, children }: { id: string; getContext: React.RefObject<() => RoomContext>; children: React.ReactNode }) {
  const key = `qbank.interview.notes.${id}`;
  const [notes, setNotes] = useState(() => localStorage.getItem(key) ?? '');
  useEffect(() => {
    localStorage.setItem(key, notes);
  }, [key, notes]);
  getContext.current = () => ({ files: notes.trim() ? { 'notes.md': notes } : null, run: null });
  return (
    <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(360px,460px)_minmax(0,1fr)]">
      <div className="flex min-h-0 min-w-0 flex-col border-r border-border">{children}</div>
      <div className="flex min-h-0 min-w-0 flex-col">
        <div className="label flex shrink-0 items-center justify-between border-b border-border px-5 py-2.5 !text-foreground">
          Notes pad <span className="normal-case tracking-normal text-muted-foreground">shared with the interviewer when you answer</span>
        </div>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          spellCheck={false}
          placeholder={'Requirements\n- …\n\nEstimates\n- …\n\nAPI\n- …\n\nComponents\n- client → LB → app servers → cache → DB'}
          className="ruled min-h-0 flex-1 resize-none bg-transparent px-6 py-[6px] font-mono text-[14px] leading-[32px] outline-none"
          aria-label="Notes pad"
        />
      </div>
    </div>
  );
}

/** Custom round: conversation on the left; the role and resume summary (and a notes pad) on the right. */
function BriefLayout({ session, getContext, children }: { session: InterviewSession; getContext: React.RefObject<() => RoomContext>; children: React.ReactNode }) {
  const b = session.brief;
  const key = `qbank.interview.notes.${session.id}`;
  const [notes, setNotes] = useState(() => localStorage.getItem(key) ?? '');
  useEffect(() => {
    localStorage.setItem(key, notes);
  }, [key, notes]);
  getContext.current = () => ({ files: notes.trim() ? { 'notes.md': notes } : null, run: null });
  return (
    <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(360px,1fr)_minmax(0,420px)]">
      <div className="flex min-h-0 min-w-0 flex-col border-r border-border">{children}</div>
      <aside className="min-h-0 min-w-0 space-y-6 overflow-y-auto px-5 py-5 scroll-thin">
        {b?.jd && (
          <section>
            <h2 className="label mb-2 !text-foreground">The role</h2>
            <p className="font-medium">
              {b.jd.title}
              {b.jd.company && <span className="text-muted-foreground"> · {b.jd.company}</span>}
            </p>
            {b.jd.mustHave.length > 0 && (
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[13.5px] text-ink-2">
                {b.jd.mustHave.slice(0, 6).map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            )}
          </section>
        )}
        {b && (
          <section>
            <h2 className="label mb-2 !text-foreground">Your resume</h2>
            <p className="text-[14px]">{b.resume.headline}</p>
            <ul className="mt-2 space-y-1 text-[13.5px] text-ink-2">
              {b.resume.experience.slice(0, 4).map((e, i) => (
                <li key={i}>
                  {e.title} · {e.company} <span className="num text-[12px] text-muted-foreground">{e.period}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {b?.match && b.match.gaps.length > 0 && (
          <section>
            <h2 className="label mb-2 !text-foreground">Likely to come up</h2>
            <ul className="space-y-1 text-[13.5px] text-ink-2">
              {b.match.gaps.slice(0, 5).map((g) => (
                <li key={g} className="flex gap-2">
                  <span className="text-fail">–</span>
                  {g}
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h2 className="label mb-2 !text-foreground">Notes <span className="normal-case tracking-normal text-muted-foreground">shared with the interviewer when you answer</span></h2>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={8}
            spellCheck={false}
            className="ruled w-full resize-y rounded-[3px] border border-border bg-transparent px-3 py-[6px] font-mono text-[13px] leading-[32px] outline-none focus:border-foreground"
            aria-label="Notes"
          />
        </section>
      </aside>
    </div>
  );
}
