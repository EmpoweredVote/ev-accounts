import { useState, type FormEvent } from 'react';
import { loginWithPassword, verifyEmailCode } from '../../lib/workosAuth';
import { COPY } from './copy';
import { BUTTON_CLASS, ErrorBox, INPUT_CLASS, Label, StepHeading } from './ui';

interface Props {
  email: string;
  password: string;
  step: { n: number; total: number };
  onVerified: (token: string) => void;
  onBack: () => void;
  backLabel: string;
}

/** The 6-digit email code (Inform screen 2, Connect screen 3). One field, labelled with the address (D29). */
export default function VerifyStep({ email, password, step, onVerified, onBack, backLabel }: Props) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try { onVerified(await verifyEmailCode(code)); }
    catch (err) { setError(err instanceof Error ? err.message : 'Verification failed'); }
    finally { setBusy(false); }
  }

  async function resend() {
    setError(null);
    setResent(false);
    try { await loginWithPassword(email, password); setResent(true); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not resend the code'); }
  }

  return (
    <div className="space-y-5">
      <StepHeading heading={COPY.verify.heading} step={step} />
      <p className="text-sm text-gray-600 dark:text-gray-400">
        We sent a 6-digit code to <strong className="text-gray-900 dark:text-white">{email}</strong>. Enter it to finish.
      </p>
      {error && <ErrorBox>{error}</ErrorBox>}
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label htmlFor="su-code">Verification code</Label>
          <input id="su-code" type="text" required inputMode="numeric" autoComplete="one-time-code" minLength={6} maxLength={6}
            pattern="[0-9]{6}" aria-label={`Verification code sent to ${email}`} value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="123456"
            className={`${INPUT_CLASS} text-center tracking-[0.5em]`} />
        </div>
        <button type="submit" disabled={busy} className={BUTTON_CLASS}>{busy ? 'Verifying…' : 'Verify'}</button>
      </form>
      <div className="text-center space-y-2">
        <button type="button" onClick={resend} className="text-xs text-ev-teal dark:text-ev-teal-light hover:underline">Resend code</button>
        {resent && <p role="status" className="text-xs text-green-600 dark:text-green-400">A new code is on its way.</p>}
        <div>
          <button type="button" onClick={onBack} className="text-xs text-gray-500 dark:text-gray-400 hover:underline">{backLabel}</button>
        </div>
      </div>
    </div>
  );
}
