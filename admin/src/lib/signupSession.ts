import { useAuthStore } from '../store/authStore';

const API_BASE = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api';

/** Loads the account behind a token and puts it in the auth store (the token stays in memory, never storage). */
export async function hydrateAccount(token: string, fallbackEmail = ''): Promise<{ tier: 'inform' | 'connected' | 'empowered' }> {
  const res = await fetch(`${API_BASE}/account/me`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error('Failed to load account information.');
  const me = await res.json();
  const tier = (me.tier ?? 'inform') as 'inform' | 'connected' | 'empowered';
  useAuthStore.getState().setAuth(token, {
    id: me.id ?? '',
    email: me.email ?? fallbackEmail,
    isAdmin: me.is_admin ?? false,
    tier,
    completedOnboarding: me.completed_onboarding ?? false,
  });
  return { tier };
}
