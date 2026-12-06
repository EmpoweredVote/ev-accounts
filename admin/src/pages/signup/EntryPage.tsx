import { Link } from 'react-router';
import AuthShell from '../../components/AuthShell';
import { getAppNameFromRedirect, getValidRedirect } from '../../lib/redirect';
import { COPY } from './copy';
import { LINK_CLASS, StepHeading } from './ui';

/** `/signup` (D30): two cards, Inform first, Connect second, "Sign in" below. No "Request access" (D33). */
export default function EntryPage() {
  const redirect = getValidRedirect();
  const appName = redirect ? getAppNameFromRedirect(redirect) : null;
  const q = redirect ? `?redirect=${encodeURIComponent(redirect)}` : '';
  const c = COPY.entry;
  const button = 'block w-full text-center py-3 px-4 bg-ev-yellow hover:bg-ev-yellow/90 text-ev-black font-semibold rounded-xl text-sm transition-colors';

  return (
    <AuthShell width="md">
      <div className="space-y-5">
        <StepHeading heading={c.heading} />
        <p className="text-sm text-gray-600 dark:text-gray-400 text-center">{c.intro}</p>
        {appName && (
          <p className="p-3 bg-ev-teal/10 border border-ev-teal/20 rounded-xl text-sm text-ev-teal dark:text-ev-teal-light text-center">
            You'll be returned to {appName} after signing up.
          </p>
        )}
        <section aria-labelledby="card-inform" className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
          <h2 id="card-inform" className="font-semibold text-gray-900 dark:text-white">{c.informTitle}</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">{c.informBody}</p>
          <Link to={`/signup/inform${q}`} className={button}>{c.informButton}</Link>
        </section>
        <section aria-labelledby="card-connect" className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
          <h2 id="card-connect" className="font-semibold text-gray-900 dark:text-white">{c.connectTitle}</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">{c.connectBody}</p>
          <p className="text-sm text-gray-600 dark:text-gray-400">{c.connectNote}</p>
          <Link to={`/signup/connect${q}`} className={button}>{c.connectButton}</Link>
        </section>
        <p className="text-center text-sm text-gray-600 dark:text-gray-400">
          Already have an account? <Link to={`/login${q}`} className={LINK_CLASS}>Sign in</Link>
        </p>
        <p className="text-center text-xs text-gray-500 dark:text-gray-400"><Link to="/privacy" className="hover:underline">Privacy Policy</Link></p>
      </div>
    </AuthShell>
  );
}
