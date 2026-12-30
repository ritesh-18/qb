import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import type { User } from '@qbank/shared';
import { api, setUnauthorizedHandler } from './api';

interface AuthState {
  user: User | null;
  loading: boolean;
  /** Set when /auth/me failed for a reason other than "not logged in" (e.g. API down). */
  error: unknown;
  refetch: () => void;
  setUser: (u: User | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);
export const ME_KEY = ['me'] as const;

const PUBLIC_PREFIXES = ['/login', '/admin/login', '/signup', '/forgot-password', '/reset-password', '/verify-email'];

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();

  const me = useQuery({
    queryKey: ME_KEY,
    queryFn: () => api.get<{ user: User | null }>('/auth/me', { skipAuthRedirect: true }),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const setUser = useCallback((user: User | null) => qc.setQueryData(ME_KEY, { user }), [qc]);

  // Any 401 from the API: forget the user and send them to the login page.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      const hadUser = !!qc.getQueryData<{ user: User | null }>(ME_KEY)?.user;
      qc.setQueryData(ME_KEY, { user: null });
      const { pathname, search } = window.location;
      if (pathname === '/' || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) return;
      if (hadUser || pathname !== '/login') {
        const loginPath = pathname.startsWith('/admin') ? '/admin/login' : '/login';
        navigate(`${loginPath}?next=${encodeURIComponent(pathname + search)}`, { replace: true });
      }
    });
    return () => setUnauthorizedHandler(null);
  }, [qc, navigate]);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* ignore: we clear local state anyway */
    }
    qc.clear();
    qc.setQueryData(ME_KEY, { user: null });
    navigate('/login', { replace: true });
  }, [qc, navigate]);

  void location; // re-render on navigation so guards see fresh state

  const value = useMemo<AuthState>(
    () => ({
      user: me.data?.user ?? null,
      loading: me.isPending,
      error: me.isError && !me.data ? me.error : null,
      refetch: () => void me.refetch(),
      setUser,
      logout,
    }),
    [me.data, me.isPending, me.isError, me.error, me.refetch, setUser, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
