import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { flushActivity, setActivityEnabled, startActivityFlusher, trackEvent } from '@/lib/activity';

/** Mount once inside the authenticated layout: sends page_view on every route change. */
export function usePageViewTracking() {
  const location = useLocation();
  useEffect(() => {
    setActivityEnabled(true);
    startActivityFlusher();
    return () => {
      flushActivity();
      setActivityEnabled(false);
    };
  }, []);
  useEffect(() => {
    trackEvent({ type: 'page_view', payload: { path: location.pathname } });
  }, [location.pathname]);
}

/** question_open on mount, question_time (visible seconds only) when leaving. */
export function useQuestionTimeTracking(questionId: string | undefined) {
  const visibleMs = useRef(0);
  const since = useRef<number | null>(null);

  useEffect(() => {
    if (!questionId) return;
    visibleMs.current = 0;
    since.current = document.visibilityState === 'visible' ? performance.now() : null;
    trackEvent({ type: 'question_open', questionId });

    const pause = () => {
      if (since.current != null) {
        visibleMs.current += performance.now() - since.current;
        since.current = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') since.current = performance.now();
      else pause();
    };
    const send = () => {
      pause();
      const seconds = Math.round(visibleMs.current / 1000);
      visibleMs.current = 0;
      if (seconds > 0) trackEvent({ type: 'question_time', questionId, payload: { seconds } });
      flushActivity();
    };
    const onPageHide = () => send();
    const onPageShow = () => {
      if (document.visibilityState === 'visible') since.current = performance.now();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      send();
    };
  }, [questionId]);
}
