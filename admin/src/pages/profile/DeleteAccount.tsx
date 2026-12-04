import { useEffect, useId, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useNavigate } from 'react-router';
import { useAuthStore } from '../../store/authStore';
import { workosSignOut } from '../../lib/workosAuth';

const STAFF_TEXT = 'Staff accounts are deleted by an administrator.';
const GOODBYE = 'Your account has been deleted. We sent a confirmation to your email.';
const MISMATCH = "That doesn't match your public name.";
const FAILED = 'Something went wrong. Reload the page and try again.';

/** Same rule as the server: a name ignores case and outer spaces; with no name, exactly DELETE. */
function matches(typed: string, publicName: string | null): boolean {
  if (publicName === null || publicName.trim() === '') return typed.trim() === 'DELETE';
  return typed.trim().toLowerCase() === publicName.trim().toLowerCase();
}

export function DeletedNotice() {
  useEffect(() => { useAuthStore.getState().clearAuth(); }, []);
  return (
    <div className="max-w-xl mx-auto px-4 py-16 text-center" role="status">
      <p className="text-base text-gray-900 dark:text-white">{GOODBYE}</p>
    </div>
  );
}

export default function DeleteAccount({
  publicName,
  isStaff,
}: {
  publicName: string | null;
  isStaff: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [staff, setStaff] = useState(false);
  const navigate = useNavigate();
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const linkRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const inFlight = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const hasName = publicName !== null && publicName.trim() !== '';

  useEffect(() => {
    if (!open && returnFocus.current) { returnFocus.current = false; linkRef.current?.focus(); }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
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
    if (inFlight.current || !matches(typed, publicName)) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/account/me/delete', { method: 'POST', body: JSON.stringify({ confirm: typed }) });
      // The server already cleared the session cookies; this ends the WorkOS session on this device.
      try { await workosSignOut(); } catch { /* ignore */ }
      // Auth is cleared by the goodbye page once it is on screen: clearing here would let AuthGuard
      // send the profile page to /login before the navigation lands.
      navigate('/account-deleted', { replace: true });
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'STAFF_ACCOUNT') { setOpen(false); setStaff(true); }
      else if (code === 'CONFIRM_MISMATCH') setError(MISMATCH);
      else setError(FAILED);
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (isStaff || staff) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">{STAFF_TEXT}</p>;
  }

  const ok = matches(typed, publicName);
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
            <p className="text-sm text-gray-600 dark:text-gray-300">
              This cannot be undone. We will erase your public name, your answers, your activity, your sign-in details and
              the private details you gave us. Your public name stays reserved for 90 days so nobody else can use it.
            </p>
            <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="space-y-4">
              <label className="block text-sm text-gray-700 dark:text-gray-200">
                {hasName ? 'Type your public name to confirm' : 'Type DELETE to confirm'}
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
          </div>
        </div>
      )}
    </>
  );
}
