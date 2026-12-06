/**
 * The ONE flag for the redesigned sign-up flow (app side). Off unless the build sets VITE_SIGNUP_REDESIGN=true.
 * Pair with SIGNUP_REDESIGN on the backend and VITE_SIGNUP_REDESIGN in admin/.
 */
export const signupRedesignEnabled: boolean = import.meta.env.VITE_SIGNUP_REDESIGN === 'true';

const LOGIN_ORIGIN = import.meta.env.VITE_LOGIN_ORIGIN || 'https://login.empowered.vote';

/** Where the new entry screen lives, carrying the return address (D8). Pure, so it can be tested. */
export function signupEntryUrl(back: string | null, origin: string = LOGIN_ORIGIN): string {
  return back ? `${origin}/signup?redirect=${encodeURIComponent(back)}` : `${origin}/signup`;
}
