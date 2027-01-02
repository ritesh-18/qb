import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Code2, FileUser, Loader2, MessageSquareText, Mic, Network, Trash2, type LucideIcon } from 'lucide-react';
import { INTERVIEW_TRACKS, INTERVIEW_VOICES, type InterviewKind, type Track } from '@qbank/shared';
import { PageContainer, PageHeader } from '@/components/PageHeader';
import { Button, Card, EmptyState, ErrorState, Select, Skeleton } from '@/components/ui';
import { VoiceSetup } from '@/components/interview/VoiceSetup';
import { DocsPicker } from '@/components/interview/DocsPicker';
import { errorMessage } from '@/lib/api';
import { isPositive, KIND_LABEL, useDeleteInterview, useInterviewConfig, useInterviews, useStartInterview, VERDICT_LABEL } from '@/lib/interview';
import { useQuestions } from '@/lib/queries';
import { useAuth } from '@/lib/auth';
import { lastLanguage } from '@/lib/languages';
import { cn } from '@/lib/utils';

const KINDS: { kind: InterviewKind; icon: LucideIcon; blurb: string; what: string }[] = [
  { kind: 'coding', icon: Code2, blurb: 'Solve a problem out loud, with an editor and real tests.', what: 'Clarify · approach · code · complexity · follow-up' },
  { kind: 'system_design', icon: Network, blurb: 'Design a system end to end and defend the trade-offs.', what: 'Scope · estimates · API · architecture · deep dive' },
  { kind: 'behavioral', icon: MessageSquareText, blurb: 'Tell stories that show ownership and impact.', what: 'Two or three STAR questions with follow-ups' },
  { kind: 'custom', icon: FileUser, blurb: 'Upload your resume (and a job description): questions about your own work and the role.', what: 'Your projects · gaps vs the JD · role scenarios' },
];

const TRACK_LABEL: Partial<Record<Track, string>> = { dsa: 'DSA', sde: 'Backend / LLD', ai: 'AI engineering', hld: 'System design', behavioral: 'Behavioural' };
const PREF_KEY = 'qbank.interview.prefs';

