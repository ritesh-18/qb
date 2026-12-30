import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { NEW_QUESTION_TEMPLATE, TRACK_INFO, type AuthoredQuestion, type AuthoredQuestionListItem, type FileMap, type Track, type VerifyReport } from '@qbank/shared';
import { api } from './api';

export const authKeys = {
  list: ['authoring', 'list'] as const,
  one: (track: string, slug: string) => ['authoring', 'q', track, slug] as const,
};

export interface AuthoringForm {
  track: Track;
  title: string;
  topic: string;
  section: string;
  readme: string;
  starterFiles: FileMap;
  testFiles: FileMap;
  checkFiles: FileMap;
  solutionMd: string;
  solutionFiles: FileMap;
}

export type FileGroup = 'starterFiles' | 'testFiles' | 'checkFiles' | 'solutionFiles';
export const FILE_GROUPS: { key: FileGroup; label: string; dir: string; hint: string; optional?: boolean }[] = [
  { key: 'starterFiles', label: 'Starter', dir: 'src', hint: 'What the solver starts with and edits.' },
  { key: 'testFiles', label: 'Tests', dir: 'tests', hint: "Visible tests. Import from '../src/index'; name describe blocks 'L1 · …'." },
  { key: 'checkFiles', label: 'Hidden checks', dir: 'checks', hint: 'Optional extra tests the solver never sees.', optional: true },
  { key: 'solutionFiles', label: 'Solution code', dir: 'solution', hint: 'The reference solution. Must pass every test.' },
];

export const READING_README = `# My question

Set the scene in a few sentences.

## Hints

<details><summary>Hint 1</summary>

A gentle nudge.

</details>

## Answer

<details><summary>Show the answer</summary>

The full answer.

</details>
`;

export function isCodeTrack(track: Track) {
  return TRACK_INFO[track].kind !== 'reading';
}

export function emptyForm(track: Track): AuthoringForm {
  const code = isCodeTrack(track);
  return {
    track,
    title: '',
    topic: '',
    section: '',
    readme: code ? NEW_QUESTION_TEMPLATE.readme : READING_README,
    starterFiles: code ? { 'index.ts': NEW_QUESTION_TEMPLATE.starter } : {},
    testFiles: code ? { 'index.test.ts': NEW_QUESTION_TEMPLATE.tests } : {},
    checkFiles: {},
    solutionMd: NEW_QUESTION_TEMPLATE.solutionMd,
    solutionFiles: code ? { 'index.ts': NEW_QUESTION_TEMPLATE.solution } : {},
  };
}

export function formFromQuestion(q: AuthoredQuestion): AuthoringForm {
  return {
    track: q.track,
    title: q.title,
    topic: q.topic ?? '',
    section: q.section ?? '',
    readme: q.readme,
    starterFiles: q.starterFiles,
    testFiles: q.testFiles,
    checkFiles: q.checkFiles ?? {},
    solutionMd: q.solutionMd,
    solutionFiles: q.solutionFiles,
  };
}

export function formToBody(f: AuthoringForm) {
  const code = isCodeTrack(f.track);
  return {
    title: f.title.trim(),
    topic: f.topic.trim() || null,
    section: f.section.trim() || null,
    readme: f.readme,
    starterFiles: code ? f.starterFiles : {},
    testFiles: code ? f.testFiles : {},
    checkFiles: code ? f.checkFiles : {},
    solutionMd: f.solutionMd,
    solutionFiles: code ? f.solutionFiles : {},
  };
}

export function slugOf(id: string) {
  return id.slice(id.indexOf('/') + 1);
}

export function useAuthoredList() {
  return useQuery({
    queryKey: authKeys.list,
    queryFn: () => api.get<{ questions: AuthoredQuestionListItem[] }>('/authoring/questions').then((r) => r.questions),
  });
}

export function useAuthored(track: string | undefined, slug: string | undefined) {
  return useQuery({
    queryKey: authKeys.one(track ?? '', slug ?? ''),
    queryFn: () => api.get<AuthoredQuestion>(`/authoring/questions/${track}/${slug}`),
    enabled: !!track && !!slug,
    staleTime: Infinity,
  });
}

export function useAuthoringMutations(track: string | undefined, slug: string | undefined) {
  const qc = useQueryClient();
  const base = `/authoring/questions/${track}/${slug}`;
  const store = (q: AuthoredQuestion) => {
    qc.setQueryData(authKeys.one(q.track, q.slug), q);
    void qc.invalidateQueries({ queryKey: authKeys.list });
  };
  const refreshSolverViews = () => {
    void qc.invalidateQueries({ queryKey: ['questions'] });
    void qc.invalidateQueries({ queryKey: ['tracks'] });
  };

  return {
    create: useMutation({
      mutationFn: (body: ReturnType<typeof formToBody> & { track: Track }) => api.post<AuthoredQuestion>('/authoring/questions', body),
      onSuccess: store,
    }),
    save: useMutation({ mutationFn: (body: ReturnType<typeof formToBody>) => api.patch<AuthoredQuestion>(base, body), onSuccess: store }),
    verify: useMutation({
      mutationFn: () => api.post<VerifyReport>(`${base}/verify`),
      onSuccess: () => qc.invalidateQueries({ queryKey: authKeys.one(track ?? '', slug ?? '') }),
    }),
    publish: useMutation({
      mutationFn: (on: boolean) => api.post<AuthoredQuestion>(`${base}/${on ? 'publish' : 'unpublish'}`),
      onSuccess: (q) => {
        store(q);
        refreshSolverViews();
      },
    }),
    remove: useMutation({
      mutationFn: () => api.del(base),
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: authKeys.list });
        refreshSolverViews();
      },
    }),
    exportFiles: useMutation({ mutationFn: () => api.get<{ folder: string; files: Record<string, string> }>(`${base}/export`) }),
  };
}
