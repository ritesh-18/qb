import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { AppNotification, StreamEvent, Submission } from '@qbank/shared';
import { API_BASE } from '@/lib/api';
import { FINAL_STATUSES, keys } from '@/lib/queries';

type NotificationsData = { notifications: AppNotification[]; unread: number };

/** One EventSource for the whole app. Mount it once in the authenticated layout. */
export function useEventStream(enabled: boolean, onNavigate: (to: string) => void) {
  const qc = useQueryClient();

  useEffect(() => {
    if (!enabled || typeof EventSource === 'undefined') return;
    let es: EventSource | null = null;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const handle = (ev: MessageEvent<string>) => {
      let data: StreamEvent;
      try {
        data = JSON.parse(ev.data) as StreamEvent;
      } catch {
        return;
      }
      if (data.type === 'notification') {
        const n = data.notification;
        qc.setQueryData<NotificationsData>(keys.notifications, (old) =>
          old
            ? { notifications: [n, ...old.notifications.filter((x) => x.id !== n.id)].slice(0, 30), unread: old.unread + (n.readAt ? 0 : 1) }
            : old,
        );
        if (!qc.getQueryData(keys.notifications)) void qc.invalidateQueries({ queryKey: keys.notifications });
        // Run results are already shown in place on the question page.
        if (n.type === 'run_finished' && n.link && window.location.pathname.startsWith(n.link.split('?')[0]!)) return;
        toast(n.title, {
          description: n.body,
          action: n.link ? { label: 'Open', onClick: () => onNavigate(n.link!) } : undefined,
        });
      } else if (data.type === 'submission') {
        const s = data.submission;
        qc.setQueryData<Submission>(keys.submission(s.id), (old) => ({ ...(old ?? {}), ...s }));
        if (FINAL_STATUSES.has(s.status)) {
          void qc.invalidateQueries({ queryKey: ['submissions'] });
          void qc.invalidateQueries({ queryKey: keys.dashboard });
          const [track, slug] = [s.questionId.slice(0, s.questionId.indexOf('/')), s.questionId.slice(s.questionId.indexOf('/') + 1)];
          void qc.invalidateQueries({ queryKey: keys.question(track, slug) });
        }
      }
    };

    const connect = () => {
      if (closed) return;
      es = new EventSource(`${API_BASE}/stream`, { withCredentials: true });
      es.onopen = () => {
        retry = 0;
      };
      es.onmessage = handle;
      es.addEventListener('notification', handle as EventListener);
      es.addEventListener('submission', handle as EventListener);
      es.onerror = () => {
        es?.close();
        es = null;
        if (closed) return;
        const delay = Math.min(30_000, 1000 * 2 ** retry) + Math.random() * 500;
        retry += 1;
        timer = setTimeout(connect, delay);
      };
    };
    connect();

    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      es?.close();
    };
  }, [enabled, qc, onNavigate]);
}
