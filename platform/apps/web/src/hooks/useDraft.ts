import { useCallback, useEffect, useRef, useState } from 'react';
import type { FileMap, Language, LevelId, QuestionDetail } from '@qbank/shared';
import { useQueryClient } from '@tanstack/react-query';
import { api, API_BASE } from '@/lib/api';
import { keys } from '@/lib/queries';
import { starterFor } from '@/lib/languages';

export type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

type ByLang<T> = Partial<Record<Language, T>>;

/**
 * The editor files for a question, restored from the saved draft and autosaved (800 ms debounce).
 *
 * Every language is its own workspace with its own draft (TypeScript in draftFiles, the others in
 * langDrafts). Switching language keeps the other languages' code, and a pending save covers them all.
 *
 * Level mode (`levels` given): every level is its own workspace. The draft stores each level's files
 * under a prefix ("L1/index.ts", "L2/index.ts", ...) so they never overwrite each other.
 * An old, unprefixed draft becomes the L1 workspace.
 */
export function useDraft(q: QuestionDetail, levels: LevelId[] = [], language: Language = 'ts') {
  const qc = useQueryClient();
  const savedOf = (lang: Language): FileMap | null => (lang === 'ts' ? q.progress.draftFiles : (q.progress.langDrafts?.[lang] ?? null));
  const build = (lang: Language): FileMap => {
    const starter = starterFor(q, lang);
    const draft = savedOf(lang) ?? {};
    if (!levels.length) return { ...starter, ...draft };
    const out: FileMap = {};
    levels.forEach((lv, i) => {
      for (const [name, code] of Object.entries(starter)) {
        out[`${lv}/${name}`] = draft[`${lv}/${name}`] ?? (i === 0 ? draft[name] : undefined) ?? code;
      }
    });
    return out;
  };

  const [all, setAll] = useState<ByLang<FileMap>>(() => ({ [language]: build(language) }));
  const [states, setStates] = useState<ByLang<SaveState>>({});
  const latest = useRef(all);
  const langRef = useRef(language);
  langRef.current = language;
  const dirty = useRef(new Set<Language>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const url = `/questions/${q.track}/${q.slug}/draft`;

  // First visit to a language in this session: load its draft or starter.
  if (!latest.current[language]) latest.current = { ...latest.current, [language]: build(language) };
  useEffect(() => {
    if (!all[language]) setAll(latest.current);
  }, [language, all]);

  const files = all[language] ?? latest.current[language]!;
  const state: SaveState = states[language] ?? (savedOf(language) ? 'saved' : 'idle');
  const setState = (lang: Language, s: SaveState) => setStates((m) => (m[lang] === s ? m : { ...m, [lang]: s }));

  const writeCache = useCallback(
    (lang: Language, draft: FileMap | null) =>
      qc.setQueryData<QuestionDetail>(keys.question(q.track, q.slug), (old) => {
        if (!old) return old;
        if (lang === 'ts') return { ...old, progress: { ...old.progress, draftFiles: draft } };
        const langDrafts = { ...(old.progress.langDrafts ?? {}) };
        if (draft) langDrafts[lang] = draft;
        else delete langDrafts[lang];
        return { ...old, progress: { ...old.progress, langDrafts } };
      }),
    [qc, q.track, q.slug],
  );

  const saveNow = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const langs = dirty.current.size ? [...dirty.current] : [langRef.current];
    dirty.current.clear();
    await Promise.all(
      langs.map(async (lang) => {
        const body = latest.current[lang];
        if (!body) return;
        setState(lang, 'saving');
        try {
          await api.put(url, { files: body, language: lang });
          writeCache(lang, body);
          setState(lang, 'saved');
        } catch {
          setState(lang, 'error');
        }
      }),
    );
  }, [url, writeCache]);

  const schedule = useCallback(() => {
    dirty.current.add(langRef.current);
    setState(langRef.current, 'dirty');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveNow(), 800);
  }, [saveNow]);

  const commit = (lang: Language, next: FileMap) => {
    latest.current = { ...latest.current, [lang]: next };
    setAll(latest.current);
  };

  const update = useCallback(
    (path: string, value: string) => {
      const lang = langRef.current;
      const prev = latest.current[lang] ?? {};
      if (prev[path] === value) return;
      commit(lang, { ...prev, [path]: value });
      schedule();
    },
    [schedule],
  );

  /** Replace several files at once (e.g. "start L2 from my L1 code"). */
  const replace = useCallback(
    (patch: FileMap) => {
      const lang = langRef.current;
      commit(lang, { ...(latest.current[lang] ?? {}), ...patch });
      schedule();
    },
    [schedule],
  );

  /** Reset the current language to its starter code: one level in level mode, otherwise everything. */
  const reset = useCallback(
    async (level?: LevelId) => {
      const lang = langRef.current;
      const starter = starterFor(q, lang);
      if (level) {
        const patch: FileMap = {};
        for (const [name, code] of Object.entries(starter)) patch[`${level}/${name}`] = code;
        commit(lang, { ...(latest.current[lang] ?? {}), ...patch });
        dirty.current.add(lang);
        await saveNow();
        return;
      }
      dirty.current.delete(lang);
      if (!dirty.current.size && timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      const fresh: FileMap = {};
      if (levels.length) levels.forEach((lv) => Object.entries(starter).forEach(([n, c]) => (fresh[`${lv}/${n}`] = c)));
      commit(lang, levels.length ? fresh : { ...starter });
      setState(lang, 'saving');
      try {
        await api.put(url, { files: null, language: lang });
        writeCache(lang, null);
        setState(lang, 'idle');
      } catch {
        setState(lang, 'error');
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q.starterFiles, q.langStarters, levels.join(), url, writeCache, saveNow],
  );

  // Flush pending saves when leaving the page.
  useEffect(() => {
    const flush = () => {
      if (!timer.current) return;
      clearTimeout(timer.current);
      timer.current = null;
      for (const lang of dirty.current) {
        const body = latest.current[lang];
        if (!body) continue;
        void fetch(`${API_BASE}${url}`, {
          method: 'PUT',
          credentials: 'include',
          keepalive: true,
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'qbank' },
          body: JSON.stringify({ files: body, language: lang }),
        }).catch(() => {});
        writeCache(lang, body);
      }
      dirty.current.clear();
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [url, writeCache]);

  /** The current language's files right now (not waiting for a render). */
  const current = useCallback(() => latest.current[langRef.current] ?? {}, []);

  return { files, state, update, replace, saveNow, reset, current };
}

/** Files of one level, without the "L1/" prefix. */
export function levelFiles(all: FileMap, level: LevelId): FileMap {
  const out: FileMap = {};
  const prefix = `${level}/`;
  for (const [path, code] of Object.entries(all)) if (path.startsWith(prefix)) out[path.slice(prefix.length)] = code;
  return out;
}
