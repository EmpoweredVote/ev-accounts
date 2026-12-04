import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import AuthShell from '../../components/AuthShell';
import { getAppNameFromRedirect, getValidRedirect } from '../../lib/redirect';
import { leavePage } from '../../lib/leavePage';
import { clearCapturedCode, formatCodeInput, peekCapturedCode } from '../../lib/signupCode';
import { checkAddress, checkCode, checkName, finish, SignupApiError, suggestName, type CodeStatus } from '../../lib/signupApi';
import { hydrateAccount } from '../../lib/signupSession';
import { stateName, titleCasePlace } from '../../lib/usStates';
import { useAuthStore } from '../../store/authStore';
import AccountStep, { type AccountStepResult } from './AccountStep';
import VerifyStep from './VerifyStep';
import { COPY } from './copy';
import { Icon, ICON, TwoOfFour } from './icons';
import { BUTTON_CLASS, ErrorBox, ErrorText, Help, INPUT_CLASS, Label, LINK_CLASS, StepHeading } from './ui';

type Screen = 'code' | 'account' | 'verify' | 'who' | 'name' | 'done';
export type Variant = 'new' | 'upgrade';

/** The three step counters: new Connect sign-up 5, upgrade 3 (Inform sign-up is 2, in InformFlow). */
export function stepFor(variant: Variant, screen: Screen): { n: number; total: number } | undefined {
  if (screen === 'done') return undefined;
  const upgrade: Partial<Record<Screen, number>> = { code: 1, who: 2, name: 3 };
  const fresh: Partial<Record<Screen, number>> = { code: 1, account: 2, verify: 3, who: 4, name: 5 };
  const n = (variant === 'upgrade' ? upgrade : fresh)[screen];
  return n ? { n, total: variant === 'upgrade' ? 3 : 5 } : undefined;
}

function codeErrorText(status: Exclude<CodeStatus, 'ok'> | 'rate' | 'down'): string {
  return COPY.code.errors[status];
}

/**
 * Connect (D19-D27, D34): code + what Connect is -> email and password -> email code -> name and address ->
 * public name -> done. Signed in already (an Inform account, or after the email code) = the upgrade variant:
 * code -> name and address -> public name -> done, "Step N of 3".
 * Everything typed lives in this component's state (page memory) and nowhere else; nothing is stored until the
 * button on the public-name screen (D24).
 */
export default function ConnectFlow() {
  // Wait until the sign-in is restored. On a fresh page load (a link from an email) it starts as "loading"; starting
  // the flow then would check the code as signed out (a code locked to this account answers "reserved") and pick the
  // new-account path for a signed-in member. Found in the live test, 2026-12-04.
  const isLoading = useAuthStore((st) => st.isLoading);
  if (isLoading) return null;
  return <ConnectFlowReady />;
}

