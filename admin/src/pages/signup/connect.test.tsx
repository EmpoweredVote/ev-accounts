// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router';
import { act } from 'react';
import ConnectFlow, { stepFor } from './ConnectFlow';
import { useAuthStore } from '../../store/authStore';
import { clearCapturedCode, takeCodeFromAddress } from '../../lib/signupCode';
import { COPY } from './copy';
import { blur, button, byId, cleanup, click, flush, json, mount, submit, text, type, type Mounted } from './testkit';

const leavePage = vi.fn();
vi.mock('../../lib/leavePage', () => ({ leavePage: (u: string) => leavePage(u) }));

interface Call { url: string; body: Record<string, unknown> | null; auth: string | null }
let calls: Call[] = [];
const state = {
  codeStatus: 'ok' as string, codeHttp: 200, addressHttp: 200, addressCode: '', suggest: 'SwiftCedarOtter',
  nameStatus: 'available', finishHttp: 201, finishBody: { ok: true, display_name: 'SwiftCedarOtter', city: 'BLOOMINGTON', state: 'IN', districts_matched: true, welcome_email_sent: true } as Record<string, unknown>,
  tier: 'inform',
  sessionToken: '' as string,
};

const ME = (tier: string) => ({ id: 'u1', email: 'ada@example.org', is_admin: false, tier, completed_onboarding: false });
const signIn = (tier: 'inform' | 'connected' | 'empowered' = 'inform') =>
  useAuthStore.getState().setAuth('TOK', { id: 'u1', email: 'ada@example.org', isAdmin: false, tier, completedOnboarding: false });

let setItem: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  calls = [];
  Object.assign(state, {
    codeStatus: 'ok', codeHttp: 200, addressHttp: 200, addressCode: '', suggest: 'SwiftCedarOtter', nameStatus: 'available', finishHttp: 201,
    finishBody: { ok: true, display_name: 'SwiftCedarOtter', city: 'BLOOMINGTON', state: 'IN', districts_matched: true, welcome_email_sent: true }, tier: 'inform', sessionToken: '',
  });
  leavePage.mockReset();
  clearCapturedCode();
  useAuthStore.getState().clearAuth();
  window.history.replaceState(null, '', '/signup/connect');
  setItem = vi.spyOn(Storage.prototype, 'setItem');
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null, auth: headers.Authorization ?? null });
    if (url.endsWith('/signup/check-code')) return state.codeHttp === 200 ? json(200, { status: state.codeStatus }) : json(state.codeHttp, { code: 'RATE_LIMIT_EXCEEDED' });
    if (url.endsWith('/signup/check-address')) return state.addressHttp === 200 ? json(200, { ok: true, city: 'BLOOMINGTON', state: 'IN' }) : json(state.addressHttp, { code: state.addressCode });
    if (url.endsWith('/signup/suggest-name')) return json(200, { name: state.suggest });
    if (url.endsWith('/signup/check-name')) return json(200, { status: state.nameStatus });
    if (url.endsWith('/signup/finish')) {
      // Like the real server: once the account is made, /account/me reports Connect (this caught a real bug:
      // the "who may use this flow" redirect fired on the refreshed tier and skipped the done screen).
      if (state.finishHttp === 201) state.tier = 'connected';
      return json(state.finishHttp, state.finishBody);
    }
    if (url.endsWith('/auth/signup')) return json(201, { id: 'u1' });
    if (url.endsWith('/auth/workos/authenticate')) return json(200, { status: 'email_verification_required' });
    if (url.endsWith('/auth/workos/verify-email')) return json(200, { access_token: 'TOK' });
    if (url.endsWith('/account/me')) return json(200, ME(state.tier));
    if (url.endsWith('/auth/session')) return state.sessionToken ? json(200, { access_token: state.sessionToken }) : json(401, {});
    return json(404, {});
  }));
});
afterEach(async () => { await cleanup(); vi.unstubAllGlobals(); setItem.mockRestore(); clearCapturedCode(); });

const routes = (
  <Routes>
    <Route path="/signup/connect" element={<ConnectFlow />} />
    <Route path="/profile" element={<div>PROFILE PAGE</div>} />
  </Routes>
);
const form = (m: Mounted) => m.container.querySelector('form');
const headingText = (m: Mounted) => m.container.querySelector('h1')?.textContent;

