import { LANGUAGE_STARTER_FILES, isLanguage, type FileMap, type Language, type LevelId, type QuestionDetail } from '@qbank/shared';

const GLOBAL_KEY = 'qb-lang';
const questionKey = (id: string) => `qb-lang:${id}`;

/** Fence / highlight names for Markdown code blocks. */
export const FENCE: Record<Language, string> = { ts: 'ts', js: 'js', python: 'python', java: 'java', cpp: 'cpp' };

/** The default language for a question: its last choice, then the last choice anywhere, then the account's preference, then TS. */
export function pickLanguage(q: Pick<QuestionDetail, 'id' | 'languages' | 'preferredLanguage'>): Language {
  const langs = q.languages?.length ? q.languages : (['ts'] as Language[]);
  const read = (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  };
  for (const c of [read(questionKey(q.id)), read(GLOBAL_KEY), q.preferredLanguage]) if (isLanguage(c) && langs.includes(c)) return c;
  return 'ts';
}

export function rememberLanguage(questionId: string, lang: Language) {
  try {
    localStorage.setItem(questionKey(questionId), lang);
    localStorage.setItem(GLOBAL_KEY, lang);
  } catch {
    /* storage full or blocked */
  }
}

export function starterFor(q: Pick<QuestionDetail, 'starterFiles' | 'langStarters'>, lang: Language): FileMap {
  return lang === 'ts' ? q.starterFiles : (q.langStarters?.[lang] ?? {});
}

/** The main file of a language's starter (shown first, opened by default). */
export function mainFile(lang: Language, names: string[]): string {
  const want = lang === 'ts' ? 'index.ts' : LANGUAGE_STARTER_FILES[lang];
  return names.includes(want) ? want : (names[0] ?? want);
}

/** null when the level is fine for the language, otherwise why not (the bridge note or a default). */
export function levelBlocked(q: Pick<QuestionDetail, 'langLevels' | 'langNotes'>, lang: Language, level: LevelId): string | null {
  if (lang === 'ts') return null;
  const ok = q.langLevels?.[lang];
  if (!ok || ok.includes(level)) return null;
  return q.langNotes?.[lang] || `${level} isn't available in this language yet.`;
}

/** The last language chosen anywhere (or the account's preference), for places without a question yet. */
export function lastLanguage(preferred?: Language | null): Language {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(GLOBAL_KEY);
  } catch {
    /* blocked */
  }
  return isLanguage(saved) ? saved : (preferred ?? 'ts');
}