function ConnectFlowReady() {
  const navigate = useNavigate();
  const { accessToken, user, isAuthenticated, isLoading } = useAuthStore();
  const redirect = getValidRedirect();
  const appName = redirect ? getAppNameFromRedirect(redirect) : null;
  const q = redirect ? `?redirect=${encodeURIComponent(redirect)}` : '';

  // Fixed at the start: a person who verifies their email mid-flow is still on the five-step path.
  const [variant] = useState<Variant>(() => (useAuthStore.getState().isAuthenticated ? 'upgrade' : 'new'));
  const [screen, setScreen] = useState<Screen>('code');

  // typed values, kept in memory only
  const [code, setCode] = useState(() => formatCodeInput(peekCapturedCode() ?? ''));
  const [codeState, setCodeState] = useState<'idle' | 'checking' | 'accepted' | CodeStatus | 'rate' | 'down'>('idle');
  const [creds, setCreds] = useState<{ email: string; password: string } | undefined>(undefined);
  const [legalName, setLegalName] = useState('');
  const [address, setAddress] = useState('');
  const [place, setPlace] = useState<{ city: string; state: string } | null>(null);
  const [whoError, setWhoError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [suggested, setSuggested] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameOk, setNameOk] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [raceError, setRaceError] = useState<'used' | 'other' | null>(null);
  const [raceMsg, setRaceMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // True only between the email code and leaving name-and-address: the "Email verified" line shows once.
  const [justVerified, setJustVerified] = useState(false);
  const [result, setResult] = useState<{ displayName: string; city: string; state: string; matched: boolean; emailSent: boolean } | null>(null);

  const arrivedWithCode = useRef(Boolean(peekCapturedCode()));

  // Set the moment the account is made. The refreshed account then reports "connected", and without this the
  // effect below would send the person to /profile and skip the done screen (found in the browser, Phase 5).
  const finished = useRef(false);

  // A signed-in person who is not Inform has no use for this flow.
  useEffect(() => {
    if (finished.current) return;
    if (!isLoading && isAuthenticated && user && user.tier !== 'inform' && screen !== 'done') navigate('/profile', { replace: true });
  }, [isLoading, isAuthenticated, user, screen, navigate]);

  // Arrival by link: the code is already in memory (taken out of the address bar before first paint). Check it now.
  useEffect(() => {
    if (arrivedWithCode.current && code.length === 9) { arrivedWithCode.current = false; void runCodeCheck(code); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runCodeCheck(c: string): Promise<boolean> {
    setCodeState('checking');
    try {
      const status = await checkCode(c, accessToken);
      setCodeState(status === 'ok' ? 'accepted' : status);
      if (status === 'ok') clearCapturedCode();
      return status === 'ok';
    } catch (err) {
      setCodeState(err instanceof SignupApiError && err.code === 'RATE_LIMIT_EXCEEDED' ? 'rate' : 'down');
      return false;
    }
  }

  function afterCode() {
    // D38: signed in with a code goes straight to "Your name and address".
    setScreen(variant === 'upgrade' || isAuthenticated ? 'who' : 'account');
  }

  async function onCodeSubmit(e: FormEvent) {
    e.preventDefault();
    if (codeState === 'accepted') { afterCode(); return; }
    if (code.length !== 9) { setCodeState('not_found'); return; }
    if (await runCodeCheck(code)) afterCode();
  }

  function onAccount(r: AccountStepResult) {
    if (r.kind === 'authenticated') {
      void hydrateAccount(r.token, r.email).then(({ tier }) => {
        if (tier !== 'inform') navigate('/profile', { replace: true });
        else setScreen('who');
      });
    } else {
      setCreds({ email: r.email, password: r.password });
      setScreen('verify');
    }
  }

  async function onVerified(token: string) {
    await hydrateAccount(token, creds?.email ?? '');
    setJustVerified(true);
    setScreen('who');
  }

  // --- screen 4: address check -------------------------------------------------
  async function lookUpAddress(): Promise<boolean> {
    if (!accessToken || address.trim().length < 5) return false;
    try {
      const r = await checkAddress(address, accessToken);
      setPlace({ city: r.city, state: r.state });
      setWhoError(null);
      return true;
    } catch (err) {
      setPlace(null);
      const c = err instanceof SignupApiError ? err.code : 'GEOCODER_UNAVAILABLE';
      setWhoError((COPY.who.errors as Record<string, string>)[c] ?? COPY.who.errors.GEOCODER_UNAVAILABLE);
      return false;
    }
  }

  async function onWhoSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await lookUpAddress();
    setBusy(false);
    if (ok) await openNameScreen();
  }

  // --- screen 5: public name ---------------------------------------------------
  async function openNameScreen() {
    setJustVerified(false);
    setScreen('name');
    if (!name && accessToken) await suggest();
  }

  async function suggest() {
    if (!accessToken) return;
    setNameError(null);
    setNameOk(null);
    try {
      const s = await suggestName(accessToken);
      setName(s);
      setSuggested(s);
    } catch { setNameError(COPY.name.saveFailed); }
  }

  async function validateTyped() {
    if (!accessToken || !name) return;
    try {
      const status = await checkName(name, accessToken);
      if (status === 'available') { setNameError(null); setNameOk(`${name} is available.`); }
      else { setNameOk(null); setNameError(COPY.name.errors[status]); }
    } catch { /* the final action is the guarantee; stay quiet */ }
  }

  async function runFinish(useCode: string) {
    if (!accessToken) return;
    setBusy(true);
    setSaveError(null);
    setNameError(null);
    try {
      const r = await finish({
        legal_name: legalName, address, code: useCode, name,
        name_source: name === suggested ? 'generated' : 'chosen',
      }, accessToken);
      finished.current = true;
      setResult({ displayName: r.display_name, city: r.city, state: r.state, matched: r.districts_matched, emailSent: r.welcome_email_sent === true });
      setRaceError(null);
      try { await hydrateAccount(accessToken, user?.email ?? ''); } catch { /* the done screen still shows */ }
      setScreen('done');
    } catch (err) {
      const c = err instanceof SignupApiError ? err.code : 'SAVE_FAILED';
      if (c === 'NAME_TAKEN') {
        setNameError(COPY.name.errors.taken);
        if (err instanceof SignupApiError && err.suggestion) { setName(err.suggestion); setSuggested(err.suggestion); }
      } else if (c === 'NAME_BLOCKED') setNameError(COPY.name.errors.blocked);
      else if (c === 'BAD_SHAPE') setNameError(COPY.name.errors.bad_shape);
      else if (c === 'CODE_USED') { setRaceError('used'); setRaceMsg(null); }
      else if (c === 'CODE_NOT_FOUND') { setRaceError('other'); setRaceMsg(COPY.code.errors.not_found); }
      else if (c === 'CODE_EXPIRED') { setRaceError('other'); setRaceMsg(COPY.code.errors.expired); }
      else if (c === 'OWN_CODE') { setRaceError('other'); setRaceMsg(COPY.code.errors.own_code); }
      else if (c === 'CODE_RESERVED') { setRaceError('other'); setRaceMsg(COPY.code.errors.reserved); }
      else if (c === 'ADDRESS_NOT_FOUND' || c === 'PO_BOX_REJECTED' || c === 'GEOCODER_UNAVAILABLE') {
        setScreen('who');
        setWhoError((COPY.who.errors as Record<string, string>)[c] ?? null);
      } else if (c === 'SESSION_EXPIRED') setSaveError(COPY.name.signedOut);
      else if (c === 'SESSION_UNAVAILABLE') setSaveError(COPY.name.sessionUnavailable);
      else setSaveError(COPY.name.saveFailed);
    } finally {
      setBusy(false);
    }
  }

  const step = stepFor(variant, screen);
  const signInHref = `/login${q}`;

  // ---------------------------------------------------------------- screens
  let body: React.ReactNode;

  if (screen === 'code') {
    const err = ['not_found', 'used', 'expired', 'own_code', 'reserved', 'rate', 'down'].includes(codeState) ? codeErrorText(codeState as never) : null;
    body = (
      <div className="space-y-5">
        <StepHeading heading={COPY.code.heading} step={step} />
        <div className="space-y-2 text-sm text-gray-600 dark:text-gray-400">
          {COPY.code.explainer.map((line) => <p key={line}>{line}</p>)}
        </div>
        <form onSubmit={onCodeSubmit} className="space-y-4" noValidate>
          <div>
            <Label htmlFor="su-invite">Invite code</Label>
            <input id="su-invite" type="text" inputMode="text" autoComplete="off" autoCapitalize="characters" autoCorrect="off"
              spellCheck={false} maxLength={9} value={code} placeholder="XXXX-XXXX"
              aria-invalid={Boolean(err)} aria-describedby={err ? 'su-invite-err' : undefined}
              onChange={(e) => { setCode(formatCodeInput(e.target.value)); setCodeState('idle'); }}
              className={`${INPUT_CLASS} text-center tracking-widest uppercase`} />
            {codeState === 'accepted' && <p role="status" className="mt-1.5 text-sm text-green-700 dark:text-green-400">{COPY.code.accepted}</p>}
            {err && <div className="mt-1.5"><ErrorText id="su-invite-err">{err}</ErrorText></div>}
            {codeState === 'reserved' && !isAuthenticated && (
              <p className="mt-1.5 text-sm"><a href={signInHref} className="text-ev-teal dark:text-ev-teal-light underline">{COPY.code.reservedSignIn}</a></p>
            )}
          </div>
          <button type="submit" disabled={codeState === 'checking'} className={BUTTON_CLASS}>
            {codeState === 'checking' ? 'Checking…' : 'Continue'}
          </button>
        </form>
        {variant === 'new' && (
          <p className="text-center text-sm text-gray-600 dark:text-gray-400">
            Already have an account? <Link to={signInHref} className={LINK_CLASS}>Sign in</Link>
          </p>
        )}
      </div>
    );
  } else if (screen === 'account') {
    body = (
      <AccountStep
        heading="Create your login" intro="Your email and a password. We'll send a code to confirm the email."
        submitLabel="Continue" step={step!} appName={appName} signInHref={null} initial={creds} onDone={onAccount}
      />
    );
  } else if (screen === 'verify') {
    body = (
      <VerifyStep email={creds!.email} password={creds!.password} step={step!} onVerified={(t) => void onVerified(t)}
        onBack={() => setScreen('account')} backLabel="Back to email and password" />
    );
  } else if (screen === 'who') {
    // Design (sign-up polish 2026-12-04): the two fields sit inside the sealed vault, so it is plain that what is
    // typed here goes in there; the public side is one line outside it. Teal means sealed and appears only on the
    // vault; yellow only on the button. Secondary text on the teal tint is a teal ink, not gray.
    const tealInk = 'text-[#1f5563] dark:text-[#9fcfda]';
    const reason = (id: string, icon: string, lead: string, rest: string) => (
      <p id={id} className={`mt-2 flex gap-2 text-xs leading-5 ${tealInk}`}>
        <Icon d={icon} className="mt-0.5 h-4 w-4 shrink-0 text-ev-teal dark:text-ev-teal-light" />
        <span><span className="font-semibold text-gray-900 dark:text-white">{lead}</span> {rest}</span>
      </p>
    );
    body = (
      <form onSubmit={onWhoSubmit} className="space-y-5" noValidate>
        <StepHeading heading={COPY.who.heading} step={step} />
        {justVerified && (
          <p role="status" className="flex items-start gap-2 text-xs leading-5 text-gray-600 dark:text-gray-400">
            <Icon d={ICON.check} className="mt-0.5 h-4 w-4 shrink-0 text-ev-teal dark:text-ev-teal-light" />
            <span>{COPY.verify.verifiedNotice}</span>
          </p>
        )}
        <section aria-labelledby="su-vault-h" className="rounded-2xl border border-ev-teal/30 bg-[#eef5f7] p-4 dark:border-ev-teal-light/25 dark:bg-ev-teal/15">
          <h2 id="su-vault-h" className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
            <Icon d={ICON.lock} className="h-5 w-5 shrink-0 text-ev-teal dark:text-ev-teal-light" />
            {COPY.who.vaultHeading}
          </h2>
          <div className="mt-4 space-y-5">
            <div>
              <Label htmlFor="su-legal">{COPY.who.nameLabel}</Label>
              <input id="su-legal" type="text" required autoComplete="name" value={legalName} placeholder="First Last"
                aria-describedby="su-legal-why" onChange={(e) => setLegalName(e.target.value)} className={INPUT_CLASS} />
              {reason('su-legal-why', ICON.person, COPY.who.nameWhyLead, COPY.who.nameWhy)}
            </div>
            <div>
              <Label htmlFor="su-address">{COPY.who.addressLabel}</Label>
              <input id="su-address" type="text" required autoComplete="street-address" value={address}
                aria-describedby={whoError ? 'su-address-why su-address-err' : 'su-address-why'} aria-invalid={Boolean(whoError)}
                onChange={(e) => { setAddress(e.target.value); setPlace(null); setWhoError(null); }}
                onBlur={() => { if (address.trim().length >= 5) void lookUpAddress(); }} className={INPUT_CLASS} />
              {reason('su-address-why', ICON.pin, COPY.who.addressWhyLead, COPY.who.addressWhy)}
              {place && !whoError && (
                <p role="status" className={`mt-1.5 text-xs ${tealInk}`}>
                  We'll place you in {titleCasePlace(place.city)}, {stateName(place.state)}.
                </p>
              )}
              {whoError && <div className="mt-1.5"><ErrorText id="su-address-err">{whoError}</ErrorText></div>}
            </div>
          </div>
          <div className="mt-5 space-y-2 border-t border-ev-teal/20 pt-4 dark:border-ev-teal-light/20">
            <TwoOfFour />
            <p className={`text-xs leading-5 ${tealInk}`}>{COPY.who.vaultRule}</p>
          </div>
        </section>
        <p className="flex items-start gap-2 text-xs leading-5 text-gray-600 dark:text-gray-400">
          <Icon d={ICON.eyeOff} className="mt-0.5 h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" />
          <span><span className="font-semibold text-gray-900 dark:text-white">{COPY.who.publicLead}</span> {COPY.who.publicRest}</span>
        </p>
        <button type="submit" disabled={busy || !legalName.trim() || !address.trim()} className={BUTTON_CLASS}>
          {busy ? 'Checking address…' : 'Continue'}
        </button>
        {/* Five-step path: the account exists and the email is verified, so there is nothing to go back to. */}
        {variant === 'upgrade' && (
          <p className="text-center">
            <button type="button" onClick={() => setScreen('code')} className="text-xs text-gray-500 dark:text-gray-400 hover:underline">Back</button>
          </p>
        )}
      </form>
    );
  } else if (screen === 'name') {
    const nameErrId = 'su-name-err';
    body = (
      <form onSubmit={(e) => { e.preventDefault(); void runFinish(code); }} className="space-y-5" noValidate>
        <StepHeading heading={COPY.name.heading} step={step} />
        <p className="text-sm text-gray-600 dark:text-gray-400">{COPY.name.intro}</p>
        <div>
          <Label htmlFor="su-name">Public name</Label>
          <div className="flex gap-2">
            <input id="su-name" type="text" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              maxLength={24} value={name} aria-invalid={Boolean(nameError)} aria-describedby={`su-name-hint${nameError ? ` ${nameErrId}` : ''}`}
              onChange={(e) => { setName(e.target.value); setNameError(null); setNameOk(null); }} onBlur={() => void validateTyped()} className={INPUT_CLASS} />
            <button type="button" onClick={() => void suggest()} className="shrink-0 px-3 rounded-xl border border-gray-300 dark:border-gray-700 text-sm text-gray-800 dark:text-gray-200">
              {name ? COPY.name.suggestAnother : COPY.name.suggestOne}
            </button>
          </div>
          <Help id="su-name-hint">{COPY.name.hint}</Help>
          <div aria-live="polite">{nameOk && <p className="mt-1.5 text-sm text-green-700 dark:text-green-400">{nameOk}</p>}</div>
          {nameError && <div className="mt-1.5"><ErrorText id={nameErrId}>{nameError}</ErrorText></div>}
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400">{COPY.name.limit}</p>
        {saveError && <ErrorBox>{saveError}</ErrorBox>}
        {raceError && <RacePanel kind={raceError} message={raceMsg} busy={busy} onFinish={(c) => { setCode(c); void runFinish(c); }} />}
        {!raceError && (
          <button type="submit" disabled={busy || !name} className={BUTTON_CLASS}>
            {busy ? 'Creating…' : saveError ? COPY.name.retry : COPY.name.submit}
          </button>
        )}
        <p className="text-center">
          <button type="button" onClick={() => setScreen('who')} className="text-xs text-gray-500 dark:text-gray-400 hover:underline">Back</button>
        </p>
      </form>
    );
  } else {
    body = <Done variant={variant} result={result!} redirect={redirect} appName={appName} navigate={navigate} />;
  }

  return <AuthShell width="md">{body}</AuthShell>;
}

function RacePanel({ kind, message, busy, onFinish }: { kind: 'used' | 'other'; message: string | null; busy: boolean; onFinish: (code: string) => void }) {
  const [c, setC] = useState('');
  const lines = kind === 'used' ? COPY.name.race.used : COPY.name.race.other;
  return (
    <div className="space-y-3 rounded-xl border border-red-200 dark:border-red-800/60 p-4" role="alert">
      {message && <p className="text-sm text-red-700 dark:text-ev-red">{message}</p>}
      {lines.map((l, i) => <p key={l} className={`text-sm ${i === 0 && kind === 'used' ? 'font-semibold text-gray-900 dark:text-white' : 'text-gray-700 dark:text-gray-300'}`}>{l}</p>)}
      <Label htmlFor="su-newcode">{COPY.name.race.label}</Label>
      <div className="flex gap-2">
        <input id="su-newcode" type="text" autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} maxLength={9}
          value={c} placeholder="XXXX-XXXX" onChange={(e) => setC(formatCodeInput(e.target.value))} className={`${INPUT_CLASS} text-center tracking-widest`} />
        <button type="button" disabled={busy || c.length !== 9} onClick={() => onFinish(c)} className="shrink-0 px-4 rounded-xl bg-ev-yellow text-ev-black font-semibold text-sm disabled:opacity-60">
          {COPY.name.race.button}
        </button>
      </div>
    </div>
  );
}

function Done({ variant, result, redirect, appName, navigate }: {
  variant: Variant;
  result: { displayName: string; city: string; state: string; matched: boolean; emailSent: boolean };
  redirect: string | null; appName: string | null; navigate: (to: string) => void;
}) {
  const { displayName, city, state, matched, emailSent } = result;
  return (
    <div className="space-y-5">
      <StepHeading heading={`You're in, ${displayName}.`} />
      <div className="space-y-2 text-sm text-gray-700 dark:text-gray-300">
        <p>{variant === 'upgrade' ? COPY.done.upgradeIntro : COPY.done.newIntro}</p>
        <p>Other members will see you as {displayName}.</p>
        <p>{matched ? `We've placed you in ${titleCasePlace(city)}, ${stateName(state)}.` : COPY.done.noDistrict}</p>
        <p>{emailSent ? COPY.done.emailSent : COPY.done.emailNotSent}</p>
        <p>{COPY.done.sealed}</p>
      </div>
      <button type="button" className={BUTTON_CLASS} onClick={() => (redirect ? leavePage(redirect) : navigate('/profile'))}>
        {redirect ? `Continue to ${appName ?? 'the app'}` : COPY.done.toProfile}
      </button>
    </div>
  );
}
