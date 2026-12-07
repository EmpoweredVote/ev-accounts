import { useState, useEffect, useRef, FormEvent } from 'react';
import { useNavigate, Link } from 'react-router';
import { useAuthStore } from '../store/authStore';
import { getValidRedirect, getAppNameFromRedirect } from '../lib/redirect';
import { leavePage } from '../lib/leavePage';
import {
  embeddedAuthEnabled,
  loginWithPassword,
  verifyEmailCode,
} from '../lib/workosAuth';
import InformConstraintsModal from '../components/InformConstraintsModal';
import { signupRedesignEnabled } from '../lib/signupFlag';
import AuthShell from '../components/AuthShell';

const API_BASE = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL}/api`
  : '/api';

/**
 * allowClassic — break-glass. The /login/classic route posts the form to the
 * classic Supabase sign-in instead of the embedded WorkOS one.
 *
 * Every sign-in path here sets the accounts API's httpOnly `.empowered.vote`
 * cookie before it returns a token: embedded WorkOS sets `ev_wos_session`,
 * classic sets `ev_session`. That cookie is how a feature app knows the visitor
 * after the redirect (audit F6-04/F6-05). The hosted AuthKit redirect (a
 * `?code=` return leg) was removed on 2026-11-30: its session lived in the
 * AuthKit SDK and set no API cookie, so the visitor would have arrived at the
 * app signed out. With it gone, the form always shows.
 */
export default function Login({ allowClassic = false }: { allowClassic?: boolean }) {
  const navigate = useNavigate();
  const { setAuth, accessToken, isAuthenticated, isLoading } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [signupModalOpen, setSignupModalOpen] = useState(false);
  const [showUnverifiedResend, setShowUnverifiedResend] = useState(false);
  const [resendSent, setResendSent] = useState(false);

  // Embedded WorkOS flow (flag-gated): a pending status from
  // loginWithPassword switches the card to this on-page code step instead of
  // the hosted AuthKit redirect.
  const [codeStep, setCodeStep] = useState(false);
  const [code, setCode] = useState('');
  const [codeResent, setCodeResent] = useState(false);

  const validRedirect = getValidRedirect();
  const appName = validRedirect ? getAppNameFromRedirect(validRedirect) : null;
  const ssoHandledRef = useRef(false);

  const signupHref = validRedirect
    ? `/signup?redirect=${encodeURIComponent(validRedirect)}`
    : '/signup';

  const informSignupHref = validRedirect
    ? `/signup/inform?redirect=${encodeURIComponent(validRedirect)}`
    : '/signup/inform';

  const forgotHref = email
    ? `/forgot-password?email=${encodeURIComponent(email)}`
    : '/forgot-password';

  // Shared post-login continuation for both flows: hydrate identity, keep
  // the token in memory (never browser storage — audit F6-04), honor a validated redirect target or land on /profile.
  async function finishLogin(token: string, redirectTarget: string | null, fallbackEmail = '') {
    const meRes = await fetch(`${API_BASE}/account/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!meRes.ok) {
      throw new Error('Failed to load account information.');
    }

    const meData = await meRes.json();

    setAuth(token, {
      id: meData.id ?? '',
      email: meData.email ?? fallbackEmail,
      isAdmin: meData.is_admin ?? false,
      tier: meData.tier ?? 'inform',
      completedOnboarding: meData.completed_onboarding ?? false,
    });

    // The token stays in memory (the auth store). Never browser storage: audit F6-04.

    // After login, honor an explicit (validated) redirect target; otherwise
    // navigate to /profile on the CURRENT origin. Previously this hard-coded
    // https://login.empowered.vote/profile, which threw users who logged in on
    // another origin (e.g. accounts.empowered.vote) off-origin — their
    // just-saved session lived in this origin's storage, not login's, so they
    // landed logged-out and had to sign in a second time.
    if (redirectTarget) {
      // The plain target, never `#access_token=`: the app restores sign-in
      // from the shared cookie, and page analytics recorded the address with
      // the token in it (audit F6-05).
      leavePage(redirectTarget);
    } else {
      navigate('/profile');
    }
  }

  // Silent cross-app SSO + already-signed-in handoff. Reuses the session App
  // bootstrap already restored (a second /session call here would race the
  // cookie rotation and could sign the user out). Once bootstrap resolves: if
  // signed in, send the visitor on to the requesting feature app (the plain
  // address; the app reads the same cookie), or land on /profile. Break-glass
  // never auto-continues.
  useEffect(() => {
    if (isLoading || allowClassic || ssoHandledRef.current) return;
    if (!isAuthenticated || !accessToken) return; // signed out → show the form
    ssoHandledRef.current = true;
    if (validRedirect) {
      leavePage(validRedirect);
    } else {
      navigate('/profile', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, isAuthenticated, accessToken]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const loginRes = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!loginRes.ok) {
        const body = await loginRes.json().catch(() => ({ message: 'Login failed' }));
        if (body.code === 'EMAIL_NOT_VERIFIED') {
          setShowUnverifiedResend(true);
        }
        throw new Error(body.message || body.error || 'Login failed');
      }

      const loginData = await loginRes.json();
      await finishLogin(loginData.access_token, validRedirect, email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      setIsSubmitting(false);
    }
  }

  // Embedded WorkOS flow: the classic form posts here instead of handleSubmit
  // when embeddedAuthEnabled. A pending status (email verification or MFA)
  // switches to the code step rather than treating it as a failure.
  async function handleEmbeddedSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await loginWithPassword(email, password);
      if (result.status === 'authenticated') {
        await finishLogin(result.token, validRedirect, email);
      } else if (result.status === 'email_verification_required') {
        setCodeStep(true);
      } else {
        // mfa_required: the code step calls verify-email, which uses the
        // email-verification grant and cannot satisfy an MFA challenge —
        // advancing there would just fail on submit. MFA sign-in isn't wired
        // up yet, so stop here with an explanation instead.
        setError("Multi-factor sign-in isn't available yet. Please contact support.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCodeSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const token = await verifyEmailCode(code);
      await finishLogin(token, validRedirect, email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setIsSubmitting(false);
    }
  }

  // Re-run sign-in to have WorkOS issue a fresh code (and a fresh pending
  // cookie) when the first didn't arrive or expired.
  async function handleResendCode() {
    setError(null);
    setCodeResent(false);
    try {
      await loginWithPassword(email, password);
      setCodeResent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend the code');
    }
  }

  async function handleResendConfirmation() {
    await fetch(`${API_BASE}/auth/resend-confirmation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    }).catch(() => {});
    setResendSent(true);
  }

  // While bootstrap is still resolving the session — or we're about to hand an
  // existing one back — show a brief notice instead of flashing the form.
  // Break-glass always shows the form.
  const showResolving =
    !allowClassic && (isLoading || (isAuthenticated && !!accessToken));
  if (showResolving) {
    return (
      <AuthShell>
        <p className="text-sm text-center text-gray-500 dark:text-gray-400">One moment…</p>
      </AuthShell>
    );
  }

  return (
    <>
    <AuthShell heading={codeStep ? 'Enter your code' : 'Log in'}>
      <div className="space-y-5">

        {appName && (
          <div className="p-3 bg-ev-teal/10 dark:bg-ev-teal-light/10 border border-ev-teal/20 dark:border-ev-teal-light/20 rounded-xl text-sm text-ev-teal dark:text-ev-teal-light text-center">
            You'll be returned to {appName} after logging in
          </div>
        )}

        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-xl text-red-700 dark:text-ev-red text-sm space-y-2">
            <p>{error}</p>
            {showUnverifiedResend && (
              resendSent
                ? <p className="text-green-700 dark:text-green-400 font-medium">Confirmation email sent — check your inbox.</p>
                : <button type="button" onClick={handleResendConfirmation} className="underline font-medium hover:no-underline">
                    Resend confirmation email
                  </button>
            )}
          </div>
        )}

        {!codeStep && (
        <form onSubmit={embeddedAuthEnabled && !allowClassic ? handleEmbeddedSubmit : handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              className="w-full px-4 py-3 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-ev-teal dark:focus:ring-ev-teal-light focus:border-transparent"
            />
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Password
              </label>
              <Link to={forgotHref} className="text-xs text-ev-teal dark:text-ev-teal-light hover:underline">
                Forgot your password?
              </Link>
            </div>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="w-full px-4 py-3 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-ev-teal dark:focus:ring-ev-teal-light focus:border-transparent"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 px-4 bg-ev-teal dark:bg-ev-teal-light hover:bg-ev-teal/90 dark:hover:bg-ev-teal-light/90 disabled:opacity-60 text-white dark:text-ev-black font-semibold rounded-xl text-sm transition-colors"
          >
            {isSubmitting ? 'Logging in…' : 'Log in'}
          </button>
        </form>
        )}

        {codeStep && (
        <form onSubmit={handleCodeSubmit} className="space-y-4">
          <div>
            <label htmlFor="code" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              Verification code
            </label>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-1.5">
              Enter the 6-digit verification code to continue.
            </p>
            <input
              id="code"
              type="text"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              minLength={6}
              maxLength={6}
              pattern="[0-9]{6}"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className="w-full px-4 py-3 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-ev-teal dark:focus:ring-ev-teal-light focus:border-transparent text-center tracking-[0.5em]"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 px-4 bg-ev-teal dark:bg-ev-teal-light hover:bg-ev-teal/90 dark:hover:bg-ev-teal-light/90 disabled:opacity-60 text-white dark:text-ev-black font-semibold rounded-xl text-sm transition-colors"
          >
            {isSubmitting ? 'Verifying…' : 'Verify'}
          </button>

          <div className="text-center">
            <button type="button" onClick={handleResendCode} className="text-xs text-ev-teal dark:text-ev-teal-light hover:underline">
              Resend code
            </button>
            {codeResent && (
              <p className="mt-1 text-xs text-green-700 dark:text-green-400">A new code is on its way.</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => { setCodeStep(false); setCode(''); setError(null); setCodeResent(false); }}
            className="w-full text-center text-xs text-ev-teal dark:text-ev-teal-light hover:underline"
          >
            Back to email and password
          </button>
        </form>
        )}

        <div className="space-y-3 pt-2">
          {signupRedesignEnabled ? (
            // D30: "Create an Account" is a plain link to the entry screen, carrying ?redirect=. The modal and the
            // "Have an invite code?" line are gone with the flag on.
            <Link
              to={signupHref}
              className="block w-full text-center py-3 px-4 bg-ev-yellow hover:bg-ev-yellow/90 text-ev-black font-semibold rounded-xl text-sm transition-colors"
            >
              Create an Account
            </Link>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setSignupModalOpen(true)}
                className="w-full py-3 px-4 bg-ev-yellow hover:bg-ev-yellow/90 text-ev-black font-semibold rounded-xl text-sm transition-colors"
              >
                Create an Account
              </button>
              <p className="text-center text-xs text-gray-600 dark:text-gray-400">
                Have an invite code?{' '}
                <Link to={signupHref} className="text-ev-teal dark:text-ev-teal-light hover:underline font-medium">
                  Create a Connected Account
                </Link>
              </p>
            </>
          )}
        </div>

        <p className="text-center text-xs text-gray-500 dark:text-gray-400">
          <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
        </p>
      </div>
    </AuthShell>

      <InformConstraintsModal
        open={signupModalOpen}
        onClose={() => setSignupModalOpen(false)}
        onContinue={() => {
          setSignupModalOpen(false);
          navigate(informSignupHref);
        }}
        onUseInviteCode={() => {
          setSignupModalOpen(false);
          navigate(signupHref);
        }}
      />
    </>
  );
}
