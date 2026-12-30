import { useQuery } from '@tanstack/react-query';
import type { AiChatInput, AiStatus, AiStreamEvent, AiThread } from '@qbank/shared';
import { api, API_BASE, HttpError } from './api';

export const aiKeys = {
  status: ['ai', 'status'] as const,
  thread: (scope: string) => ['ai', 'thread', scope] as const,
};

export function useAiStatus() {
  return useQuery({ queryKey: aiKeys.status, queryFn: () => api.get<AiStatus>('/ai/status'), staleTime: 60_000 });
}

export function useAiThread(questionId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: aiKeys.thread(questionId ?? 'general'),
    queryFn: () => api.get<AiThread>(`/ai/thread${questionId ? `?questionId=${encodeURIComponent(questionId)}` : ''}`),
    enabled,
    staleTime: Infinity,
  });
}

/**
 * POSTs to /api/ai/chat and reads the server-sent events off the response body
 * (EventSource can't POST). Errors before the stream starts arrive as normal JSON.
 */
export async function streamAi(body: AiChatInput, onEvent: (e: AiStreamEvent) => void, signal: AbortSignal): Promise<void> {
  const res = await fetch(`${API_BASE}/ai/chat`, {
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
      if (line) onEvent(JSON.parse(line.slice(5).trim()) as AiStreamEvent);
    }
  }
}
