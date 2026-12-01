/**
 * LOCAL DEVELOPMENT ONLY (security audit F6-04). App.tsx loads this page behind
 * `import.meta.env.DEV`, so a production build never contains it.
 *
 * The hub (login.empowered.vote) never redirects to localhost, so a dev server
 * signs in here instead: the form posts to the accounts API through the dev
 * `/api` proxy (vite.config.ts), which stores the session cookie for localhost.
 * Then it goes back to `?redirect=` (same origin only), and start-up restores
 * the session from that cookie like it does in production. The token is not
 * kept from the reply and is written nowhere.
 *
 * Same flow as ev-ui's DevSignIn (`@empoweredvote/ev-ui/dev-sign-in`); this app
 * does not depend on ev-ui (its @floating-ui peer clashes with headlessui's).
 */
import { useState, type FormEvent } from 'react';
import { AuthCard } from '../components/AuthCard';
import { AuthInput } from '../components/AuthInput';
import { AuthPageLayout } from '../components/AuthPageLayout';
import { PrimaryButton } from '../components/PrimaryButton';

function returnUrl(): string {
  const raw = new URLSearchParams(window.location.search).get('redirect');
  if (!raw) return '/';
  try {
    const url = new URL(raw, window.location.origin);
    return url.origin === window.location.origin ? url.href : '/';
  } catch {
    return '/';
  }
}

async function post(path: string, body: unknown) {
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    status?: string;
    message?: string;
  };
  return { res, data };
}

export default function DevSignInPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [codeStep, setCodeStep] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = (fn: () => Promise<void>) => async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  const done = () => window.location.replace(returnUrl());

  const signIn = run(async () => {
    const { res, data } = await post('/auth/workos/authenticate', { email, password });
    if (res.status === 401) throw new Error(data.message || 'Invalid email or password');
    if (!res.ok) throw new Error(data.message || 'Sign-in failed');
    if (data.access_token) return done();
    if (data.status === 'email_verification_required') return setCodeStep(true);
    throw new Error("Multi-factor sign-in isn't available yet.");
  });

  const verify = run(async () => {
    const { res, data } = await post('/auth/workos/verify-email', { code });
    if (!res.ok || !data.access_token) throw new Error(data.message || 'Verification failed');
    done();
  });

  return (
    <AuthPageLayout>
      <p className="mb-3 rounded-xl border border-orange-300 bg-orange-50 px-3 py-2 text-center text-xs text-orange-800" role="note">
        Local development: you are signing in to your real Empowered Vote account from this computer.
      </p>
      <AuthCard>
        <h1 className="text-xl font-bold text-white text-center">Sign in</h1>
        {error && <p className="rounded-xl border border-red-800 bg-red-950 p-3 text-sm text-red-300">{error}</p>}
        {codeStep ? (
          <form onSubmit={verify} className="space-y-4">
            <p className="text-sm text-gray-400">We emailed you a code. Enter it to finish signing in.</p>
            <AuthInput label="Code" value={code} onChange={setCode} autoComplete="one-time-code" required autoFocus />
            <PrimaryButton type="submit" disabled={busy}>
              {busy ? 'Checking…' : 'Verify'}
            </PrimaryButton>
          </form>
        ) : (
          <form onSubmit={signIn} className="space-y-4">
            <AuthInput label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" required autoFocus />
            <AuthInput label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" required />
            <PrimaryButton type="submit" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </PrimaryButton>
          </form>
        )}
      </AuthCard>
    </AuthPageLayout>
  );
}
