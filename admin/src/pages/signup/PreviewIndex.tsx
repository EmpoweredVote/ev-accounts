import { Link } from 'react-router';
import AuthShell from '../../components/AuthShell';
import { useAuthStore } from '../../store/authStore';
import { previewState } from '../../lib/signupPreviewMock';

/**
 * `/signup/preview` — development only. A list of every screen with the demo values that reach each state.
 * Not routed in production (App.tsx checks import.meta.env.DEV).
 */
export default function PreviewIndex() {
  function signInAs(tier: 'inform' | 'connected') {
    previewState.tier = tier;
    previewState.signedIn = true;
    previewState.displayName = tier === 'connected' ? 'SwiftCedarOtter' : null;
    useAuthStore.getState().setAuth('PREVIEW-TOKEN', {
      id: 'preview-user', email: 'demo.person@example.org', isAdmin: false, tier, completedOnboarding: true,
    });
  }
  const link = 'text-ev-teal dark:text-ev-teal-light hover:underline font-medium';
  return (
    <AuthShell width="md" heading="Sign-up redesign: preview">
      <div className="space-y-5 text-sm text-gray-700 dark:text-gray-300">
        <p>Development only. A fake server answers, nothing is saved. Reload the page to start over.</p>
        <section>
          <h2 className="font-semibold">Screens (signed out)</h2>
          <ul className="list-disc list-inside space-y-1">
            <li><Link className={link} to="/signup">Entry screen</Link></li>
            <li><Link className={link} to="/signup/inform">Inform sign-up (2 steps)</Link></li>
            <li><Link className={link} to="/signup/connect">Connect sign-up (5 steps)</Link></li>
            <li><Link className={link} to="/login?redirect=https%3A%2F%2Fcompass.empowered.vote%2F">Login, with a return address</Link></li>
          </ul>
          <p className="mt-2 text-xs">A code link (the code leaves the address bar at once): open
            {' '}<code>/signup?code=GOOD-1234</code> in the address bar.</p>
        </section>
        <section>
          <h2 className="font-semibold">Upgrade path and profile (signed in)</h2>
          <ul className="list-disc list-inside space-y-1">
            <li><Link className={link} onClick={() => signInAs('inform')} to="/profile">Sign in as a demo Inform account, open the profile</Link></li>
            <li><Link className={link} onClick={() => signInAs('inform')} to="/signup/connect">Sign in as a demo Inform account, open the upgrade (3 steps)</Link></li>
            <li><Link className={link} onClick={() => signInAs('connected')} to="/profile">Sign in as a demo Connect account, open the profile</Link></li>
          </ul>
        </section>
        <section>
          <h2 className="font-semibold">Demo codes</h2>
          <p><code>GOOD-1234</code> accepted · <code>USED-1234</code> already used · <code>OLDD-1234</code> expired ·
            {' '}<code>NONE-1234</code> not found · <code>SELF-1234</code> your own code (signed in only) ·
            {' '}<code>RACE-1234</code> accepted, then "someone used it first" at the last step.</p>
        </section>
        <section>
          <h2 className="font-semibold">Demo address and name words</h2>
          <p>Address containing <code>po box</code>, <code>nowhere</code> or <code>down</code> gives the three address errors;
            {' '}<code>rural</code> is found but in no district. A public name containing <code>taken</code> is taken,
            {' '}<code>badword</code> is blocked. A legal name containing <code>vaultfail</code> makes the vault fail
            ("we saved nothing"). The email <code>started@example.org</code> shows "already started". Any 6 digits verify the email.</p>
        </section>
      </div>
    </AuthShell>
  );
}