async function enterCode(m: Mounted, code = 'ABCD2345') {
  await type(byId(m, 'su-invite'), code);
  await submit(form(m));
}
async function toWho(m: Mounted) { await enterCode(m); }
async function fillWho(m: Mounted) {
  await type(byId(m, 'su-legal'), 'Ada Lovelace');
  await type(byId(m, 'su-address'), '1 Main St, Bloomington, IN 47401');
  await submit(form(m));
  await flush();
}

describe('the three step counters (2 Inform, 3 upgrade, 5 new Connect)', () => {
  it('stepFor gives 5 for new, 3 for upgrade, and nothing on the done screen', () => {
    expect(['code', 'account', 'verify', 'who', 'name'].map((s) => stepFor('new', s as never)?.n)).toEqual([1, 2, 3, 4, 5]);
    expect(['code', 'who', 'name'].map((s) => stepFor('upgrade', s as never)?.n)).toEqual([1, 2, 3]);
    expect(stepFor('new', 'name')!.total).toBe(5);
    expect(stepFor('upgrade', 'name')!.total).toBe(3);
    expect(stepFor('new', 'done')).toBeUndefined();
    expect(stepFor('upgrade', 'done')).toBeUndefined();
  });

  it('a new visitor sees "Step 1 of 5"; a signed-in Inform account sees "Step 1 of 3"', async () => {
    let m = await mount(routes, '/signup/connect');
    expect(text(m)).toContain('Step 1 of 5');
    await cleanup();
    signIn();
    m = await mount(routes, '/signup/connect');
    expect(text(m)).toContain('Step 1 of 3');
  });
});

