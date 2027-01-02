import { useEffect, useSyncExternalStore } from 'react';
import type { AiMode, FileMap, Language, LevelId, QuestionKind, Track } from '@qbank/shared';

/** What the assistant knows about the page you're on. Set by question pages, cleared on leave. */
export interface AiPageContext {
  questionId: string;
  title: string;
  track: Track;
  kind: QuestionKind;
  level?: LevelId | null;
  /** The language in the editor (the assistant answers in it). */
  language?: Language | null;
  getFiles?: () => FileMap | null;
  lastRun?: { id: string; status: string } | null;
}

/** A request to send something as soon as the panel is open (from buttons around the app). */
export interface AiRequest {
  mode: AiMode;
  hintStep?: number;
  submissionId?: string | null;
  message?: string;
}

interface State {
  open: boolean;
  context: AiPageContext | null;
  request: AiRequest | null;
}

let state: State = { open: false, context: null, request: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export const aiPanel = {
  open: () => set({ open: true }),
  close: () => set({ open: false }),
  toggle: () => set({ open: !state.open }),
  /** Open the panel and send a request (hint, debug, review, ...). */
  ask: (request: AiRequest) => set({ open: true, request }),
  takeRequest: () => {
    const r = state.request;
    if (r) set({ request: null });
    return r;
  },
  setContext: (context: AiPageContext | null) => set({ context }),
};

export function useAiPanel(): State {
  return useSyncExternalStore(subscribe, () => state);
}

/** Question pages call this so the assistant knows the question, level, code and last run. */
export function useAiPageContext(ctx: AiPageContext | null) {
  const key = ctx ? `${ctx.questionId}|${ctx.level ?? ''}|${ctx.language ?? ''}|${ctx.lastRun?.id ?? ''}|${ctx.lastRun?.status ?? ''}` : '';
  useEffect(() => {
    aiPanel.setContext(ctx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => aiPanel.setContext(null), []);
}
