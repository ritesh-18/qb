import type { ApiError } from '@qbank/shared';

export class HttpError extends Error implements ApiError {
  statusCode: number;
  issues?: { path: string; message: string }[];
  retryAfter: number | null;

  constructor(body: ApiError, retryAfter: number | null = null) {
    super(body.message || `Request failed (${body.statusCode})`);
    this.name = 'HttpError';
    this.statusCode = body.statusCode;
    this.issues = body.issues;
    this.retryAfter = retryAfter;
  }

  get isNetwork() {
    return this.statusCode === 0;
  }
}

type UnauthorizedHandler = (path: string) => void;
let onUnauthorized: UnauthorizedHandler | null = null;
export function setUnauthorizedHandler(fn: UnauthorizedHandler | null) {
  onUnauthorized = fn;
}

/** '' locally (same-origin /api via the Vite proxy); e.g. https://api.example.com in production. */
export const API_ORIGIN = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
export const API_BASE = `${API_ORIGIN}/api`;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  /** Don't trigger the global 401 handler (e.g. for /auth/me or login). */
  skipAuthRedirect?: boolean;
  keepalive?: boolean;
}

function normaliseMessage(message: unknown, fallback: string): string {
  if (typeof message === 'string') return message;
  if (Array.isArray(message)) return message.map(String).join(', ');
  return fallback;
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const method = opts.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (method !== 'GET') headers['X-Requested-With'] = 'qbank';
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
      keepalive: opts.keepalive,
    });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    throw new HttpError({ statusCode: 0, message: 'Could not reach the server. Check your connection and try again.' });
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const body = (data ?? {}) as Partial<ApiError> & { error?: string };
    const fallback =
      res.status >= 500 || (res.status === 404 && data === null)
        ? 'The server is unavailable right now. Please try again in a moment.'
        : res.statusText || 'Request failed';
    const retryAfterHeader = res.headers.get('Retry-After');
    const err = new HttpError(
      {
        statusCode: res.status,
        message: normaliseMessage(body.message, fallback),
        issues: body.issues,
      },
      retryAfterHeader ? Number(retryAfterHeader) || null : null,
    );
    if (res.status === 429 && !body.message) {
      err.message = `You're going a bit fast. Try again${err.retryAfter ? ` in ${err.retryAfter}s` : ' shortly'}.`;
    }
    if (res.status === 401 && !opts.skipAuthRedirect) onUnauthorized?.(path);
    throw err;
  }
  return data as T;
}

export const api = {
  get: <T>(path: string, opts?: Omit<RequestOptions, 'method' | 'body'>) => request<T>(path, { ...opts, method: 'GET' }),
  post: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...opts, method: 'POST', body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

export function errorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (err instanceof HttpError) {
    if (err.issues?.length) return err.issues.map((i) => (i.path ? `${i.path}: ${i.message}` : i.message)).join('\n');
    return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

/** Build a query string, skipping empty values. */
export function qs(params: Record<string, string | number | boolean | null | undefined>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '' || v === false) continue;
    sp.set(k, v === true ? '1' : String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}