describe('screen 1: code + what Connect is (D20, D33)', () => {
  it('has the heading, the explainer BEFORE the code box, and Sign in for a new visitor', async () => {
    const m = await mount(routes, '/signup/connect');
    expect(headingText(m)).toBe('Join Empowered Vote Connect');
    const t = text(m);
    expect(t.indexOf('Connect is where verified people discuss civic issues.')).toBeGreaterThan(-1);
    expect(t.indexOf('Connect is where verified')).toBeLessThan(t.indexOf('Invite code'));
    expect(t).toContain('Already have an account? Sign in');
    expect(document.activeElement).toBe(m.container.querySelector('h1'));
  });

  it('the upgrade variant has no email or password fields and no Sign in line', async () => {
    signIn();
    const m = await mount(routes, '/signup/connect');
    expect(byId(m, 'su-email')).toBeNull();
    expect(text(m)).not.toContain('Already have an account');
    expect(text(m)).not.toMatch(/\bPassword\b/);
  });

  it('never shows "Request access", on any state of screen 1', async () => {
    const m = await mount(routes, '/signup/connect');
    expect(text(m).toLowerCase()).not.toContain('request access');
    for (const s of ['not_found', 'used', 'expired']) {
      state.codeStatus = s;
      await enterCode(m, 'ABCD2345');
      expect(text(m).toLowerCase()).not.toContain('request access');
    }
  });

  it.each([
    ['not_found', COPY.code.errors.not_found],
    ['used', COPY.code.errors.used],
    ['expired', COPY.code.errors.expired],
  ])('%s shows its own message under the box, keeps the box filled, and announces it', async (status, message) => {
    state.codeStatus = status;
    const m = await mount(routes, '/signup/connect');
    await enterCode(m);
    const alert = m.container.querySelector('#su-invite-err')!;
    expect(alert.textContent).toBe(message);
    expect(alert.getAttribute('role')).toBe('alert');
    expect(byId(m, 'su-invite')!.value).toBe('ABCD-2345');
    expect(byId(m, 'su-invite')!.getAttribute('aria-describedby')).toBe('su-invite-err');
    expect(headingText(m)).toBe('Join Empowered Vote Connect'); // did not move on
  });

  it('the own-code message shows for a signed-in person (D35) and the backend was asked with their token', async () => {
    signIn();
    state.codeStatus = 'own_code';
    const m = await mount(routes, '/signup/connect');
    await enterCode(m);
    expect(m.container.querySelector('#su-invite-err')!.textContent).toBe(COPY.code.errors.own_code);
    expect(COPY.code.errors.own_code).not.toMatch(/ask the person/i);
    expect(calls.find((c) => c.url.endsWith('/check-code'))!.auth).toBe('Bearer TOK');
  });

  it('a code locked to another account (admin Connect invite, CA_0460): says to sign in with that account, offers sign-in, does not move on', async () => {
    state.codeStatus = 'reserved';
    const m = await mount(routes, '/signup/connect');
    await enterCode(m);
    expect(m.container.querySelector('#su-invite-err')!.textContent).toBe(COPY.code.errors.reserved);
    expect(headingText(m)).toBe('Join Empowered Vote Connect');
    const signInLink = [...m.container.querySelectorAll('a')].find((a) => a.textContent === COPY.code.reservedSignIn);
    expect(signInLink?.getAttribute('href')).toMatch(/^\/login/);
  });

  it('signed in with the wrong account: the reserved message, and no sign-in link', async () => {
    signIn();
    state.codeStatus = 'reserved';
    const m = await mount(routes, '/signup/connect');
    await enterCode(m);
    expect(m.container.querySelector('#su-invite-err')!.textContent).toBe(COPY.code.errors.reserved);
    expect([...m.container.querySelectorAll('a')].some((a) => a.textContent === COPY.code.reservedSignIn)).toBe(false);
  });

  it('a rate-limited check says to wait', async () => {
    state.codeHttp = 429;
    const m = await mount(routes, '/signup/connect');
    await enterCode(m);
    expect(m.container.querySelector('#su-invite-err')!.textContent).toBe(COPY.code.errors.rate);
  });

  it('arrival by link: the code is already filled, checked at once, and "Code accepted" is announced', async () => {
    window.history.replaceState(null, '', '/signup/connect?code=ABCD-2345');
    takeCodeFromAddress();
    expect(window.location.search).toBe('');
    const m = await mount(routes, '/signup/connect');
    await flush();
    expect(byId(m, 'su-invite')!.value).toBe('ABCD-2345');
    expect(calls.filter((c) => c.url.endsWith('/check-code'))).toHaveLength(1);
    expect(m.container.querySelector('[role="status"]')!.textContent).toBe('Code accepted');
  });

  it('arrival by link on a FRESH page load waits for the sign-in to be restored, then checks the code AS that account (found live 2026-12-04)', async () => {
    // A fresh load starts with the sign-in still being restored. Checking at once sent the check as signed out,
    // so a code locked to this account answered "reserved".
    useAuthStore.setState({ isLoading: true, isAuthenticated: false, accessToken: null, user: null });
    window.history.replaceState(null, '', '/signup/connect#code=ABCD-2345');
    takeCodeFromAddress();
    const m = await mount(routes, '/signup/connect');
    await flush();
    expect(calls.filter((c) => c.url.endsWith('/check-code'))).toHaveLength(0); // nothing sent while loading
    await act(async () => { signIn(); });
    await flush();
    const checks = calls.filter((c) => c.url.endsWith('/check-code'));
    expect(checks).toHaveLength(1);
    expect(checks[0]!.auth).toBe('Bearer TOK');
    expect(m.container.querySelector('[role="status"]')!.textContent).toBe('Code accepted');
    expect(text(m)).toContain('Step 1 of 3'); // the upgrade path, not the five-step new-account path
  });

  it('a fresh load that turns out signed OUT still checks the code once (as signed out)', async () => {
    useAuthStore.setState({ isLoading: true, isAuthenticated: false, accessToken: null, user: null });
    window.history.replaceState(null, '', '/signup/connect#code=ABCD-2345');
    takeCodeFromAddress();
    const m = await mount(routes, '/signup/connect');
    await act(async () => { useAuthStore.getState().clearAuth(); });
    await flush();
    const checks = calls.filter((c) => c.url.endsWith('/check-code'));
    expect(checks).toHaveLength(1);
    expect(checks[0]!.auth).toBeNull();
    expect(byId(m, 'su-invite')!.value).toBe('ABCD-2345');
  });

  it('a bad code that arrives by link shows the matching error under the box', async () => {
    window.history.replaceState(null, '', '/signup/connect?code=ABCD-2345');
    takeCodeFromAddress();
    state.codeStatus = 'expired';
    const m = await mount(routes, '/signup/connect');
    await flush();
    expect(m.container.querySelector('#su-invite-err')!.textContent).toBe(COPY.code.errors.expired);
  });
});

