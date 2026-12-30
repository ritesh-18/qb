import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { INTERVIEW_KINDS, INTERVIEW_VOICES, type InterviewKind, type InterviewSettings } from '@qbank/shared';
import { Button, Card, ConfirmDialog, ErrorState, Input, Select, Skeleton, Switch, Textarea } from '@/components/ui';
import { errorMessage, HttpError } from '@/lib/api';
import { KIND_LABEL, useInterviewSettings, useInterviewStats, useSaveInterviewSettings, useSpeechHealth } from '@/lib/interview';
import { cn } from '@/lib/utils';

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-dashed border-border py-6 md:grid-cols-[220px_1fr]">
      <div>
        <h3 className="label !text-foreground">{title}</h3>
        {hint && <p className="mt-1.5 text-[13px] text-muted-foreground">{hint}</p>}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="label">{label}</span>
      {children}
      {error ? <span className="block text-[12.5px] text-fail">{error}</span> : hint && <span className="block text-[12.5px] text-muted-foreground">{hint}</span>}
    </label>
  );
}

function Num({ value, onChange, min, max, step = 1 }: { value: number; onChange: (n: number) => void; min: number; max: number; step?: number }) {
  return <Input type="number" inputMode="numeric" value={Number.isFinite(value) ? value : ''} min={min} max={max} step={step} onChange={(e) => onChange(e.target.valueAsNumber)} className="num w-36" />;
}

