import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { embeddedAuthEnabled, loginWithPassword } from '../../lib/workosAuth';
import PasswordRequirements from '../../components/PasswordRequirements';
import { COPY } from './copy';
import { BUTTON_CLASS, ErrorBox, INPUT_CLASS, Label, LINK_CLASS, StepHeading } from './ui';

const API_BASE = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api';

export type AccountStepResult =
  | { kind: 'verify'; email: string; password: string }
  | { kind: 'authenticated'; email: string; token: string };

interface Props {
  heading: string;
  intro: string;
  submitLabel: string;
  step: { n: number; total: number };
  /** "You'll be returned to X after signing up." */
  appName: string | null;
  /** Where "Sign in" goes (carries ?redirect=). Null hides the line. */
  signInHref: string | null;
  /** Typed values survive Back (held by the parent, in page memory only). */
  initial?: { email: string; password: string };
  onDone: (r: AccountStepResult) => void;
}

/**
 * Email and password (Inform screen 1, Connect screen 2). Creates the login through POST /api/auth/signup, which
 * with the flag on takes email + password only. "Already started" (409) signs in on THIS screen (D22 case 3), so
 * page memory, and with it any invite code, is not lost.
 */
export default function AccountStep({ heading, intro, submitLabel, step, appName, signInHref, initial, onDone }: Props) {
  const [email, setEmail] = useState(initial?.email ?? '');
  const [password, setPassword] = useState(initial?.password ?? '');
  const [confirm, setConfirm] = useState(initial?.password ?? '');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);

  async function afterAuth(): Promise<void> {
    const result = await loginWithPassword(email, password);
    if (result.status === 'authenticated') onDone({ kind: 'authenticated', email, token: result.token });
    else if (result.status === 'email_verification_required') onDone({ kind: 'verify', email, password });
    else setError("Multi-factor sign-in isn't available yet. Please contact support.");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) { setError('Passwords do not match'); return; }
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Email and password only (D2). The embedded flow sends its code from the sign-in call below.
        body: JSON.stringify({ email, password, defer_verification_email: embeddedAuthEnabled }),
      });
      if (res.status === 201) { await afterAuth(); return; }
      const body = await res.json().catch(() => ({}));
      if (res.status === 409) { setStarted(true); return; }
      if (res.status === 429) throw new Error('Too many requests — please try again in a few minutes');
      throw new Error(body.message ?? 'An unexpected error occurred');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      setBusy(false);
    }
  }

  async function handleSignInToFinish() {
    setError(null);
    setBusy(true);
    try { await afterAuth(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Sign-in failed'); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      <StepHeading heading={heading} step={step} />
      <p className="text-sm text-gray-600 dark:text-gray-400">{intro}</p>
      {appName && (
        <p className="p-3 bg-ev-teal/10 border border-ev-teal/20 rounded-xl text-sm text-ev-teal dark:text-ev-teal-light text-center">
          You'll be returned to {appName} after signing up.
        </p>
      )}
      {started && (
        <div className="space-y-3">
          <ErrorBox>{COPY.startedAlready}</ErrorBox>
          <button type="button" disabled={busy} onClick={handleSignInToFinish} className={BUTTON_CLASS}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </div>
      )}
      {error && <ErrorBox>{error}</ErrorBox>}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label htmlFor="su-email">Email</Label>
          <input id="su-email" type="email" required autoComplete="email" inputMode="email" value={email}
            onChange={(e) => { setEmail(e.target.value); setStarted(false); }} placeholder="you@example.org" className={INPUT_CLASS} />
        </div>
        <div>
          <div className="flex justify-between items-center mb-1.5">
            <label htmlFor="su-password" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Password</label>
            <button type="button" aria-pressed={show} onClick={() => setShow((v) => !v)} className="text-xs text-ev-teal dark:text-ev-teal-light hover:underline">
              {show ? 'Hide password' : 'Show password'}
            </button>
          </div>
          <input id="su-password" type={show ? 'text' : 'password'} required minLength={8} autoComplete="new-password" value={password}
            onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" className={INPUT_CLASS} />
          <PasswordRequirements password={password} />
        </div>
        <div>
          <Label htmlFor="su-confirm">Confirm password</Label>
          <input id="su-confirm" type={show ? 'text' : 'password'} required minLength={8} autoComplete="new-password" value={confirm}
            onChange={(e) => setConfirm(e.target.value)} placeholder="Repeat your password" className={INPUT_CLASS} />
        </div>
        <button type="submit" disabled={busy} className={BUTTON_CLASS}>{busy && !started ? 'Creating account…' : submitLabel}</button>
      </form>

      {signInHref && (
        <p className="text-center text-sm text-gray-600 dark:text-gray-400">
          Already have an account? <Link to={signInHref} className={LINK_CLASS}>Sign in</Link>
        </p>
      )}
      <p className="text-center text-xs text-gray-500 dark:text-gray-400"><Link to="/privacy" className="hover:underline">Privacy Policy</Link></p>
    </div>
  );
}
