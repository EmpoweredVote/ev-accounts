/**
 * The one flag for the redesigned sign-up flow. Off by default; off means every new route
 * answers 404 and the old routes behave exactly as before.
 */
import { env } from './env.js';

export function isSignupRedesignEnabled(): boolean {
  return env.SIGNUP_REDESIGN === 'true';
}
