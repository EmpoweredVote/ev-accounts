import { Link } from 'react-router';

/**
 * The "Join Connect" card at the bottom of the Inform profile (D34). Shown to Inform accounts only (the caller
 * decides). No "Request access" (D33). The button opens the code screen while signed in; the code is not
 * remembered (D22), so the person types it here.
 */
export default function JoinConnectCard() {
  return (
    <section aria-labelledby="join-connect-heading" className="w-full md:w-[30.5rem] rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 space-y-3">
      <h2 id="join-connect-heading" className="text-lg font-semibold text-gray-900 dark:text-white">Join Connect</h2>
      <p className="text-sm text-gray-600 dark:text-gray-400">
        Connect lets you post, comment and appear on leaderboards, under a public name that isn't your real name.
        It is invite only for now.
      </p>
      <p className="text-sm text-gray-600 dark:text-gray-400">You keep your answers, XP and gems.</p>
      <Link
        to="/signup/connect"
        className="block w-full text-center py-3 px-4 bg-ev-yellow hover:bg-ev-yellow/90 text-ev-black font-semibold rounded-xl text-sm transition-colors"
      >
        I have an invite code
      </Link>
    </section>
  );
}
