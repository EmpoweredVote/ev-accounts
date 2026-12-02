import { useState } from 'react';
import { useNavigate } from 'react-router';
import AuthShell from '../../components/AuthShell';
import { getAppNameFromRedirect, getValidRedirect } from '../../lib/redirect';
import { leavePage } from '../../lib/leavePage';
import { hydrateAccount } from '../../lib/signupSession';
import AccountStep, { type AccountStepResult } from './AccountStep';
import VerifyStep from './VerifyStep';
import { COPY } from './copy';

/**
 * Inform sign-up (D31): email and password -> email code -> straight on. Two screens, "Step N of 2", no done
 * screen. Connect is NOT mentioned here (D32). No name is asked or stored (D2).
 */
export default function InformFlow() {
  const navigate = useNavigate();
  const redirect = getValidRedirect();
  const appName = redirect ? getAppNameFromRedirect(redirect) : null;
  const signInHref = redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : '/login';
  const [pending, setPending] = useState<{ email: string; password: string } | null>(null);
  const [typed, setTyped] = useState<{ email: string; password: string } | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  async function finish(token: string, email: string) {
    try {
      await hydrateAccount(token, email);
      if (redirect) leavePage(redirect);
      else navigate('/profile');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load account information.');
    }
  }

  function onAccount(r: AccountStepResult) {
    if (r.kind === 'authenticated') void finish(r.token, r.email);
    else { setTyped({ email: r.email, password: r.password }); setPending({ email: r.email, password: r.password }); }
  }

  return (
    <AuthShell width="md">
      {error && <p role="alert" className="mb-3 text-sm text-red-700 dark:text-ev-red">{error}</p>}
      {pending ? (
        <VerifyStep
          email={pending.email} password={pending.password} step={{ n: 2, total: 2 }}
          onVerified={(t) => void finish(t, pending.email)} onBack={() => setPending(null)} backLabel="Back to email and password"
        />
      ) : (
        <AccountStep
          heading={COPY.inform.heading} intro={COPY.inform.intro} submitLabel={COPY.inform.submit}
          step={{ n: 1, total: 2 }} appName={appName} signInHref={signInHref} initial={typed} onDone={onAccount}
        />
      )}
    </AuthShell>
  );
}