/** Admin → Interview: everything about mock interviews, saved in the database and applied without a restart. */
export function InterviewTab() {
  const q = useInterviewSettings();
  const stats = useInterviewStats();
  const health = useSpeechHealth();
  const save = useSaveInterviewSettings();
  const [form, setForm] = useState<InterviewSettings | null>(null);
  const [durationsText, setDurationsText] = useState('');
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (q.data && !form) {
      setForm(q.data.value);
      setDurationsText(q.data.value.durations.join(', '));
    }
  }, [q.data, form]);

  if (q.isPending || !form) return q.isError ? <ErrorState error={q.error} title="Couldn't load interview settings" onRetry={() => q.refetch()} /> : <Skeleton className="h-96" />;

  const set = <K extends keyof InterviewSettings>(k: K, v: InterviewSettings[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const dirty = JSON.stringify(form) !== JSON.stringify(q.data!.value);
  const defaults = q.data!.defaults;

  const submit = () => {
    setIssues({});
    save.mutate(form, {
      onSuccess: (p) => {
        setForm(p.value);
        setDurationsText(p.value.durations.join(', '));
        toast.success('Interview settings saved', { description: 'They apply to new interviews and the next reply in running ones.' });
      },
      onError: (e) => {
        if (e instanceof HttpError && e.issues?.length) setIssues(Object.fromEntries(e.issues.map((i) => [i.path.split('.')[0]!, i.message])));
        toast.error("Couldn't save", { description: errorMessage(e) });
      },
    });
  };

  const byKind = (k: InterviewKind) => (stats.data?.last7d ?? []).filter((r) => r.kind === k).reduce((a, r) => a + r.n, 0);
  const completed = (stats.data?.last7d ?? []).filter((r) => r.status === 'completed').reduce((a, r) => a + r.n, 0);

  return (
    <div>
      <div className="mb-2 grid gap-3 sm:grid-cols-4">
        {[
          ['Last 7 days', String((stats.data?.last7d ?? []).reduce((a, r) => a + r.n, 0))],
          ['Scored', String(completed)],
          ['Provider', stats.data?.provider ?? 'off'],
          ['Default model', stats.data?.defaultModel ?? '—'],
        ].map(([k, v]) => (
          <Card key={k} className="p-4">
            <div className="label">{k}</div>
            <div className="num mt-1 truncate text-lg" title={v}>
              {v}
            </div>
          </Card>
        ))}
      </div>
      <p className="mb-4 text-[13px] text-muted-foreground">
        By type, last 7 days: {INTERVIEW_KINDS.map((k) => `${KIND_LABEL[k]} ${byKind(k)}`).join(' · ')}
      </p>

      <Section title="General" hint="Turn interviews on or off and choose what's offered.">
        <div className="flex items-center gap-3">
          <Switch checked={form.enabled} onCheckedChange={(v) => set('enabled', v)} aria-label="Mock interviews enabled" />
          <span className="text-[15px]">{form.enabled ? 'Mock interviews are on' : 'Mock interviews are off'}</span>
        </div>
        <Field label="Interview types" error={issues.kinds}>
          <div className="flex flex-wrap gap-2">
            {INTERVIEW_KINDS.map((k) => {
              const on = form.kinds.includes(k);
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set('kinds', on ? form.kinds.filter((x) => x !== k) : [...form.kinds, k])}
                  className={cn('h-9 rounded-[3px] border px-3 text-sm', on ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:border-foreground/50')}
                >
                  {KIND_LABEL[k]}
                </button>
              );
            })}
          </div>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Lengths offered (minutes)" hint="Comma-separated, e.g. 15, 30, 45" error={issues.durations}>
            <Input
              value={durationsText}
              onChange={(e) => {
                setDurationsText(e.target.value);
                const list = [...new Set(e.target.value.split(/[,\s]+/).map(Number).filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b);
                set('durations', list);
              }}
              className="num"
            />
          </Field>
          <Field label="Default length" error={issues.defaultDuration}>
            <Select value={String(form.defaultDuration)} onChange={(e) => set('defaultDuration', Number(e.target.value))}>
              {(form.durations.includes(form.defaultDuration) ? form.durations : [form.defaultDuration, ...form.durations]).map((d) => (
                <option key={d} value={d}>
                  {d} min
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Section>

      <Section title="Limits" hint="Per person. Protects your model bill and keeps sessions focused.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Interviews per day" hint={`Default ${defaults.dailyLimit}`} error={issues.dailyLimit}>
            <Num value={form.dailyLimit} onChange={(n) => set('dailyLimit', n)} min={1} max={100} />
          </Field>
          <Field label="Replies per interview" hint={`Default ${defaults.maxTurns}`} error={issues.maxTurns}>
            <Num value={form.maxTurns} onChange={(n) => set('maxTurns', n)} min={10} max={300} />
          </Field>
          <Field label="Messages per minute" hint={`Default ${defaults.perMinute}`} error={issues.perMinute}>
            <Num value={form.perMinute} onChange={(n) => set('perMinute', n)} min={1} max={120} />
          </Field>
        </div>
      </Section>

      <Section title="Interviewer model" hint="Which model plays the interviewer and writes the scorecard.">
        <Field label="Model id" hint={`Empty uses the provider's default: ${stats.data?.defaultModel ?? 'not configured'}. For Bedrock, e.g. us.moonshotai.kimi-k3.1.`} error={issues.model}>
          <Input value={form.model} onChange={(e) => set('model', e.target.value)} placeholder={stats.data?.defaultModel ?? ''} className="num" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Reply budget (tokens)" hint="Includes the model's reasoning. Too low and replies get cut off." error={issues.replyTokens}>
            <Num value={form.replyTokens} onChange={(n) => set('replyTokens', n)} min={200} max={32000} step={100} />
          </Field>
          <Field label="Scorecard budget (tokens)" error={issues.reportTokens}>
            <Num value={form.reportTokens} onChange={(n) => set('reportTokens', n)} min={1000} max={64000} step={500} />
          </Field>
        </div>
      </Section>

      <Section title="Voice" hint="Speech runs on the server: our Kokoro (fp32) + Whisper server, with Amazon Polly + Transcribe as the fallback.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Card className="p-4">
            <div className="label">Our speech server</div>
            {health.isPending ? (
              <Skeleton className="mt-2 h-5 w-40" />
            ) : !health.data?.local.configured ? (
              <p className="mt-1 text-[14px] text-muted-foreground">Not configured (set SPEECH_URL)</p>
            ) : health.data.local.ok ? (
              <p className="mt-1 text-[14px]">
                <span className="text-brand">● Up</span> · {health.data.local.tts} · {health.data.local.stt} · {health.data.local.ms} ms
              </p>
            ) : (
              <p className="mt-1 text-[14px] text-fail">● Down{health.data.local.error ? ` · ${health.data.local.error}` : ''}</p>
            )}
            {health.data?.localSkippedUntil && <p className="mt-1 text-[12.5px] text-muted-foreground">Recently failed, so AWS is used until {new Date(health.data.localSkippedUntil).toLocaleTimeString()}.</p>}
          </Card>
          <Card className="p-4">
            <div className="label">AWS fallback</div>
            <p className="mt-1 text-[14px]">
              {health.data?.aws.configured ? <span className="text-brand">● Credentials found</span> : <span className="text-muted-foreground">● No AWS credentials</span>} · Polly + Transcribe · {health.data?.aws.region ?? '…'}
            </p>
          </Card>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Speech provider" error={issues.speechProvider}>
            <Select value={form.speechProvider} onChange={(e) => set('speechProvider', e.target.value as InterviewSettings['speechProvider'])}>
              <option value="auto">Auto: our server, then AWS</option>
              <option value="local">Our server only</option>
              <option value="aws">AWS only (Polly + Transcribe)</option>
            </Select>
          </Field>
          <Field label="Fall back after (ms)" hint="How long to wait for our server." error={issues.speechTimeoutMs}>
            <Num value={form.speechTimeoutMs} onChange={(n) => set('speechTimeoutMs', n)} min={1000} max={30000} step={500} />
          </Field>
          <Field label="Polly voice quality" error={issues.pollyEngine}>
            <Select value={form.pollyEngine} onChange={(e) => set('pollyEngine', e.target.value as InterviewSettings['pollyEngine'])}>
              <option value="neural">Neural</option>
              <option value="generative">Generative (most natural)</option>
            </Select>
          </Field>
        </div>
        <div className="flex items-center gap-3">
          <Switch checked={form.voiceEnabled} onCheckedChange={(v) => set('voiceEnabled', v)} aria-label="Voice interviews enabled" />
          <span className="text-[15px]">{form.voiceEnabled ? 'Voice answers allowed' : 'Typing only'}</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Default voice" error={issues.defaultVoice}>
            <Select value={form.defaultVoice} onChange={(e) => set('defaultVoice', e.target.value as InterviewSettings['defaultVoice'])}>
              {INTERVIEW_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={`Speaking speed · ${form.speechRate.toFixed(2)}×`} error={issues.speechRate}>
            <input type="range" min={0.7} max={1.4} step={0.05} value={form.speechRate} onChange={(e) => set('speechRate', Number(e.target.value))} className="h-9 w-full accent-[var(--color-brand)]" />
          </Field>
          <Field label="Pause that sends an answer (ms)" hint="Longer gives slow speakers more room." error={issues.autoSendMs}>
            <Num value={form.autoSendMs} onChange={(n) => set('autoSendMs', n)} min={800} max={10000} step={100} />
          </Field>
        </div>
      </Section>

      <Section title="Interviewers" hint="Names the interviewer uses to introduce itself.">
        <div className="grid gap-4 sm:grid-cols-3">
          {INTERVIEW_KINDS.map((k) => (
            <Field key={k} label={KIND_LABEL[k]} error={issues.interviewerNames}>
              <Input value={form.interviewerNames[k]} maxLength={30} onChange={(e) => set('interviewerNames', { ...form.interviewerNames, [k]: e.target.value })} />
            </Field>
          ))}
        </div>
        <Field label="Extra instructions" hint="Added to every interviewer prompt, e.g. 'Interview like a FAANG L5 loop' or 'Focus on Go and distributed systems'. Max 2,000 characters." error={issues.extraInstructions}>
          <Textarea value={form.extraInstructions} onChange={(e) => set('extraInstructions', e.target.value)} rows={4} maxLength={2000} />
        </Field>
      </Section>

      <div className="sticky bottom-0 -mx-1 flex items-center gap-3 border-t border-foreground bg-background/95 px-1 py-4 backdrop-blur">
        <Button onClick={submit} disabled={!dirty || save.isPending}>
          {save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Save settings
        </Button>
        <Button
          variant="ghost"
          disabled={!dirty}
          onClick={() => {
            setForm(q.data!.value);
            setDurationsText(q.data!.value.durations.join(', '));
            setIssues({});
          }}
        >
          Discard changes
        </Button>
        <div className="flex-1" />
        <Button variant="outline" onClick={() => setConfirmReset(true)}>
          <RotateCcw /> Reset to defaults
        </Button>
      </div>

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset interview settings?"
        description="Every interview setting goes back to its default (from the server's .env)."
        confirmLabel="Reset"
        destructive
        loading={save.isPending}
        onConfirm={() =>
          save.mutate('reset', {
            onSuccess: (p) => {
              setForm(p.value);
              setDurationsText(p.value.durations.join(', '));
              setConfirmReset(false);
              toast.success('Settings reset to defaults');
            },
          })
        }
      />
    </div>
  );
}
