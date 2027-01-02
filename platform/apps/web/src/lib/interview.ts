import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CandidateDoc,
  CandidateDocKind,
  CreateDocInput,
  DocMatch,
  InterviewKind,
  InterviewSession,
  InterviewSettings,
  InterviewStreamEvent,
  InterviewSummary,
  InterviewTurnInput,
  Language,
  InterviewVerdict,
  SpeechHealth,
  StartInterviewInput,
} from '@qbank/shared';
import { api, API_BASE, HttpError } from './api';

export interface InterviewConfig {
  enabled: boolean;
  aiConfigured: boolean;
  model: string | null;
  kinds: InterviewKind[];
  durations: number[];
  defaultDuration: number;
  dailyLimit: number;
  usedToday: number;
  voiceEnabled: boolean;
  defaultVoice: string;
  speechRate: number;
  autoSendMs: number;
  interviewerNames: Record<InterviewKind, string>;
}

export const ivKeys = {
  config: ['interviews', 'config'] as const,
  list: ['interviews', 'list'] as const,
  one: (id: string) => ['interviews', 'one', id] as const,
  settings: ['interviews', 'settings'] as const,
  stats: ['interviews', 'stats'] as const,
};

export const KIND_LABEL: Record<InterviewKind, string> = { coding: 'Coding', system_design: 'System design', behavioral: 'Behavioural', custom: 'Resume + JD' };

export const VERDICT_LABEL: Record<InterviewVerdict, string> = {
  strong_hire: 'Strong hire',
  hire: 'Hire',
  lean_hire: 'Lean hire',
  lean_no: 'Lean no',
  no_hire: 'No hire',
};
export const isPositive = (v: InterviewVerdict) => v === 'strong_hire' || v === 'hire' || v === 'lean_hire';

export function useInterviewConfig() {
  return useQuery({ queryKey: ivKeys.config, queryFn: () => api.get<InterviewConfig>('/interviews/config'), staleTime: 30_000 });
}

export function useInterviews() {
  return useQuery({ queryKey: ivKeys.list, queryFn: () => api.get<InterviewSummary[]>('/interviews') });
}

export function useInterview(id: string) {
  return useQuery({ queryKey: ivKeys.one(id), queryFn: () => api.get<InterviewSession>(`/interviews/${id}`), staleTime: Infinity });
}

export function useStartInterview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: StartInterviewInput) => api.post<InterviewSession>('/interviews', body),
    onSuccess: (s) => {
      qc.setQueryData(ivKeys.one(s.id), s);
      void qc.invalidateQueries({ queryKey: ivKeys.list });
      void qc.invalidateQueries({ queryKey: ivKeys.config });
    },
  });
}

export function useEndInterview(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { files: Record<string, string> | null; language?: Language | null }) => api.post<InterviewSession>(`/interviews/${id}/end`, body),
    onSuccess: (s) => {
      qc.setQueryData(ivKeys.one(id), s);
      void qc.invalidateQueries({ queryKey: ivKeys.list });
    },
  });
}

export function useDeleteInterview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: true }>(`/interviews/${id}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ivKeys.list }),
  });
}

/** POSTs one candidate turn and reads the interviewer's reply off the server-sent events. */
export async function streamTurn(id: string, body: InterviewTurnInput, onEvent: (e: InterviewStreamEvent) => void, signal: AbortSignal): Promise<void> {
  const res = await fetch(`${API_BASE}/interviews/${id}/turn`, {
    method: 'POST',
    credentials: 'include',
    signal,
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'qbank' },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) {
    let message = `Request failed (${res.status})`;
    try {
      message = ((await res.json()) as { message?: string }).message ?? message;
    } catch {
      /* not JSON */
    }
    throw new HttpError({ statusCode: res.status, message });
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf('\n\n')) !== -1) {
      const chunk = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const line = chunk.split('\n').find((l) => l.startsWith('data:'));
      if (line) onEvent(JSON.parse(line.slice(5).trim()) as InterviewStreamEvent);
    }
  }
}

// ── Resumes and job descriptions (custom interviews) ──────────────────────────

export const docKeys = { all: ['interviews', 'docs'] as const, match: (r: string, j: string) => ['interviews', 'docs', 'match', r, j] as const };

export function useDocs() {
  return useQuery({ queryKey: docKeys.all, queryFn: () => api.get<CandidateDoc[]>('/interviews/docs') });
}

export function useDocMatch(resumeId: string | null, jdId: string | null) {
  return useQuery({
    queryKey: docKeys.match(resumeId ?? '', jdId ?? ''),
    queryFn: () => api.get<DocMatch>(`/interviews/docs/match?resumeId=${resumeId}&jdId=${jdId}`),
    enabled: Boolean(resumeId && jdId),
  });
}

const DOC_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
  md: 'text/markdown',
};

/** Uploads a file (parsed on the server) or saves pasted text. */
export function useAddDoc() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { kind: CandidateDocKind; file: File } | CreateDocInput): Promise<CandidateDoc> => {
      if (!('file' in input)) return api.post<CandidateDoc>('/interviews/docs', input);
      const ext = input.file.name.split('.').pop()?.toLowerCase() ?? '';
      const res = await fetch(`${API_BASE}/interviews/docs/upload?kind=${input.kind}&name=${encodeURIComponent(input.file.name)}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': DOC_TYPES[ext] ?? 'application/octet-stream', 'X-Requested-With': 'qbank' },
        body: input.file,
      });
      const j = (await res.json().catch(() => null)) as (CandidateDoc & { message?: string }) | null;
      if (!res.ok) throw new HttpError({ statusCode: res.status, message: j?.message ?? `Upload failed (${res.status})` });
      return j!;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: docKeys.all }),
  });
}

export function useDeleteDoc() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: true }>(`/interviews/docs/${id}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: docKeys.all }),
  });
}

// ── Admin ─────────────────────────────────────────────────────────────────────

export interface SettingsPayload {
  value: InterviewSettings;
  defaults: InterviewSettings;
}

export function useInterviewSettings() {
  return useQuery({ queryKey: ivKeys.settings, queryFn: () => api.get<SettingsPayload>('/interviews/settings') });
}

export function useInterviewStats() {
  return useQuery({
    queryKey: ivKeys.stats,
    queryFn: () => api.get<{ last7d: { status: string; kind: InterviewKind; n: number }[]; provider: string | null; defaultModel: string | null }>('/interviews/admin/stats'),
  });
}

export function useSpeechHealth() {
  return useQuery({ queryKey: ['interviews', 'speech-health'], queryFn: () => api.get<SpeechHealth>('/interviews/admin/speech'), refetchInterval: 15_000 });
}

export function useSaveInterviewSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: InterviewSettings | 'reset') => (v === 'reset' ? api.post<SettingsPayload>('/interviews/settings/reset') : api.put<SettingsPayload>('/interviews/settings', v)),
    onSuccess: (p) => {
      qc.setQueryData(ivKeys.settings, p);
      void qc.invalidateQueries({ queryKey: ivKeys.config });
    },
  });
}
