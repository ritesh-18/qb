import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Language,
  AdminUser,
  AppNotification,
  DashboardStats,
  Invite,
  LeaderboardEntry,
  QuestionDetail,
  QuestionProgress,
  QuestionSummary,
  QueueStats,
  SolutionPayload,
  Submission,
  SubmissionListItem,
  Todo,
  Track,
  TrackInfo,
  TrackProgress,
} from '@qbank/shared';
import { api, qs } from './api';

export type TrackWithProgress = TrackInfo & TrackProgress & { sections: string[] };

export const keys = {
  authConfig: ['auth-config'] as const,
  tracks: ['tracks'] as const,
  questions: (p: QuestionFilters) => ['questions', p] as const,
  question: (track: string, slug: string) => ['question', track, slug] as const,
  submissions: (questionId?: string, limit = 20) => ['submissions', questionId ?? 'all', limit] as const,
  submission: (id: string) => ['submission', id] as const,
  dashboard: ['dashboard'] as const,
  leaderboard: ['leaderboard'] as const,
  todos: (from: string, to: string) => ['todos', from, to] as const,
  notifications: ['notifications'] as const,
  adminInvites: ['admin', 'invites'] as const,
  adminUsers: ['admin', 'users'] as const,
  adminQueue: ['admin', 'queue'] as const,
};

export interface QuestionFilters {
  track?: Track | string;
  q?: string;
  status?: 'solved' | 'attempted' | 'todo';
  section?: string;
  bookmarked?: boolean;
  limit?: number;
}

export function useAuthConfig() {
  return useQuery({
    queryKey: keys.authConfig,
    queryFn: () => api.get<{ google: boolean; inviteOnly: boolean }>('/auth/config', { skipAuthRedirect: true }),
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

export function useTracks() {
  return useQuery({
    queryKey: keys.tracks,
    queryFn: () => api.get<{ tracks: TrackWithProgress[] }>('/tracks').then((r) => r.tracks),
    staleTime: 30_000,
  });
}

export function useQuestions(filters: QuestionFilters, enabled = true) {
  return useQuery<QuestionSummary[]>({
    queryKey: keys.questions(filters),
    queryFn: ({ signal }) =>
      api
        .get<{ questions: QuestionSummary[] }>(
          `/questions${qs({ track: filters.track, q: filters.q, status: filters.status, section: filters.section, bookmarked: filters.bookmarked, limit: filters.limit })}`,
          { signal },
        )
        .then((r) => r.questions),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useQuestion(track: string, slug: string) {
  return useQuery({
    queryKey: keys.question(track, slug),
    queryFn: () => api.get<QuestionDetail>(`/questions/${track}/${slug}`),
    staleTime: 60_000,
  });
}

export function useSolution(track: string, slug: string, language: Language, enabled: boolean) {
  return useQuery({
    queryKey: ['solution', track, slug, language],
    queryFn: () => api.get<SolutionPayload>(`/questions/${track}/${slug}/solution${qs({ language: language === 'ts' ? undefined : language })}`),
    enabled,
    staleTime: Infinity,
  });
}

export function useUpdateProgress(track: string, slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { bookmarked?: boolean; notes?: string; status?: 'attempted' | 'solved' | null }) =>
      api.patch<QuestionProgress>(`/questions/${track}/${slug}/progress`, body),
    onSuccess: (progress) => {
      qc.setQueryData<QuestionDetail>(keys.question(track, slug), (old) =>
        old ? { ...old, progress, status: progress.status, bookmarked: progress.bookmarked } : old,
      );
      qc.invalidateQueries({ queryKey: ['questions'] });
      qc.invalidateQueries({ queryKey: keys.tracks });
      qc.invalidateQueries({ queryKey: keys.dashboard });
    },
  });
}

export function useSubmissions(questionId?: string, limit = 20) {
  return useQuery({
    queryKey: keys.submissions(questionId, limit),
    queryFn: () =>
      api
        .get<{ submissions: SubmissionListItem[] }>(`/submissions${qs({ questionId, limit })}`)
        .then((r) => r.submissions),
  });
}

export const FINAL_STATUSES = new Set(['passed', 'failed', 'error', 'timeout']);

export function useSubmission(id: string | null) {
  return useQuery({
    queryKey: keys.submission(id ?? 'none'),
    queryFn: () => api.get<Submission>(`/submissions/${id}`),
    enabled: !!id,
    // Poll as a fallback to SSE until the run is final.
    refetchInterval: (q) => (q.state.data && FINAL_STATUSES.has(q.state.data.status) ? false : 1500),
    staleTime: (q) => (q.state.data && FINAL_STATUSES.has(q.state.data.status) ? Infinity : 0),
  });
}

export function useDashboard() {
  return useQuery({ queryKey: keys.dashboard, queryFn: () => api.get<DashboardStats>('/stats/dashboard') });
}

export function useLeaderboard() {
  return useQuery({
    queryKey: keys.leaderboard,
    queryFn: () => api.get<{ entries: LeaderboardEntry[] }>('/leaderboard').then((r) => r.entries),
  });
}

export function useTodos(from: string, to: string) {
  return useQuery<Todo[]>({
    queryKey: keys.todos(from, to),
    queryFn: () => api.get<{ todos: Todo[] }>(`/todos${qs({ from, to })}`).then((r) => r.todos),
    placeholderData: keepPreviousData,
  });
}

export function useNotifications(enabled = true) {
  return useQuery({
    queryKey: keys.notifications,
    queryFn: () => api.get<{ notifications: AppNotification[]; unread: number }>('/notifications?limit=30'),
    enabled,
    staleTime: 60_000,
    retry: 1,
  });
}

export function useAdminInvites() {
  return useQuery({ queryKey: keys.adminInvites, queryFn: () => api.get<{ invites: Invite[] }>('/admin/invites').then((r) => r.invites) });
}
export function useAdminUsers() {
  return useQuery({ queryKey: keys.adminUsers, queryFn: () => api.get<{ users: AdminUser[] }>('/admin/users').then((r) => r.users) });
}
export function useAdminQueue() {
  return useQuery({ queryKey: keys.adminQueue, queryFn: () => api.get<QueueStats>('/admin/queue'), refetchInterval: 5000 });
}
