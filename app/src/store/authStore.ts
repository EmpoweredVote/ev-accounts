import { create } from 'zustand';

export interface User {
  id: string;
  email: string;
  tier: 'inform' | 'connected' | 'empowered';
  displayName: string | null;
  completedOnboarding: boolean;
  locationConsent: boolean;
}

interface AuthState {
  accessToken: string | null;
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setAuth: (token: string, user: User) => void;
  updateUser: (patch: Partial<User>) => void;
  clearAuth: () => void;
  setLoading: (loading: boolean) => void;
}

// The access token lives here, in memory only. Never in browser storage: any
// script on the page could read it there (security audit F6-04). Start-up gets
// a fresh one from the session cookie; see lib/session.ts.
export const useAuthStore = create<AuthState>((set, get) => ({
  accessToken: null,
  user: null,
  isAuthenticated: false,
  isLoading: true,
  setAuth: (token, user) => {
    set({ accessToken: token, user, isAuthenticated: true, isLoading: false });
  },
  updateUser: (patch) => {
    const user = get().user;
    if (user) set({ user: { ...user, ...patch } });
  },
  clearAuth: () => {
    set({ accessToken: null, user: null, isAuthenticated: false, isLoading: false });
  },
  setLoading: (loading) => set({ isLoading: loading }),
}));

