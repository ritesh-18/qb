import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ClipboardPaste, FileText, Loader2, ShieldCheck, Trash2, Upload } from 'lucide-react';
import type { CandidateDoc, CandidateDocKind, JobProfile, ResumeProfile } from '@qbank/shared';
import { Button, Select, Skeleton, Textarea } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useAddDoc, useDeleteDoc, useDocMatch, useDocs } from '@/lib/interview';
import { cn } from '@/lib/utils';

function Chips({ items, tone = 'plain', max = 14 }: { items: string[]; tone?: 'plain' | 'good' | 'gap'; max?: number }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.slice(0, max).map((s) => (
        <span
          key={s}
          className={cn(
            'rounded-[2px] border px-1.5 py-0.5 text-[12px] leading-snug',
            tone === 'good' && 'border-brand/40 bg-brand/10 text-brand',
            tone === 'gap' && 'border-fail/40 bg-fail/5 text-fail',
            tone === 'plain' && 'border-border text-ink-2',
          )}
        >
          {s}
        </span>
      ))}
      {items.length > max && <span className="label self-center">+{items.length - max}</span>}
    </div>
  );
}

function ResumePreview({ r }: { r: ResumeProfile }) {
  return (
    <div className="space-y-3 text-[14px]">
      <p className="font-medium">
        {r.headline || 'Resume'}
        {r.yearsExperience != null && <span className="num ml-2 text-[12px] text-muted-foreground">{r.yearsExperience} yrs</span>}
      </p>
      <Chips items={r.skills} />
      {r.experience.length > 0 && (
        <ul className="space-y-1">
          {r.experience.slice(0, 4).map((e, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span>
                {e.title} <span className="text-muted-foreground">· {e.company}</span>
              </span>
              <span className="num shrink-0 text-[12px] text-muted-foreground">{e.period}</span>
            </li>
          ))}
        </ul>
      )}
      {r.projects.length > 0 && <p className="text-[13px] text-ink-2"><span className="label mr-2">Projects</span>{r.projects.map((p) => p.name).join(' · ')}</p>}
    </div>
  );
}

