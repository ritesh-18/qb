import { API_BASE } from './api';

export type ActivityType = 'page_view' | 'question_open' | 'question_time' | 'solution_reveal' | 'hint_open' | 'search';
export interface ActivityEvent {
  type: ActivityType;
  questionId?: string | null;
  payload?: Record<string, unknown>;
}

let queue: ActivityEvent[] = [];
let timer: ReturnType<typeof setInterval> | null = null;
let enabled = false;

export function setActivityEnabled(on: boolean) {
  enabled = on;
  if (!on) queue = [];
}

export function trackEvent(e: ActivityEvent) {
  if (!enabled) return;
  queue.push(e);
  if (queue.length >= 50) flushActivity();
}

export function flushActivity() {
  if (!queue.length) return;
  const batch = queue.splice(0, 50);
  void fetch(`${API_BASE}/events`, {
    method: 'POST',
    credentials: 'include',
    keepalive: true,
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'qbank' },
    body: JSON.stringify({ events: batch }),
  }).catch(() => {
    /* analytics is best-effort */
  });
  if (queue.length) flushActivity();
}

export function startActivityFlusher() {
  if (timer) return;
  timer = setInterval(flushActivity, 10_000);
  window.addEventListener('pagehide', flushActivity);
}
