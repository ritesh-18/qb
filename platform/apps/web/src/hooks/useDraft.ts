import { useCallback, useEffect, useRef, useState } from 'react';
import type { FileMap, LevelId, QuestionDetail } from '@qbank/shared';
import { useQueryClient } from '@tanstack/react-query';
import { api, API_BASE } from '@/lib/api';
import { keys } from '@/lib/queries';

export type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

/**
 * The editor files for a question, restored from the saved draft and autosaved (800 ms debounce).
 *
 * Level mode (`levels` given): every level is its own workspace. The draft stores each level's files
 * under a prefix ("L1/index.ts", "L2/index.ts", ...) so they never overwrite each other.
 * An old, unprefixed draft becomes the L1 workspace.
 */
export function useDraft(q: QuestionDetail, levels: LevelId[] = []) {
  const qc = useQueryClient();
  const initial = (): FileMap => {
    const draft = q.progress.draftFiles ?? {};
    if (!levels.length) return { ...q.starterFiles, ...draft };
    const out: FileMap = {};
    levels.forEach((lv, i) => {
      for (const [name, code] of Object.entries(q.starterFiles)) {
        out[`${lv}/${name}`] = draft[`${lv}/${name}`] ?? (i === 0 ? draft[name] : undefined) ?? code;
      }
    });
    return out;
  };
  const [files, setFiles] = useState<FileMap>(initial);
  const [state, setState] = useState<SaveState>(q.progress.draftFiles ? 'saved' : 'idle');
  const latest = useRef(files);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const url = `/questions/${q.track}/${q.slug}/draft`;

  const writeCache = useCallback(
    (draftFiles: FileMap | null) =>
      qc.setQueryData<QuestionDetail>(keys.question(q.track, q.slug), (old) => (old ? { ...old, progress: { ...old.progress, draftFiles } } : old)),
    [qc, q.track, q.slug],
  );

  const saveNow = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setState('saving');
    try {
      await api.put(url, { files: latest.current });
      writeCache(latest.current);
      setState('saved');
    } catch {
      setState('error');
    }
  }, [url, writeCache]);

  const schedule = useCallback(() => {
    setState('dirty');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveNow(), 800);
  }, [saveNow]);

  const update = useCallback(
    (path: string, value: string) => {
      setFiles((prev) => {
        if (prev[path] === value) return prev;
        const next = { ...prev, [path]: value };
        latest.current = next;
        return next;
      });
      schedule();
    },
    [schedule],
  );

  /** Replace several files at once (e.g. "start L2 from my L1 code"). */
  const replace = useCallback(
    (patch: FileMap) => {
      setFiles((prev) => {
        const next = { ...prev, ...patch };
        latest.current = next;
        return next;
      });
      schedule();
    },
    [schedule],
  );

  /** Reset to the starter code: one level in level mode, otherwise everything. */
  const reset = useCallback(
    async (level?: LevelId) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      if (level) {
        const patch: FileMap = {};
        for (const [name, code] of Object.entries(q.starterFiles)) patch[`${level}/${name}`] = code;
        latest.current = { ...latest.current, ...patch };
        setFiles(latest.current);
        await saveNow();
        return;
      }
      latest.current = { ...q.starterFiles };
      setFiles(latest.current);
      setState('saving');
      try {
        await api.put(url, { files: null });
        writeCache(null);
        setState('idle');
      } catch {
        setState('error');
      }
    },
    [q.starterFiles, url, writeCache, saveNow],
  );

  // Flush a pending save when leaving the page.
  useEffect(() => {
    const flush = () => {
      if (!timer.current) return;
      clearTimeout(timer.current);
      timer.current = null;
      void fetch(`${API_BASE}${url}`, {
        method: 'PUT',
        credentials: 'include',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'qbank' },
        body: JSON.stringify({ files: latest.current }),
      }).catch(() => {});
      writeCache(latest.current);
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [url, writeCache]);

  return { files, state, update, replace, saveNow, reset, latest };
}

/** Files of one level, without the "L1/" prefix. */
export function levelFiles(all: FileMap, level: LevelId): FileMap {
  const out: FileMap = {};
  const prefix = `${level}/`;
  for (const [path, code] of Object.entries(all)) if (path.startsWith(prefix)) out[path.slice(prefix.length)] = code;
  return out;
}