export default function InterviewLobbyPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const cfg = useInterviewConfig();
  const list = useInterviews();
  const start = useStartInterview();
  const { user } = useAuth();
  const del = useDeleteInterview();

  const saved = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}') as Partial<{ voice: boolean; voiceId: string; track: Track; duration: number }>;
    } catch {
      return {};
    }
  }, []);
  const [kind, setKind] = useState<InterviewKind>((params.get('kind') as InterviewKind) || 'coding');
  const [track, setTrack] = useState<Track>(saved.track ?? 'dsa');
  const [questionId, setQuestionId] = useState<string>('');
  const [duration, setDuration] = useState<number | null>(saved.duration ?? null);
  const [useVoiceMode, setUseVoice] = useState<boolean>(saved.voice ?? true);
  const [voiceId, setVoiceId] = useState<string>(saved.voiceId ?? '');
  const [docs, setDocs] = useState({ resumeId: '', jdId: '' });
  const onDocs = useCallback((v: { resumeId: string; jdId: string }) => setDocs(v), []);

  const c = cfg.data;
  const kinds = KINDS.filter((k) => !c || c.kinds.includes(k.kind));
  useEffect(() => {
    if (c && !c.kinds.includes(kind) && c.kinds[0]) setKind(c.kinds[0]);
  }, [c, kind]);
  const minutes = duration && c?.durations.includes(duration) ? duration : (c?.defaultDuration ?? 30);
  const voiceOn = useVoiceMode && (c?.voiceEnabled ?? true);
  const voicePick = voiceId || c?.defaultVoice || 'af_heart';

  const questionTrack: Track = kind === 'coding' ? track : ((INTERVIEW_TRACKS[kind][0] as Track | undefined) ?? 'behavioral');
  const questions = useQuestions({ track: questionTrack, limit: 500 }, kind !== 'custom');
  const pickable = (questions.data ?? []).filter((q) => (kind === 'coding' ? q.kind === 'code' : q.kind === 'reading'));

  const begin = () => {
    localStorage.setItem(PREF_KEY, JSON.stringify({ voice: useVoiceMode, voiceId: voicePick, track, duration: minutes }));
    start.mutate(
      {
        kind,
        track: kind === 'coding' ? track : null,
        questionId: kind === 'custom' ? null : questionId || null,
        durationMin: minutes,
        voice: voiceOn,
        resumeId: kind === 'custom' ? docs.resumeId || null : null,
        jdId: kind === 'custom' ? docs.jdId || null : null,
        // Coding rounds start in the last language used; the room falls back to TypeScript if the question lacks it.
        language: lastLanguage(user?.preferredLanguage),
      },
      {
        onSuccess: (s) => nav(`/interview/${s.id}`, { state: { voiceId: voicePick } }),
        onError: (e) => toast.error("Couldn't start the interview", { description: errorMessage(e) }),
      },
    );
  };

  if (cfg.isError) return <PageContainer><ErrorState error={cfg.error} title="Couldn't load mock interviews" onRetry={() => cfg.refetch()} /></PageContainer>;

  return (
    <PageContainer>
      <PageHeader
        title="Mock interview"
        description="A live interview with an AI interviewer that listens, follows up and scores you at the end. Speak, or type if you prefer."
        actions={c && <span className="label">{Math.max(0, c.dailyLimit - c.usedToday)} of {c.dailyLimit} left today</span>}
      />

      {c && !c.enabled && (
        <Card className="mb-8 border-fail/40 p-5 text-[15px]">
          {c.aiConfigured ? 'Mock interviews are switched off. An admin can turn them on in Admin → Interview.' : 'The AI interviewer is not configured. Set AI_PROVIDER in the API .env.'}
        </Card>
      )}

      {/* 01 · type */}
      <section>
        <h2 className="label mb-3">01 · Type of round</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cfg.isPending
            ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-40" />)
            : kinds.map(({ kind: k, icon: Icon, blurb, what }) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setKind(k);
                    setQuestionId('');
                  }}
                  aria-pressed={kind === k}
                  className={cn(
                    'group flex flex-col items-start rounded-[3px] border p-5 text-left transition-colors',
                    kind === k ? 'border-foreground bg-card shadow-[3px_3px_0_0_var(--color-foreground)]' : 'border-border hover:border-foreground/50 hover:bg-card/60',
                  )}
                >
                  <span className="flex w-full items-center justify-between">
                    <Icon className={cn('size-5', kind === k ? 'text-brand' : 'text-muted-foreground')} />
                    <span className="label">{c?.interviewerNames[k]}</span>
                  </span>
                  <span className="display mt-4 text-[1.45rem]">{KIND_LABEL[k]}</span>
                  <span className="mt-1.5 text-[14px] text-ink-2">{blurb}</span>
                  <span className="label mt-4 normal-case tracking-normal">{what}</span>
                </button>
              ))}
        </div>
      </section>

      {/* 02 · setup */}
      <section className="mt-10 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <h2 className="label">02 · Set up</h2>
          {kind === 'custom' ? (
            <DocsPicker resumeId={docs.resumeId} jdId={docs.jdId} onChange={onDocs} />
          ) : (
          <div className="grid gap-5 sm:grid-cols-2">
            {kind === 'coding' && (
              <label className="space-y-1.5">
                <span className="label">Track</span>
                <Select
                  value={track}
                  onChange={(e) => {
                    setTrack(e.target.value as Track);
                    setQuestionId('');
                  }}
                >
                  {INTERVIEW_TRACKS.coding.map((t) => (
                    <option key={t} value={t}>
                      {TRACK_LABEL[t] ?? t}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            <label className={cn('space-y-1.5', kind !== 'coding' && 'sm:col-span-2')}>
              <span className="label">Question</span>
              <Select value={questionId} onChange={(e) => setQuestionId(e.target.value)} disabled={questions.isPending}>
                <option value="">Surprise me (random)</option>
                {pickable.map((q) => (
                  <option key={q.id} value={q.id}>
                    {String(q.number).padStart(3, '0')} · {q.title}
                  </option>
                ))}
              </Select>
            </label>
          </div>
          )}

          <div className="space-y-1.5">
            <span className="label">Length</span>
            <div className="flex flex-wrap gap-2">
              {(c?.durations ?? [15, 30, 45]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDuration(d)}
                  aria-pressed={minutes === d}
                  className={cn('num h-9 min-w-16 rounded-[3px] border px-3 text-sm', minutes === d ? 'border-foreground bg-foreground text-background' : 'border-border hover:border-foreground/50')}
                >
                  {d} min
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="label">Answer by</span>
            <div className="flex flex-wrap gap-2">
              {[
                { v: true, label: 'Voice', icon: Mic, off: !(c?.voiceEnabled ?? true) },
                { v: false, label: 'Typing', icon: MessageSquareText, off: false },
              ].map((o) => (
                <button
                  key={o.label}
                  type="button"
                  disabled={o.off}
                  onClick={() => setUseVoice(o.v)}
                  aria-pressed={voiceOn === o.v}
                  className={cn('flex h-9 items-center gap-2 rounded-[3px] border px-3 text-sm disabled:opacity-40', voiceOn === o.v ? 'border-foreground bg-foreground text-background' : 'border-border hover:border-foreground/50')}
                >
                  <o.icon className="size-4" /> {o.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <aside className="space-y-4">
          {voiceOn && (
            <>
              <label className="block space-y-1.5">
                <span className="label">Interviewer voice</span>
                <Select value={voicePick} onChange={(e) => setVoiceId(e.target.value)}>
                  {INTERVIEW_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </Select>
              </label>
              <VoiceSetup voiceId={voicePick} rate={c?.speechRate ?? 1} />
            </>
          )}
          <Button size="xl" className="w-full" onClick={begin} disabled={!c?.enabled || start.isPending || (c && c.usedToday >= c.dailyLimit) || (kind === 'custom' && !docs.resumeId)}>
            {start.isPending ? <Loader2 className="animate-spin" /> : <Mic />} Start {minutes}-minute {kind === 'custom' ? 'resume' : KIND_LABEL[kind].toLowerCase()} interview
          </Button>
          <p className="text-center text-[12.5px] text-muted-foreground">
            The interviewer is {c?.model ?? 'the configured model'}. You can end any time; the scorecard needs at least two answers.
          </p>
        </aside>
      </section>

      {/* history */}
      <section className="mt-14">
        <h2 className="label mb-3">Past interviews</h2>
        {list.isPending ? (
          <Skeleton className="h-24" />
        ) : !list.data?.length ? (
          <EmptyState icon={Mic} title="No interviews yet" description="Your scorecards will collect here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="label border-b border-foreground text-left">
                  <th className="py-3 pr-4 font-medium">Date</th>
                  <th className="px-2 py-3 font-medium">Round</th>
                  <th className="px-2 py-3 font-medium">Question</th>
                  <th className="px-2 py-3 text-right font-medium">Length</th>
                  <th className="px-2 py-3 text-right font-medium">Result</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-dashed divide-border">
                {list.data.map((iv) => (
                  <tr key={iv.id} className="transition-colors hover:bg-accent/50">
                    <td className="num py-3 pr-4 text-muted-foreground">{new Date(iv.startedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</td>
                    <td className="px-2 py-3">{KIND_LABEL[iv.kind]}</td>
                    <td className="px-2 py-3">
                      <Link to={`/interview/${iv.id}`} className="font-medium hover:underline">
                        {iv.questionTitle}
                      </Link>
                    </td>
                    <td className="num px-2 py-3 text-right text-muted-foreground">{iv.durationMin}m</td>
                    <td className="px-2 py-3 text-right">
                      {iv.verdict ? (
                        <span className={cn('stamp inline-block text-[10px]', isPositive(iv.verdict) ? 'text-brand' : 'text-fail')}>{VERDICT_LABEL[iv.verdict]}</span>
                      ) : iv.status === 'active' ? (
                        <Link to={`/interview/${iv.id}`} className="label !text-brand hover:underline">
                          Resume
                        </Link>
                      ) : (
                        <span className="label">Not scored</span>
                      )}
                    </td>
                    <td className="py-3 pl-2 text-right">
                      <button type="button" aria-label="Delete interview" onClick={() => del.mutate(iv.id)} className="text-muted-foreground hover:text-fail">
                        <Trash2 className="size-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </PageContainer>
  );
}