describe('the upgrade path: code -> who -> name -> done (D34)', () => {
  it('walks all four screens with "Step N of 3", ends with the upgrade wording, and never touches browser storage', async () => {
    signIn();
    const m = await mount(routes, '/signup/connect');
    await toWho(m);
    expect(headingText(m)).toBe('Who you are, kept sealed');
    expect(text(m)).toContain('Step 2 of 3');
    expect(text(m)).not.toContain('Email verified.');
    expect(button(m, 'Back')).not.toBeNull();
    // the fields sit inside the sealed vault, named by its heading
    const vault = m.container.querySelector('section[aria-labelledby]')!;
    expect(m.container.querySelector(`#${vault.getAttribute('aria-labelledby')}`)!.textContent).toBe(COPY.who.vaultHeading);
    expect(COPY.who.vaultHeading).toBe('Your name and address go into a sealed vault');
    expect(vault.contains(byId(m, 'su-legal'))).toBe(true);
    expect(vault.contains(byId(m, 'su-address'))).toBe(true);
    expect(vault.textContent).toContain('It takes two of our four board members acting together, and every opening is logged.');
    expect(vault.textContent).toContain("We never sell what's inside.");
    // the public side sits outside the vault
    expect(text(m)).toContain('Other members only see your public name.');
    expect(vault.textContent).not.toContain('Other members only see your public name.');
    // each "why we ask" line is plain text tied to its field
    expect(byId(m, 'su-legal')!.getAttribute('aria-describedby')).toBe('su-legal-why');
    expect(m.container.querySelector('#su-legal-why')!.textContent).toContain('One real person, one voice.');
    expect(byId(m, 'su-address')!.getAttribute('aria-describedby')).toBe('su-address-why');
    expect(m.container.querySelector('#su-address-why')!.textContent).toContain('We keep your voting districts and the location of the address you gave us, encrypted, so we can update your districts when the lines are redrawn.');
    // no emoji anywhere on the screen; icons are drawn and hidden from screen readers
    expect(text(m)).not.toMatch(/\p{Extended_Pictographic}/u);
    for (const svg of m.container.querySelectorAll('svg')) expect(svg.getAttribute('aria-hidden')).toBe('true');
    await fillWho(m);
    expect(headingText(m)).toBe('Choose your public name');
    expect(text(m)).toContain('Step 3 of 3');
    expect(byId(m, 'su-name')!.value).toBe('SwiftCedarOtter'); // pre-filled with a suggestion (D25)
    expect(button(m, 'Suggest another')).not.toBeNull();
    await submit(form(m));
    await flush();
    expect(headingText(m)).toBe("You're in, SwiftCedarOtter.");
    expect(text(m)).toContain('Your account is now a Connect account. Your answers, XP and gems came with you.');
    expect(text(m)).not.toContain('Step ');
    expect(text(m)).toContain("We've placed you in Bloomington, Indiana.");
    expect(text(m)).toContain(COPY.done.emailSent);
    expect(text(m)).not.toContain(COPY.done.emailNotSent);
    expect(button(m, 'Go to my profile')).not.toBeNull();
    const fin = calls.find((c) => c.url.endsWith('/signup/finish'))!;
    expect(fin.body).toEqual({
      legal_name: 'Ada Lovelace', address: '1 Main St, Bloomington, IN 47401', code: 'ABCD-2345', name: 'SwiftCedarOtter', name_source: 'generated',
    });
    expect(setItem).not.toHaveBeenCalled();
  });

  it('a typed name is sent as "chosen"', async () => {
    signIn();
    const m = await mount(routes, '/signup/connect');
    await toWho(m);
    await fillWho(m);
    await type(byId(m, 'su-name'), 'Quiet_Maple-7');
    await submit(form(m));
    expect(calls.find((c) => c.url.endsWith('/signup/finish'))!.body!.name_source).toBe('chosen');
  });

  it('"We\'ll place you in…" appears when the address is found, announced politely', async () => {
    signIn();
    const m = await mount(routes, '/signup/connect');
    await toWho(m);
    await type(byId(m, 'su-address'), '1 Main St, Bloomington, IN 47401');
    await blur(byId(m, 'su-address'));
    await flush();
    const status = m.container.querySelector('[role="status"]')!;
    expect(status.textContent).toBe("We'll place you in Bloomington, Indiana.");
  });

  it('when the welcome email did not go out, the screen does not claim it did', async () => {
    signIn();
    state.finishBody = { ok: true, display_name: 'SwiftCedarOtter', city: 'BLOOMINGTON', state: 'IN', districts_matched: true, welcome_email_sent: false };
    const m = await mount(routes, '/signup/connect');
    await toWho(m); await fillWho(m);
    await submit(form(m)); await flush();
    expect(headingText(m)).toBe("You're in, SwiftCedarOtter.");
    expect(text(m)).toContain(COPY.done.emailNotSent);
    expect(text(m)).not.toContain(COPY.done.emailSent);
  });

  it('a district-less address is allowed and gets the no-district wording (D27)', async () => {
    signIn();
    state.finishBody = { ok: true, display_name: 'SwiftCedarOtter', city: 'NOWHERE', state: 'IN', districts_matched: false };
    const m = await mount(routes, '/signup/connect');
    await toWho(m); await fillWho(m);
    await submit(form(m)); await flush();
    expect(text(m)).toContain(COPY.done.noDistrict);
    expect(text(m)).not.toContain("We've placed you in");
  });

  it('with a redirect, the done button returns the person to the app', async () => {
    const target = 'https://compass.empowered.vote/quiz';
    window.history.replaceState(null, '', `/signup/connect?redirect=${encodeURIComponent(target)}`);
    signIn();
    const m = await mount(routes, `/signup/connect`);
    await toWho(m); await fillWho(m);
    await submit(form(m)); await flush();
    await click(button(m, 'Continue to Compass'));
    expect(leavePage).toHaveBeenCalledWith(target);
  });
});