function JdPreview({ j }: { j: JobProfile }) {
  return (
    <div className="space-y-3 text-[14px]">
      <p className="font-medium">
        {j.title || 'Role'}
        {j.company && <span className="text-muted-foreground"> · {j.company}</span>}
        {j.seniority && <span className="label ml-2">{j.seniority}</span>}
      </p>
      {j.mustHave.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-5 text-[13.5px] text-ink-2">
          {j.mustHave.slice(0, 6).map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      <Chips items={j.techStack} />
    </div>
  );
}

/** Pick a saved document, upload a file, or paste text. Parsing happens on the server. */
function DocSlot({ kind, docs, value, onChange, optional }: { kind: CandidateDocKind; docs: CandidateDoc[]; value: string; onChange: (id: string) => void; optional?: boolean }) {
  const add = useAddDoc();
  const del = useDeleteDoc();
  const file = useRef<HTMLInputElement>(null);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');
  const label = kind === 'resume' ? 'Resume' : 'Job description';
  const mine = docs.filter((d) => d.kind === kind);
  const selected = mine.find((d) => d.id === value) ?? null;

  const done = (d: CandidateDoc) => {
    onChange(d.id);
    setPasting(false);
    setText('');
    toast.success(`${label} parsed`, { description: d.redactions ? `${d.redactions} contact detail${d.redactions === 1 ? '' : 's'} removed before parsing.` : undefined });
  };
  const fail = (e: unknown) => toast.error(`Couldn't read that ${label.toLowerCase()}`, { description: errorMessage(e) });

  return (
    <div className="space-y-3 rounded-[3px] border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="label !text-foreground">
          {label}
          {optional && <span className="ml-1.5 normal-case tracking-normal text-muted-foreground">(optional)</span>}
        </span>
        <div className="flex gap-1.5">
          <input
            ref={file}
            type="file"
            accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              if (f.size > 5 * 1024 * 1024) return toast.error('Files up to 5 MB.');
              add.mutate({ kind, file: f }, { onSuccess: done, onError: fail });
            }}
          />
          <Button size="sm" variant="outline" onClick={() => file.current?.click()} disabled={add.isPending}>
            {add.isPending ? <Loader2 className="animate-spin" /> : <Upload />} Upload
          </Button>
          <Button size="sm" variant={pasting ? 'secondary' : 'ghost'} onClick={() => setPasting((p) => !p)} disabled={add.isPending}>
            <ClipboardPaste /> Paste
          </Button>
        </div>
      </div>

      {mine.length > 0 && (
        <div className="flex gap-2">
          <Select value={value} onChange={(e) => onChange(e.target.value)} className="flex-1">
            <option value="">{optional ? 'None' : `Choose a saved ${label.toLowerCase()}`}</option>
            {mine.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} · {new Date(d.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
              </option>
            ))}
          </Select>
          {selected && (
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Delete this ${label.toLowerCase()}`}
              onClick={() => del.mutate(selected.id, { onSuccess: () => onChange('') })}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      )}

      {pasting && (
        <div className="space-y-2">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={7} maxLength={60_000} placeholder={kind === 'jd' ? 'Paste the job description…' : 'Paste your resume text…'} className="text-[13.5px]" />
          <div className="flex justify-end">
            <Button size="sm" onClick={() => add.mutate({ kind, name: kind === 'jd' ? text.split('\n')[0]!.slice(0, 80) || 'Job description' : 'Pasted resume', text }, { onSuccess: done, onError: fail })} disabled={add.isPending || text.trim().length < 80}>
              {add.isPending ? <Loader2 className="animate-spin" /> : <FileText />} Parse
            </Button>
          </div>
        </div>
      )}

      {add.isPending && (
        <div className="space-y-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <p className="label">Reading and parsing…</p>
        </div>
      )}
      {selected && !add.isPending && (kind === 'resume' ? <ResumePreview r={selected.parsed as ResumeProfile} /> : <JdPreview j={selected.parsed as JobProfile} />)}
      {!selected && !add.isPending && !pasting && (
        <p className="text-[13px] text-muted-foreground">
          {kind === 'resume' ? 'PDF, DOCX or text, up to 5 MB. The interviewer asks about your real projects.' : 'Add the role you’re applying for, and the interviewer will probe the requirements you haven’t shown yet.'}
        </p>
      )}
    </div>
  );
}

/** Resume (required) + job description (optional) for a custom interview, with how they match. */
export function DocsPicker({ resumeId, jdId, onChange }: { resumeId: string; jdId: string; onChange: (v: { resumeId: string; jdId: string }) => void }) {
  const docs = useDocs();
  const match = useDocMatch(resumeId || null, jdId || null);
  // Pick the most recent resume by default.
  useEffect(() => {
    if (!resumeId && docs.data) {
      const r = docs.data.find((d) => d.kind === 'resume');
      if (r) onChange({ resumeId: r.id, jdId });
    }
  }, [docs.data, resumeId, jdId, onChange]);

  if (docs.isPending) return <Skeleton className="h-40" />;
  const list = docs.data ?? [];
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <DocSlot kind="resume" docs={list} value={resumeId} onChange={(id) => onChange({ resumeId: id, jdId })} />
        <DocSlot kind="jd" docs={list} value={jdId} onChange={(id) => onChange({ resumeId, jdId: id })} optional />
      </div>
      {match.data && (
        <div className="grid gap-4 rounded-[3px] border border-dashed border-border p-4 md:grid-cols-3">
          <div className="space-y-2">
            <div className="label">You show</div>
            {match.data.matched.length ? <Chips items={match.data.matched} tone="good" /> : <p className="text-[13px] text-muted-foreground">Nothing matched directly.</p>}
          </div>
          <div className="space-y-2">
            <div className="label">Not on your resume yet</div>
            {match.data.gaps.length ? <Chips items={match.data.gaps} tone="gap" max={6} /> : <p className="text-[13px] text-brand">Every must-have is covered.</p>}
          </div>
          <div className="space-y-2">
            <div className="label">The interviewer will cover</div>
            <ol className="space-y-1 text-[13px] text-ink-2">
              {match.data.focusAreas.map((f, i) => (
                <li key={f}>
                  <span className="num mr-1.5 text-muted-foreground">{i + 1}.</span>
                  {f}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
      <p className="flex items-start gap-2 text-[12.5px] text-muted-foreground">
        <ShieldCheck className="mt-px size-4 shrink-0 text-brand" /> Emails, phone numbers and links are removed before anything is saved or sent to the AI. Only you can see your documents.
      </p>
    </div>
  );
}
