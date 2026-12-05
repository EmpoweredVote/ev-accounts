import { useEffect, useId, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useLocation, useNavigate } from 'react-router';
import { useAuthStore } from '../../store/authStore';
import { workosSignOut } from '../../lib/workosAuth';
import AuthShell from '../../components/AuthShell';

const STAFF_TEXT = 'Staff accounts are deleted by an administrator.';
const BLOCKED_TEXT = "Your account can't be deleted from this page. Write to info@empowered.vote and we will delete it for you.";
const GOODBYE = 'Your account has been deleted. We sent a confirmation to your email.';
const GOODBYE_NO_EMAIL = 'Your account has been deleted.';
const PHRASE = 'delete my account';
const MISMATCH = 'Type "delete my account" to confirm.';
const TEXT_WITH_NAME =
  'This cannot be undone. We will erase your public name, your answers, your activity, your sign-in details and ' +
  'the private details you gave us. Your public name stays reserved for 90 days so nobody else can use it.';
const TEXT_NO_NAME = 'This cannot be undone. We will erase your account, your answers and your sign-in details.';
const FAILED = 'Something went wrong. Reload the page and try again.';

/** GET /account/me/delete-check: the server decides what the dialog asks for, so the two cannot disagree. */
interface DeleteCheck { hasPublicName: boolean; staff: boolean; blocked: boolean }

/** What the dialog shows: still asking, a message with no field, or the typed confirmation. */
type View = 'loading' | 'failed' | 'staff' | 'blocked' | 'confirm';

/** Same rule as the server (CONFIRM_PHRASE): "delete my account", ignoring case and extra spaces. Everyone types it. */
function matches(typed: string): boolean {
  return typed.trim().replace(/\s+/g, ' ').toLowerCase() === PHRASE;
}

/** The goodbye page. `emailSent: false` in the navigation state drops the email sentence; a direct visit keeps it. */
export function DeletedNotice() {
  const location = useLocation();
  const emailSent = (location.state as { emailSent?: boolean } | null)?.emailSent;
  useEffect(() => { useAuthStore.getState().clearAuth(); }, []);
  // AuthShell gives the page its own background: without it the dark theme drew white text on a white page.
  return (
    <AuthShell heading="Account deleted">
      <p className="text-sm text-center text-gray-600 dark:text-gray-300" role="status">
        {emailSent === false ? GOODBYE_NO_EMAIL : GOODBYE}
      </p>
    </AuthShell>
  );
}

export default function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>('loading');
  const [hasPublicName, setHasPublicName] = useState(false);
  const navigate = useNavigate();
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const linkRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const inFlight = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open && returnFocus.current) { returnFocus.current = false; linkRef.current?.focus(); }
  }, [open]);

  // Ask the server each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    let live = true;
    setView('loading');
    apiFetch<DeleteCheck>('/account/me/delete-check')
      .then((c) => {
        if (!live) return;
        setHasPublicName(c.hasPublicName === true);
        setView(c.staff ? 'staff' : c.blocked ? 'blocked' : 'confirm');
      })
      .catch(() => { if (live) setView('failed'); });
    return () => { live = false; };
  }, [open]);

  // Focus the field when there is one, otherwise the close button, so focus is always inside the dialog.
  useEffect(() => {
    if (!open) return;
    (inputRef.current ?? closeRef.current)?.focus();
  }, [open, view]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) { close(); return; }
      if (e.key !== 'Tab') return;
      const items = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('input, button')
        ?? []).filter((el) => !(el as HTMLInputElement).disabled);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !dialogRef.current?.contains(active))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (active === last || !dialogRef.current?.contains(active))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, busy]);

  function close() {
    setOpen(false);
    setTyped('');
    setError(null);
    returnFocus.current = true;
  }

  async function submit() {
    if (inFlight.current || view !== 'confirm' || !matches(typed)) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ deleted: boolean; emailSent?: boolean }>(
        '/account/me/delete', { method: 'POST', body: JSON.stringify({ confirm: typed }) });
      // The server already cleared the session cookies; this ends the WorkOS session on this device.
      try { await workosSignOut(); } catch { /* ignore */ }
      // Auth is cleared by the goodbye page once it is on screen: clearing here would let AuthGuard
      // send the profile page to /login before the navigation lands.
      navigate('/account-deleted', { replace: true, state: { emailSent: res?.emailSent !== false } });
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'STAFF_ACCOUNT') setView('staff');
      else if (code === 'ACCOUNT_DELETE_BLOCKED') setView('blocked');
      else if (code === 'CONFIRM_MISMATCH') setError(MISMATCH);
      else setError(FAILED);
      inFlight.current = false;
      setBusy(false);
    }
  }

  const ok = view === 'confirm' && matches(typed);
  const message =
    view === 'loading' ? 'Checking your account…'
    : view === 'failed' ? FAILED
    : view === 'staff' ? STAFF_TEXT
    : view === 'blocked' ? BLOCKED_TEXT
    : null;
  return (
    <>
      <button
        ref={linkRef}
        type="button"
        onClick={() => setOpen(true)}
        className="text-sm text-red-600 dark:text-red-400 hover:underline"
      >
        Delete my account
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="w-full max-w-md rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-6 space-y-4"
          >
            <h2 id={titleId} className="text-lg font-semibold text-gray-900 dark:text-white">Delete your account?</h2>
            {message !== null ? (
              <>
                <p className="text-sm text-gray-600 dark:text-gray-300" role={view === 'loading' ? 'status' : undefined}>{message}</p>
                <div className="flex justify-end">
                  <button
                    ref={closeRef}
                    type="button"
                    onClick={close}
                    className="text-sm px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200"
                  >
                    Close
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-gray-600 dark:text-gray-300">{hasPublicName ? TEXT_WITH_NAME : TEXT_NO_NAME}</p>
                <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="space-y-4">
                  <label className="block text-sm text-gray-700 dark:text-gray-200">
                    Type <strong>delete my account</strong> to confirm
                    <input
                      ref={inputRef}
                      type="text"
                      value={typed}
                      onChange={(e) => setTyped(e.target.value)}
                      autoComplete="off"
                      disabled={busy}
                      className="mt-1 block w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-gray-900 dark:text-white"
                    />
                  </label>
                  {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={close}
                      disabled={busy}
                      className="text-sm px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!ok || busy}
                      className="text-sm px-4 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Delete my account forever
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