describe('failures keep nothing (D24) and keep what was typed', () => {
  async function toNameScreen() {
    signIn();
    const m = await mount(routes, '/signup/connect');
    await toWho(m); await fillWho(m);
    return m;
  }

  it('address errors stay on screen 4 with their own words', async () => {
    for (const [code, http] of [['ADDRESS_NOT_FOUND', 422], ['PO_BOX_REJECTED', 422], ['GEOCODER_UNAVAILABLE', 503]] as const) {
      state.addressHttp = http; state.addressCode = code;
      signIn();
      const m = await mount(routes, '/signup/connect');
      await toWho(m);
      await fillWho(m);
      expect(headingText(m)).toBe('Who you are, kept sealed');
      expect(m.container.querySelector('#su-address-err')!.textContent).toBe(COPY.who.errors[code]);
      expect(m.container.querySelector('#su-address-err')!.getAttribute('role')).toBe('alert');
      expect(byId(m, 'su-address')!.getAttribute('aria-describedby')).toBe('su-address-why su-address-err');
      expect(byId(m, 'su-legal')!.value).toBe('Ada Lovelace'); // still there
      await cleanup();
    }
  });

  it('a vault or database failure shows the message above the button, offers Try again, and keeps the typed values', async () => {
    const m = await toNameScreen();
    state.finishHttp = 500; state.finishBody = { code: 'VAULT_FAILED' };
    await submit(form(m));
    expect(text(m)).toContain(COPY.name.saveFailed);
    expect(button(m, 'Try again')).not.toBeNull();
    expect(headingText(m)).toBe('Choose your public name');
    expect(byId(m, 'su-name')!.value).toBe('SwiftCedarOtter');
    // retry works
    state.finishHttp = 201; state.finishBody = { ok: true, display_name: 'SwiftCedarOtter', city: 'BLOOMINGTON', state: 'IN', districts_matched: true };
    await submit(form(m));
    expect(headingText(m)).toBe("You're in, SwiftCedarOtter.");
    expect(setItem).not.toHaveBeenCalled();
  });

  it('"taken" at the last step shows the message and fills in the fresh suggestion (D25 point 5)', async () => {
    const m = await toNameScreen();
    state.finishHttp = 409; state.finishBody = { code: 'NAME_TAKEN', suggestion: 'QuietHeronMaple' };
    await submit(form(m));
    expect(m.container.querySelector('#su-name-err')!.textContent).toBe(COPY.name.errors.taken);
    expect(byId(m, 'su-name')!.value).toBe('QuietHeronMaple');
  });

  it('blocked and wrong-shape names get their messages; blocked never says why', async () => {
    const m = await toNameScreen();
    state.finishHttp = 422; state.finishBody = { code: 'NAME_BLOCKED' };
    await submit(form(m));
    expect(m.container.querySelector('#su-name-err')!.textContent).toBe("That name isn't allowed. Please choose a different one.");
    state.finishBody = { code: 'BAD_SHAPE' };
    await submit(form(m));
    expect(m.container.querySelector('#su-name-err')!.textContent).toBe('Use 5 to 24 letters, numbers, - or _.');
  });

  it('a typed name is checked when the person leaves the box (taken / available are announced)', async () => {
    const m = await toNameScreen();
    state.nameStatus = 'taken';
    await type(byId(m, 'su-name'), 'SomeoneElse9');
    await blur(byId(m, 'su-name'));
    await flush();
    expect(m.container.querySelector('#su-name-err')!.textContent).toBe(COPY.name.errors.taken);
    state.nameStatus = 'available';
    await type(byId(m, 'su-name'), 'FreeName99');
    await blur(byId(m, 'su-name'));
    await flush();
    expect(m.container.querySelector('[aria-live="polite"]')!.textContent).toBe('FreeName99 is available.');
  });

  it('an expired sign-in at the last step is renewed and the account is made (found live 2026-12-04)', async () => {
    signIn();
    state.sessionToken = 'TOK2';
    let first = true;
    const realFetch = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/signup/finish') && first) { first = false; return json(401, { code: 'UNAUTHORIZED' }); }
      return realFetch(input, init);
    }));
    const m = await mount(routes, '/signup/connect');
    await toWho(m); await fillWho(m);
    await submit(form(m)); await flush();
    expect(headingText(m)).toBe("You're in, SwiftCedarOtter.");
    const fins = calls.filter((c) => c.url.endsWith('/signup/finish'));
    expect(fins[fins.length - 1]!.auth).toBe('Bearer TOK2');
  });

  it('a sign-in that really ended says so, instead of "we saved nothing"', async () => {
    signIn();
    state.finishHttp = 401; state.finishBody = { code: 'UNAUTHORIZED' };
    const m = await mount(routes, '/signup/connect');
    await toWho(m); await fillWho(m);
    await submit(form(m)); await flush();
    expect(text(m)).toContain(COPY.name.signedOut);
    expect(text(m)).not.toContain(COPY.name.saveFailed);
  });

  it('CODE_RESERVED at the last step shows the reserved message in the code panel', async () => {
    signIn();
    state.finishHttp = 403; state.finishBody = { code: 'CODE_RESERVED' };
    const m = await mount(routes, '/signup/connect');
    await toWho(m); await fillWho(m);
    await submit(form(m)); await flush();
    expect(text(m)).toContain(COPY.code.errors.reserved);
  });

  it('"someone used it first": the race panel takes a new code and finishes WITHOUT retyping name or address', async () => {
    const m = await toNameScreen();
    state.finishHttp = 409; state.finishBody = { code: 'CODE_USED' };
    await submit(form(m));
    expect(text(m)).toContain('Someone used this code first.');
    expect(text(m)).toContain('Your email is verified, so your account is safe.');
    expect(text(m).toLowerCase()).not.toContain('request access');
    expect(button(m, 'Create my Connect account')).toBeNull();
    await type(byId(m, 'su-newcode'), 'WXYZ6789');
    state.finishHttp = 201; state.finishBody = { ok: true, display_name: 'SwiftCedarOtter', city: 'BLOOMINGTON', state: 'IN', districts_matched: true };
    await click(button(m, 'Finish'));
    await flush();
    const finishes = calls.filter((c) => c.url.endsWith('/signup/finish'));
    expect(finishes).toHaveLength(2);
    expect(finishes[1]!.body).toMatchObject({ code: 'WXYZ-6789', legal_name: 'Ada Lovelace', address: '1 Main St, Bloomington, IN 47401' });
    expect(headingText(m)).toBe("You're in, SwiftCedarOtter.");
  });
});

