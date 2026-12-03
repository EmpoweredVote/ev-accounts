import { useEffect } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { getValidRedirect } from '../../lib/redirect';
import { leavePage } from '../../lib/leavePage';
import { peekCapturedCode } from '../../lib/signupCode';
import { useAuthStore } from '../../store/authStore';
import EntryPage from './EntryPage';

/**
 * `/signup` (D38). A link with a code skips the entry screen. A signed-in person without a code has no use for it.
 *   code in the link          -> /signup/connect (the code is already in memory; it left the address bar at load)
 *   signed in, no code        -> the redirect target, or /profile
 *   otherwise                 -> the entry screen
 */
export default function SignupRoute() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useAuthStore();
  const redirect = getValidRedirect();
  const hasCode = Boolean(peekCapturedCode());

  useEffect(() => {
    if (isLoading || hasCode) return;
    if (isAuthenticated) {
      if (redirect) leavePage(redirect);
      else navigate('/profile', { replace: true });
    }
  }, [isLoading, isAuthenticated, hasCode, redirect, navigate]);

  if (hasCode) return <Navigate to={`/signup/connect${redirect ? `?redirect=${encodeURIComponent(redirect)}` : ''}`} replace />;
  if (isLoading || isAuthenticated) return null;
  return <EntryPage />;
}
