/**
 * The ONE flag for the redesigned sign-up flow (admin side). Off unless the build sets
 * VITE_SIGNUP_REDESIGN=true. Off means the old /signup and /signup/inform pages are what runs.
 * Pair with SIGNUP_REDESIGN on the backend and VITE_SIGNUP_REDESIGN in app/.
 */
export const signupRedesignEnabled: boolean = import.meta.env.VITE_SIGNUP_REDESIGN === 'true';
