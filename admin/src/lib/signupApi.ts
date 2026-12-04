/** Calls to the redesigned sign-up routes (backend/src/routes/signupRedesign.ts). */
import { refreshAccessToken } from './api';
import { useAuthStore } from '../store/authStore';
const API_BASE = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api';

export type CodeStatus = 'ok' | 'not_found' | 'used' | 'expired' | 'own_code' | 'reserved';
export type NameStatus = 'available' | 'taken' | 'blocked' | 'bad_shape';

export class SignupApiError extends Error {
  constructor(public readonly code: string, public readonly status: number, public readonly suggestion?: string) {
    super(code);
    this.name = 'SignupApiError';
  }
}

function send(path: string, body: unknown, token?: string | null): Promise<Response> {
  return fetch(`${API_BASE}/signup/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
}

async function post<T>(path: string, body: unknown, token?: string | null): Promise<T> {
  let res = await send(path, body, token);
  // The sign-in token is short-lived and someone can spend many minutes on these screens: a 401 on a signed-in
  // request renews it once (the shared refresh the rest of the site uses) and retries. Found live 2026-12-04:
  // 11 minutes on the form, then /finish answered 401 and the page said "we saved nothing".
  if (res.status === 401 && token) {
    let fresh: string | null;
    try {
      fresh = await refreshAccessToken();
    } catch {
      // The renewal service could not be reached. The session may be fine: keep it.
      throw new SignupApiError('SESSION_UNAVAILABLE', 503);
    }
    if (!fresh) {
      useAuthStore.getState().clearAuth();
      throw new SignupApiError('SESSION_EXPIRED', 401);
    }
    res = await send(path, body, fresh);
    if (res.status === 401) throw new SignupApiError('SESSION_EXPIRED', 401);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = res.status === 429 ? 'RATE_LIMIT_EXCEEDED' : String(data.code ?? 'INTERNAL_ERROR');
    throw new SignupApiError(code, res.status, typeof data.suggestion === 'string' ? data.suggestion : undefined);
  }
  return data as T;
}

export const checkCode = (code: string, token?: string | null) =>
  post<{ status: CodeStatus }>('check-code', { code }, token).then((r) => r.status);

export const checkAddress = (address: string, token: string) =>
  post<{ ok: true; city: string; state: string }>('check-address', { address }, token);

export const suggestName = (token: string) => post<{ name: string }>('suggest-name', {}, token).then((r) => r.name);

export const checkName = (name: string, token: string) =>
  post<{ status: NameStatus }>('check-name', { name }, token).then((r) => r.status);

export interface FinishBody {
  legal_name: string;
  address: string;
  code: string;
  name: string;
  name_source: 'generated' | 'chosen';
}
export const finish = (body: FinishBody, token: string) =>
  post<{ ok: true; display_name: string; city: string; state: string; districts_matched: boolean; welcome_email_sent?: boolean }>('finish', body, token);