describe('the new Connect sign-up: five steps (D19)', () => {
  it('code -> email and password -> email code -> who (no extra Continue) -> name -> done, "Step N of 5"', async () => {
    const m = await mount(routes, '/signup/connect');
    expect(text(m)).toContain('Step 1 of 5');
    await enterCode(m);
    expect(text(m)).toContain('Step 2 of 5');
    await type(byId(m, 'su-email'), 'ada@example.org');
    await type(byId(m, 'su-password'), 'Str0ng!passw0rd');
    await type(byId(m, 'su-confirm'), 'Str0ng!passw0rd');
    await submit(form(m));
    expect(text(m)).toContain('Step 3 of 5');
    // the account body carried email and password only (D2)
    expect(Object.keys(calls.find((c) => c.url.endsWith('/auth/signup'))!.body!).sort()).toEqual(['defer_verification_email', 'email', 'password']);
    await type(byId(m, 'su-code'), '123456');
    await submit(form(m));
    await flush();
    // straight to name and address: the verified notice is a status line on that screen, no Continue in between
    expect(headingText(m)).toBe('Who you are, kept sealed');
    expect(text(m)).toContain('Step 4 of 5');
    expect(COPY.verify.verifiedNotice).toBe('Email verified. Your account is saved, so if you stop now you can finish later with the same invite code.');
    const status = [...m.container.querySelectorAll('[role="status"]')].map((e) => e.textContent);
    expect(status).toContain(COPY.verify.verifiedNotice);
    // the account exists and the email is verified: nothing to go back to
    expect(button(m, 'Back')).toBeNull();
    await fillWho(m);
    expect(text(m)).toContain('Step 5 of 5');
    await submit(form(m)); await flush();
    expect(headingText(m)).toBe("You're in, SwiftCedarOtter.");
    expect(text(m)).toContain('Your Connect account is ready.');
    expect(text(m)).not.toContain('Your answers, XP and gems came with you');
    // The only storage write is the existing, non-secret sign-in marker that workosAuth.ts always makes
    // (markWorkosSession). Nothing the person typed (name, address, code, password) is stored.
    expect(setItem.mock.calls.filter(([k]: unknown[]) => k !== 'ev_auth_provider')).toEqual([]);
    expect(JSON.stringify(setItem.mock.calls)).not.toMatch(/Lovelace|Main St|ABCD|Str0ng/);
  });

  it('the verified line does not come back after Back from the public-name screen', async () => {
    const m = await mount(routes, '/signup/connect');
    await enterCode(m);
    await type(byId(m, 'su-email'), 'ada@example.org');
    await type(byId(m, 'su-password'), 'Str0ng!passw0rd');
    await type(byId(m, 'su-confirm'), 'Str0ng!passw0rd');
    await submit(form(m));
    await type(byId(m, 'su-code'), '123456');
    await submit(form(m));
    await flush();
    expect(text(m)).toContain('Email verified.');
    await fillWho(m);
    expect(headingText(m)).toBe('Choose your public name');
    await click(button(m, 'Back'));
    expect(headingText(m)).toBe('Who you are, kept sealed');
    expect(text(m)).not.toContain('Email verified.');
  });

  it('Back keeps what was typed (page memory only)', async () => {
    signIn();
    const m = await mount(routes, '/signup/connect');
    await toWho(m);
    await type(byId(m, 'su-legal'), 'Ada Lovelace');
    await fillWho(m);
    await click(button(m, 'Back'));
    expect(byId(m, 'su-legal')!.value).toBe('Ada Lovelace');
    expect(byId(m, 'su-address')!.value).toContain('Main St');
  });
});

describe('who may use this flow', () => {
  it('a signed-in Connect member is sent to /profile', async () => {
    signIn('connected');
    state.tier = 'connected';
    const m = await mount(routes, '/signup/connect');
    await flush();
    expect(text(m)).toContain('PROFILE PAGE');
  });
});
