import { Routes, Route, Navigate } from 'react-router';
import { lazy, Suspense, useEffect } from 'react';
import { AuthGuard } from './components/AuthGuard';
import { OnboardingGuard } from './components/OnboardingGuard';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import WelcomeScreen from './pages/WelcomeScreen';
import DashboardPage from './pages/DashboardPage';
import ProfilePage from './pages/ProfilePage';
import OnboardingPage from './pages/onboarding/OnboardingPage';
import UpdateLocationPage from './pages/settings/UpdateLocationPage';
import { useAuthStore } from './store/authStore';
import { bootstrapAuth } from './lib/session';
import { workosEnabled, hasWorkosSession, embeddedAuthEnabled } from './lib/workosAuth';
import ContributorLayout from './pages/contributor/ContributorLayout';
import ContributorDashboard from './pages/contributor/ContributorDashboard';
import CompassEditorPage from './pages/contributor/CompassEditorPage';
import CampaignManagerPage from './pages/contributor/CampaignManagerPage';
import EssentialsEditorPage from './pages/contributor/EssentialsEditorPage';

// Local dev only (security audit F6-04): the hub never redirects to localhost,
// so a dev-only page signs in through the /api proxy, which stores the session
// cookie for localhost. A production build has import.meta.env.DEV === false,
// so this import and its route are compiled out.
const DevSignInPage = import.meta.env.DEV ? lazy(() => import('./dev/DevSignInPage')) : null;

function App() {
  const { clearAuth, accessToken } = useAuthStore();

  useEffect(() => {
    // SECURITY: this app deliberately does NOT accept an access token from its
    // own URL hash, and must not be changed to.
    //
    // A URL fragment carries no proof of who put it there, so accepting one
    // lets a link decide who you are signed in as. A link of the form
    //   https://app.empowered.vote/#access_token=<a token the sender holds>
    // would silently sign the visitor into the SENDER's account, and anything
    // they then entered — home address, compass answers, stances — would be
    // written into an account that person can read at will.
    //
    // Nothing needs it here. This app gets its session from the ev_session
    // cookie via the start-up session check below (lib/session.ts), which is same-site to the API and
    // is the documented mechanism (docs/INTEGRATION-GUIDE-v2.md 3.3). The one
    // caller that used to hand a token to this app in a fragment — the
    // contributor role links on the admin Profile page — was changed to a plain
    // link in the same commit.
    //
    // Partner apps on other domains still use the documented fragment handoff.
    // That is a separate question from this app, which shares a domain with the
    // login and therefore shares the cookie.
    //
    // Strip a token someone put there anyway, so it does not linger in the
    // address bar, history or a shared link. Only touch the hash when it
    // carries a token, so ordinary #anchor links keep working.
    if (window.location.hash.includes('access_token=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    // Restore the sign-in from the session cookie. The token is held in memory
    // only (security audit F6-04); see lib/session.ts. Only a 401 from the
    // session check signs the visitor out — a server or network failure does not.
    void bootstrapAuth();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cross-app logout sync — detect ev_session cookie cleared by another app
  useEffect(() => {
    if (!accessToken) return;
    // WorkOS sessions have no ev_session cookie — polling would 401 and force
    // a logout every 60s. The AuthKit SDK owns that session's lifecycle. An
    // embedded session is the exception: it IS cookie-backed (ev_wos_session,
    // read by GET /api/auth/session — Task 6), so the poll below works for it
    // and must not be skipped just because hasWorkosSession() is also true
    // for embedded logins (see workosAuth.ts markWorkosSession).
    if (workosEnabled && hasWorkosSession() && !embeddedAuthEnabled) return;

    const API_URL = import.meta.env.VITE_API_URL || '';
    const SESSION_URL = `${API_URL}/api/auth/session`;

    const poll = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await fetch(SESSION_URL, { credentials: 'include' });
        if (res.status === 401) {
          clearAuth();
        } else if (res.ok) {
          const data = await res.json() as { access_token: string; refresh_token: string };
          if (data.access_token && data.access_token !== accessToken) {
            useAuthStore.setState({ accessToken: data.access_token });
          }
        }
      } catch {
        // Network error — don't log out (transient failure)
      }
    };

    const id = setInterval(poll, 60_000);
    return () => clearInterval(id);
  }, [accessToken, clearAuth]);

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      {/* Break-glass: classic Supabase form, always shown, unadvertised (0002). */}
      <Route path="/login/classic" element={<LoginPage allowClassic />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/welcome" element={<WelcomeScreen />} />
      {DevSignInPage && (
        <Route
          path="/dev-sign-in"
          element={
            <Suspense fallback={null}>
              <DevSignInPage />
            </Suspense>
          }
        />
      )}

      {/* Authenticated */}
      <Route element={<AuthGuard />}>

        {/* Onboarding — accessible to connected users regardless of onboarding state */}
        <Route path="/onboarding" element={<OnboardingPage />} />

        {/* Requires completed onboarding for connected/empowered users */}
        <Route element={<OnboardingGuard />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/settings/location" element={<UpdateLocationPage />} />
          <Route path="/contributor" element={<ContributorLayout />}>
            <Route index element={<ContributorDashboard />} />
            <Route path="compass-editor" element={<CompassEditorPage />} />
            <Route path="campaign-manager" element={<CampaignManagerPage />} />
            <Route path="essentials-editor" element={<EssentialsEditorPage />} />
          </Route>
        </Route>

      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
